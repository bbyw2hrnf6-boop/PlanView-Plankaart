import {createHash} from 'node:crypto';
import {expiresAt} from './retention.mjs';

const WEEKLY_LIMIT = 150;
const TIMEZONE = 'Europe/Amsterdam';
const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
const PERIOD = /^\d{4}-\d{2}-\d{2}$/;
const localDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function parts(timestamp) {
  return Object.fromEntries(localDate.formatToParts(timestamp)
    .filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
}
function calendarTimestamp(value) {
  return Date.parse(`${String(value.year).padStart(4, '0')}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}T00:00:00.000Z`);
}
function midnight(calendarDay) {
  // Convert each local Monday separately: a DST week can contain 167 or 169 hours.
  let instant = calendarDay;
  for (let attempt = 0; attempt < 3; attempt++) {
    const local = parts(instant);
    const represented = calendarTimestamp(local) + local.hour * 3_600_000 + local.minute * 60_000 + local.second * 1000;
    instant += calendarDay - represented;
  }
  return new Date(instant).toISOString();
}
function period(timestamp, daily) {
  if (!Number.isFinite(timestamp) || !Number.isFinite(new Date(timestamp).getTime())) throw Error('invalid_quota_clock');
  const day = calendarTimestamp(parts(timestamp));
  const start = daily ? day : day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;
  return {
    periodId: new Date(start).toISOString().slice(0, 10),
    periodStart: midnight(start), resetsAt: midnight(start + (daily ? 1 : 7) * DAY_MS),
  };
}
export const amsterdamDay = timestamp => period(timestamp, true);
function identity(uid) {
  if (typeof uid !== 'string' || !UID.test(uid)) throw Error('invalid_quota_uid');
  // Keep identity-provider identifiers out of stored document payloads and paths.
  return createHash('sha256').update(uid).digest('hex');
}
function requestId(value) {
  if (typeof value !== 'string' || !UUID.test(value)) throw Error('invalid_quota_request_id');
  return value.toLowerCase();
}
function reservation(value, daily) {
  if (!value || typeof value.periodId !== 'string' || !PERIOD.test(value.periodId)) throw Error('invalid_quota_reservation');
  const day = Date.parse(`${value.periodId}T00:00:00.000Z`);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value.periodId || (!daily && new Date(day).getUTCDay() !== 1)) throw Error('invalid_quota_reservation');
  return {periodId: value.periodId, requestId: requestId(value.requestId)};
}
function used(snapshot, limit) {
  if (!snapshot.exists) return 0;
  const value = snapshot.data().used;
  // A damaged counter must never turn into a fresh allowance.
  if (!Number.isInteger(value) || value < 0 || value > limit) throw Error('invalid_quota_counter');
  return value;
}
function quota(window, count, limit) {
  return {
    limit, used: count, remaining: limit - count,
    resetsAt: window.resetsAt, timezone: TIMEZONE, periodStart: window.periodStart,
  };
}
function record(snapshot, expected) {
  if (!snapshot.exists) return null;
  const row = snapshot.data();
  if (row.periodId !== expected.periodId || row.requestId !== expected.requestId || !['reserved', 'refunded'].includes(row.state)) throw Error('invalid_quota_record');
  return row;
}

// Server-only reservation ledger. Requests reserve before any chargeable work;
// a crash leaves the reservation consumed until the next local calendar week.
// A refund is allowed only when the caller observed zero OpenAI attempts.
export function createWeeklyQuotaStore(db, options) {
  return createQuotaStore(db, false, options);
}
export function createDailyTrialQuotaStore(db, options) {
  return createQuotaStore(db, true, options);
}
function createQuotaStore(db, daily, {now = () => Date.now()} = {}) {
  const prefix = daily ? 'planview_daily' : 'planview_weekly';
  const limit = daily ? 5 : WEEKLY_LIMIT;
  const counters = db.collection(prefix + '_quota');
  const requests = db.collection(prefix + '_reservations');
  const references = (subject, value) => ({
    counter: counters.doc(`${subject}_${value.periodId}`),
    request: requests.doc(`${subject}_${value.periodId}_${value.requestId}`),
  });

  return {
    async status(uid) {
      const subject = identity(uid), window = period(now(), daily);
      const snapshot = await counters.doc(`${subject}_${window.periodId}`).get();
      return quota(window, used(snapshot, limit), limit);
    },

    async reserve(uid, value) {
      const subject = identity(uid), window = period(now(), daily);
      const token = {periodId: window.periodId, requestId: requestId(value)};
      const refs = references(subject, token);
      return db.runTransaction(async transaction => {
        const [counter, existing] = await Promise.all([transaction.get(refs.counter), transaction.get(refs.request)]);
        const count = used(counter, limit), previous = record(existing, token);
        if (previous) {
          if (!counter.exists || (previous.state === 'reserved' && count === 0)) throw Error('invalid_quota_counter');
          return previous.state === 'reserved'
            ? {allowed: true, quota: quota(window, count, limit), reservation: token}
            : {allowed: false, quota: quota(window, count, limit)};
        }
        if (count >= limit) return {allowed: false, quota: quota(window, count, limit)};
        const expiry = expiresAt('quota', Date.parse(window.resetsAt));
        transaction.set(refs.counter, {
          periodStart: window.periodStart, resetsAt: window.resetsAt, used: count + 1, expiresAt: expiry,
        });
        transaction.set(refs.request, {...token, state: 'reserved', expiresAt: expiry});
        return {allowed: true, quota: quota(window, count + 1, limit), reservation: token};
      });
    },

    async refund(uid, value) {
      const subject = identity(uid), token = reservation(value, daily);
      const refs = references(subject, token);
      return db.runTransaction(async transaction => {
        const [counter, existing] = await Promise.all([transaction.get(refs.counter), transaction.get(refs.request)]);
        const previous = record(existing, token);
        if (!previous || previous.state === 'refunded') return {refunded: false};
        const count = used(counter, limit);
        if (!counter.exists || count === 0) throw Error('invalid_quota_counter');
        const row = counter.data();
        const expiry = expiresAt('quota', Date.parse(row.resetsAt));
        transaction.set(refs.counter, {periodStart: row.periodStart, resetsAt: row.resetsAt, used: count - 1, expiresAt: expiry});
        transaction.set(refs.request, {...token, state: 'refunded', expiresAt: expiry});
        return {refunded: true};
      });
    },
  };
}
