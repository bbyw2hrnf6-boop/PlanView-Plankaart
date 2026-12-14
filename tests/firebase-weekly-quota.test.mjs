import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDailyTrialQuotaStore, createWeeklyQuotaStore} from '../firebase/functions/weekly-quota.mjs';
import {createTrialEnrollment, trialLaunch} from '../firebase/functions/google-trial.mjs';
import {createGateway} from '../firebase/functions/gateway.mjs';
import {createMonitoredEngine} from '../firebase/functions/monitored-engine.mjs';
import {TEST_USER_EMAIL} from '../firebase/functions/login-policy.mjs';

import {database} from './firebase-quota-fixture.mjs';

const NOW = Date.parse('2026-11-01T12:40:00.000Z');
const USER = '5hCsyPxNqwcGJa3sqRnfyAuqFQ82';

test('weekly quota begins at zero without creating an allowance document', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  assert.deepEqual(await store.status(USER), {
    limit: 150, used: 0, remaining: 150, timezone: 'Europe/Amsterdam',
    periodStart: '2026-10-25T23:00:00.000Z', resetsAt: '2026-11-01T23:00:00.000Z',
  });
  assert.equal(db.rows.size, 0);
});

test('concurrent reservations never accept more than 150 searches', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  const results = await Promise.all(Array.from({length: 180}, () => store.reserve(USER, randomUUID())));
  assert.equal(results.filter(value => value.allowed).length, 150);
  assert.equal(results.filter(value => !value.allowed).length, 30);
  assert.equal((await store.status(USER)).remaining, 0);
  assert.equal(db.rows.size, 151, 'rejected requests do not add reservation records');
  for (const value of results.filter(value => !value.allowed)) {
    assert.equal(value.quota.used, 150);
    assert.equal('reservation' in value, false);
  }
});

test('the final place is atomic and duplicate request ids consume only one place', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  await Promise.all(Array.from({length: 149}, () => store.reserve(USER, randomUUID())));
  const id = randomUUID();
  const [first, duplicate, rejected] = await Promise.all([
    store.reserve(USER, id), store.reserve(USER, id.toUpperCase()), store.reserve(USER, randomUUID()),
  ]);
  assert.equal(first.allowed, true);
  assert.deepEqual(duplicate, first);
  assert.equal(rejected.allowed, false);
  assert.equal((await store.status(USER)).used, 150);
});

test('refund frees exactly its reservation, is idempotent, and cannot resurrect a request id', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  const first = await store.reserve(USER, randomUUID());
  const second = await store.reserve(USER, randomUUID());
  const refunds = await Promise.all([
    store.refund(USER, first.reservation), store.refund(USER, first.reservation),
  ]);
  assert.deepEqual(refunds, [{refunded: true}, {refunded: false}]);
  assert.equal((await store.status(USER)).used, 1);
  assert.equal((await store.reserve(USER, first.reservation.requestId)).allowed, false);
  assert.equal((await store.status(USER)).used, 1);
  assert.deepEqual(await store.refund('different_user', second.reservation), {refunded: false});
  assert.equal((await store.status(USER)).used, 1);
  assert.deepEqual(await store.refund(USER, {...first.reservation, requestId: randomUUID()}), {refunded: false});
  await store.refund(USER, second.reservation);
  assert.equal((await store.status(USER)).used, 0);
});

test('an unrefunded crash reservation stays consumed and users have independent allowances', async () => {
  const db = database();
  await createWeeklyQuotaStore(db, {now: () => NOW}).reserve(USER, randomUUID());
  const restarted = createWeeklyQuotaStore(db, {now: () => NOW + 3_600_000});
  assert.equal((await restarted.status(USER)).used, 1);
  assert.equal((await restarted.status('another_user')).used, 0);
  await restarted.reserve('another_user', randomUUID());
  assert.equal((await restarted.status(USER)).used, 1);
});

test('allowance resets at Monday midnight Amsterdam, not UTC or seven days after first use', async () => {
  const db = database();
  let clock = Date.parse('2026-11-01T22:59:59.999Z');
  const store = createWeeklyQuotaStore(db, {now: () => clock});
  const old = await store.reserve(USER, randomUUID());
  assert.equal(old.quota.used, 1);
  clock++;
  assert.deepEqual(await store.status(USER), {
    limit: 150, used: 0, remaining: 150, timezone: 'Europe/Amsterdam',
    periodStart: '2026-11-01T23:00:00.000Z', resetsAt: '2026-11-08T23:00:00.000Z',
  });
  await store.reserve(USER, randomUUID());
  await store.refund(USER, old.reservation);
  assert.equal((await store.status(USER)).used, 1, 'late refunds apply only to the old week');
  clock--;
  assert.equal((await store.status(USER)).used, 0, 'the old reservation was refunded');
});

