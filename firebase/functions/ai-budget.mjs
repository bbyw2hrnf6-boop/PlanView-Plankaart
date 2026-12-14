import {randomUUID} from 'node:crypto';
import {amsterdamDay} from './weekly-quota.mjs';
import {expiresAt as expiry} from './retention.mjs';

const money = amount => Number.isSafeInteger(amount) && amount >= 0;

// Keep all transactional arithmetic in integer millionths of a dollar.
export function budgetMicros(value) {
  if (typeof value !== 'string' || !/^\d{1,9}(?:\.\d{1,6})?$/.test(value)) throw Error('invalid_ai_budget');
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 1_000_000 + Number(fraction.padEnd(6, '0'));
}

function used(snapshot) {
  if (!snapshot.exists) return 0;
  const amount = snapshot.data().usedMicros;
  if (!money(amount)) throw Error('invalid_ai_budget_counter');
  return amount;
}

// One counter shared by owner, testers and trials, across all function instances.
// Includes unsettled reservations. Never return credit on a timeout, a crash,
// unknown usage or a failed settlement. Subsequent days use independent counters.
export function createAiBudget(db, limitUsd, {now = Date.now} = {}) {
  const days = db.collection('planview_ai_budget');
  const holds = db.collection('planview_ai_holds');
  return {
    async status() {
      const {periodId, resetsAt} = amsterdamDay(now());
      const limitMicros = budgetMicros(limitUsd());
      const usedMicros = used(await days.doc(periodId).get());
      return {limitMicros, usedMicros, resetsAt};
    },
    async reserve(micros) {
      if (!money(micros) || !micros) throw Error('invalid_ai_reservation');
      const limit = budgetMicros(limitUsd());
      const {periodId, resetsAt} = amsterdamDay(now());
      const day = days.doc(periodId), hold = holds.doc(randomUUID());
      const expiresAt = expiry('budget', Date.parse(resetsAt));
      const allowed = await db.runTransaction(async tx => {
        const total = used(await tx.get(day));
        if (micros > limit - total) return false;
        tx.set(day, {usedMicros: total + micros, expiresAt});
        tx.create(hold, {periodId, micros, expiresAt});
        return true;
      });
      if (!allowed) return null;
      return async actualMicros => {
        if (!money(actualMicros)) throw Error('invalid_ai_cost');
        return db.runTransaction(async tx => {
          const [current, receipt] = await Promise.all([tx.get(day), tx.get(hold)]);
          if (!receipt.exists || receipt.data().settled) return false;
          const total = used(current), adjusted = total - micros + actualMicros;
          if (receipt.data().periodId !== periodId || receipt.data().micros !== micros ||
              total < micros || !money(adjusted)) throw Error('invalid_ai_budget_counter');
          tx.set(day, {usedMicros: adjusted, expiresAt});
          tx.set(hold, {periodId, micros, actualMicros, settled: true, expiresAt});
          return true;
        });
      };
    },
  };
}