test('summer-time transition yields a 167-hour calendar week', async () => {
  const db = database();
  const quota = await createWeeklyQuotaStore(db, {now: () => Date.parse('2026-03-29T12:00:00Z')}).status(USER);
  assert.equal(quota.periodStart, '2026-03-22T23:00:00.000Z');
  assert.equal(quota.resetsAt, '2026-03-29T22:00:00.000Z');
  assert.equal((Date.parse(quota.resetsAt) - Date.parse(quota.periodStart)) / 3_600_000, 167);
});

test('winter-time transition yields a 169-hour calendar week', async () => {
  const db = database();
  const quota = await createWeeklyQuotaStore(db, {now: () => Date.parse('2026-10-25T12:00:00Z')}).status(USER);
  assert.equal(quota.periodStart, '2026-10-18T22:00:00.000Z');
  assert.equal(quota.resetsAt, '2026-10-25T23:00:00.000Z');
  assert.equal((Date.parse(quota.resetsAt) - Date.parse(quota.periodStart)) / 3_600_000, 169);
});

test('calendar weeks cross year boundaries without resetting on New Year', async () => {
  const db = database();
  let clock = Date.parse('2026-12-31T12:00:00Z');
  const store = createWeeklyQuotaStore(db, {now: () => clock});
  const first = await store.reserve(USER, randomUUID());
  assert.equal(first.reservation.periodId, '2026-12-28');
  clock = Date.parse('2027-01-01T12:00:00Z');
  const after = await store.status(USER);
  assert.equal(after.used, 1);
  assert.equal(after.periodStart, '2026-12-27T23:00:00.000Z');
  assert.equal(after.resetsAt, '2027-01-03T23:00:00.000Z');
});

test('bounded identities and reservation tokens prevent path injection and malformed writes', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  for (const uid of ['', '../someone', 'a/b', 'a'.repeat(129), null, {}]) {
    await assert.rejects(store.status(uid), /invalid_quota_uid/);
    await assert.rejects(store.reserve(uid, randomUUID()), /invalid_quota_uid/);
  }
  for (const id of ['', '../private', 'a'.repeat(1000), null, {}]) await assert.rejects(store.reserve(USER, id), /invalid_quota_request_id/);
  for (const value of [null, {}, {periodId: '2026-11-01', requestId: randomUUID()}, {periodId: '2026-02-30', requestId: randomUUID()}, {periodId: '../private', requestId: randomUUID()}]) await assert.rejects(store.refund(USER, value), /invalid_quota_reservation/);
  assert.equal(db.rows.size, 0);
});

test('ledger stores only counts, calendar boundaries, request ids and states', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  await store.reserve(USER, randomUUID());
  const serialized = JSON.stringify([...db.rows]);
  assert.equal(serialized.includes(USER), false);
  for (const [path, row] of db.rows) {
    assert.equal(path.includes('/../'), false);
    const expected = path.startsWith('planview_weekly_quota/')
      ? ['periodStart', 'resetsAt', 'used', 'expiresAt'] : ['periodId', 'requestId', 'state', 'expiresAt'];
    assert.ok(row.expiresAt instanceof Date);
    assert.deepEqual(Object.keys(row).sort(), expected.sort());
  }
});

test('database failures and corrupt counters propagate rather than granting fresh allowance', async () => {
  const db = database(), store = createWeeklyQuotaStore(db, {now: () => NOW});
  const granted = await store.reserve(USER, randomUUID());
  const weeklyPath = [...db.rows.keys()].find(path => path.startsWith('planview_weekly_quota/'));
  for (const invalid of [-1, 151, 1.5, '1', undefined, NaN, Infinity]) {
    db.rows.get(weeklyPath).used = invalid;
    await assert.rejects(store.status(USER), /invalid_quota_counter/);
    await assert.rejects(store.reserve(USER, randomUUID()), /invalid_quota_counter/);
    await assert.rejects(store.refund(USER, granted.reservation), /invalid_quota_counter/);
  }
  const error = Error('database unavailable');
  db.fail(error);
  await assert.rejects(store.status(USER), value => value === error);
  await assert.rejects(store.reserve(USER, randomUUID()), value => value === error);
  await assert.rejects(store.refund(USER, granted.reservation), value => value === error);
  await assert.rejects(createWeeklyQuotaStore(database(), {now: () => NaN}).status(USER), /invalid_quota_clock/);
});

test('Google trials reserve five slots under concurrency and reset at Amsterdam midnight',async()=>{
  const {createDailyTrialQuotaStore}=await import('../firebase/functions/weekly-quota.mjs');
  let clock=Date.parse('2026-11-28T22:59:59.999Z');
  const store=createDailyTrialQuotaStore(database(),{now:()=>clock});
  const results=await Promise.all(Array.from({length:12},()=>store.reserve('googleidentity',randomUUID())));
  assert.equal(results.filter(value=>value.allowed).length,5);
  assert.equal((await store.status('googleidentity')).remaining,0);
  assert.equal((await store.status('anotheridentity')).remaining,5);
  await store.refund('googleidentity',results.find(value=>value.allowed).reservation);
  assert.equal((await store.status('googleidentity')).remaining,1);
  clock++;
  assert.equal((await store.status('googleidentity')).remaining,5);
});

test('Google enrollment requires a new account and keeps its original expiry on relink',async()=>{
  const {createTrialEnrollment,googleSubject,trialLaunch}=await import('../firebase/functions/google-trial.mjs');
  const token={uid:'newuid',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{'google.com':['12345']}}};
  const subject=googleSubject(token);
  assert.match(subject,/^[a-f0-9]{64}$/);
  assert.equal(googleSubject({...token,email_verified:false}),null);
  assert.equal(googleSubject({...token,firebase:{sign_in_provider:'password'}}),null);
  let now=trialLaunch+2000,created=trialLaunch-1;
  const enrollment=createTrialEnrollment(database(),async()=>({metadata:{creationTime:new Date(created).toISOString()}}),()=>now);
  assert.equal(await enrollment('old',subject),null);
  created=trialLaunch+1;
  const initial=await enrollment('uid',subject);
  now=Date.parse(initial.endsAt);
  created=now;
  assert.deepEqual(await enrollment('recreated',subject),{...initial,expired:true});
});

function trialGateway() {
  const db = database(), quotaDb = database();
  const origin = 'https://fixture.example';
  const created = trialLaunch + 1000;
  let clock = created, calls = 0;
  const google = uid => ({
    uid, email: uid + '@example.test', email_verified: true,
    firebase: {sign_in_provider: 'google.com', identities: {'google.com': ['fixture-' + uid]}},
  });
  const tokens = {
    newcomer: google('newcomer'), existing: google('existing'), owner: google('owner'),
    tester: {uid: 'tester', email: TEST_USER_EMAIL, firebase: {sign_in_provider: 'password'}},
    password: {uid: 'password', email: 'other@example.test', email_verified: true, firebase: {sign_in_provider: 'password'}},
    unverified: {...google('unverified'), email_verified: false},
    unlinked: {...google('unlinked'), firebase: {sign_in_provider: 'google.com', identities: {}}},
  };
  const getUser = async uid => ({metadata: {creationTime: new Date(uid === 'existing' ? trialLaunch - 1 : created).toISOString()}});
  const ownerUid = () => 'owner', testUserUid = () => 'tester', now = () => clock;
  const engine = createMonitoredEngine({
    ownerUid, testUserUid, quotaStore: createWeeklyQuotaStore(quotaDb, {now}),
    dailyQuotaStore: createDailyTrialQuotaStore(quotaDb, {now}),
    store: {record: async () => {}},
    fetcher: async () => Response.json({model: 'fixture', usage: {input_tokens: 1, output_tokens: 1}}),
    engine: async (request, env, user, config, schema, fetcher) => {
      calls++;
      if (request.method === 'POST' && (await request.json()).useAI) {
        await fetcher('https://api.openai.com/v1/responses', {method: 'POST'});
      }
      return Response.json({credentialScope: 'shared', canManageKeys: user === ownerUid()});
    },
  });
  const handler = createGateway({
    verifyToken: async id => tokens[id], allowedEmails: () => tokens.owner.email, ownerUid, testUserUid,
    enrollTrial: createTrialEnrollment(db, getUser, now), origins: new Set([origin]), engine, environment: () => ({}),
  });
  async function call(role, path = '/api/status', method = 'GET', useAI = false) {
    const headers = {origin, authorization: 'Bearer ' + role, 'content-type': 'application/json'};
    const req = {method, path, get: key => headers[key], rawBody: Buffer.from(JSON.stringify({useAI}))};
    const response = {
      statusCode: 200, set() { return this; }, type() { return this; },
      status(code) { this.statusCode = code; return this; },
      json(body) { return {status: this.statusCode, body}; },
      send(body) { return this.json(JSON.parse(body)); },
    };
    return handler(req, response);
  }
  return {call, db, quotaDb, created, setClock(value) {clock = value;}, get calls() {return calls;}};
}

test('the same gateway gives a Google trial five daily searches, the tester 150 weekly, and the owner unlimited access', async () => {
  const h = trialGateway();
  const paid = ['/api/interpret', '/api/ai/test', '/api/rules/search', '/api/permits/search'];
  const trial = await h.call('newcomer');
  assert.equal(trial.body.accountType, 'google-trial');
  assert.equal(trial.body.canManageKeys, false);
  assert.equal(Date.parse(trial.body.trialEndsAt), h.created + 30 * 86_400_000);
  assert.equal((await h.call('owner')).body.canManageKeys, true);
  assert.equal((await h.call('tester')).body.accountType, 'test-user');
  assert.equal((await h.call('tester')).body.trialEndsAt, undefined);
  assert.equal((await h.call('newcomer', paid[0], 'POST', false)).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await h.call('newcomer', paid[i % paid.length], 'POST', true)).status, 200);
  const before = h.calls;
  for (const path of paid) {
    const denied = await h.call('newcomer', path, 'POST', true);
    assert.equal(denied.status, 429);
    assert.equal(denied.body.error, 'daily_search_limit');
    assert.equal(denied.body.quota.remaining, 0);
  }
  assert.equal(h.calls, before);
  assert.equal((await h.call('newcomer', '/api/permits/point', 'POST')).status, 200);
  assert.equal((await h.call('newcomer', '/api/quota')).body.limit, 5);
  assert.equal((await h.call('tester', '/api/quota')).body.remaining, 150);
  assert.equal((await h.call('tester', paid[0], 'POST', true)).status, 200);
  assert.equal((await h.call('tester', '/api/quota')).body.remaining, 149);
  assert.equal((await h.call('owner', paid[0], 'POST', true)).status, 200);
  assert.deepEqual((await h.call('owner', '/api/quota')).body, {limited: false});
});

test('trial expires at the exact server instant for free and paid calls, with independent access for existing roles', async () => {
  const h = trialGateway();
  const endsAt = (await h.call('newcomer')).body.trialEndsAt;
  h.setClock(Date.parse(endsAt) - 1);
  assert.equal((await h.call('newcomer')).status, 200);
  h.setClock(Date.parse(endsAt));
  const before = h.calls;
  for (const [path, method] of [['/api/status','GET'], ['/api/quota','GET'], ['/api/permits/point','POST'], ['/api/interpret','POST']]) {
    assert.deepEqual(await h.call('newcomer', path, method), {status: 402, body: {error: 'trial_expired', endsAt}});
  }
  assert.equal(h.calls, before);
  for (const who of ['owner', 'tester']) assert.equal((await h.call(who)).status, 200);
});

test('provider checks, creation cutoff and unavailable trial storage return explicit server errors', async () => {
  const h = trialGateway();
  for (const who of ['existing','password','unverified','unlinked']) {
    assert.deepEqual(await h.call(who), {status: 403, body: {error: 'account_not_allowed'}});
  }
  assert.equal(h.calls, 0);
  h.quotaDb.fail(Error('fixture unavailable'));
  for (const [path, method] of [['/api/quota','GET'], ['/api/interpret','POST']]) {
    assert.deepEqual(await h.call('newcomer', path, method), {status: 503, body: {error: 'daily_quota_unavailable'}});
  }
  assert.equal(h.calls, 0);
  h.db.fail(Error('fixture unavailable'));
  assert.deepEqual(await h.call('newcomer'), {status: 503, body: {error: 'service_unavailable'}});
  assert.equal((await h.call('owner')).status, 200);
});
