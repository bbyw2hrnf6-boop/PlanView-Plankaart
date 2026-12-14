import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createDailyTrialQuotaStore,createWeeklyQuotaStore} from '../firebase/functions/weekly-quota.mjs';
import {createTrialEnrollment} from '../firebase/functions/google-trial.mjs';
import {createFeedbackStore} from '../firebase/functions/feedback-store.mjs';
import {createSearchFeedbackStore} from '../firebase/functions/search-feedback-store.mjs';
import {createMonitorStore} from '../firebase/functions/monitor-store.mjs';
import {createAiBudget} from '../firebase/functions/ai-budget.mjs';
import {database} from './firebase-quota-fixture.mjs';

const ttl = JSON.parse(readFileSync(new URL('../firebase/firestore.ttl.json', import.meta.url))).fieldOverrides;
const groups = new Set(ttl.map(field => field.collectionGroup));
const DAY = 86_400_000;

test('TTL fragment targets only timestamped records. Simulated expiry keeps trials and credentials intact', async () => {
  const birth = Date.parse('2026-12-11T12:15:00Z'), now = () => birth;
  const db = database();
  for (const field of ttl) assert.deepEqual(field,{collectionGroup:field.collectionGroup, fieldPath:'expiresAt', ttl:true, indexes:[]});
  assert.equal(ttl.length,groups.size);
  await createWeeklyQuotaStore(db,{now}).reserve('tester',randomUUID());
  await createDailyTrialQuotaStore(db,{now}).reserve('subject',randomUUID());
  await createFeedbackStore(db,{now}).submit('tester',{text:'synthetic', submissionId:randomUUID()});
  await createSearchFeedbackStore(db,{now}).submit('tester',{text:'synthetic', submissionId:randomUUID(),
    kind:'rules', rating:'down', searchId:randomUUID(), outcome:'partial', resultCount:1});
  await createMonitorStore(db,{now}).record({id:randomUUID(), startedAt:new Date(birth).toISOString(),
    user:'Admin', endpoint:'/api/rules/search', status:200, outcome:'partial', model:'none'});
  await createAiBudget(db,() => '5',{now}).reserve(1000);
  assert.deepEqual(groups, new Set([...db.rows.keys()].map(path => path.split('/')[0]).filter(name => name !== 'planview_monitor_meta')));
  for (const [path,row] of db.rows) if (groups.has(path.split('/')[0])) assert.ok(row.expiresAt instanceof Date);
  await createTrialEnrollment(db,async () => ({metadata:{creationTime:new Date(birth).toISOString()}}),now)('uid','trial-subject');
  db.rows.set('planview_private/protected',{expiresAt:new Date(birth)});
  db.rows.set('planview_test_feedback/legacy',{});
  // Evaluate the opt-in TTL policy against this fixture only. Firestore delivery is asynchronous.
  function simulateExpiry(clock) {
    for (const [path,row] of db.rows) if (groups.has(path.split('/')[0]) && row.expiresAt instanceof Date &&
      row.expiresAt.getTime() <= clock) db.rows.delete(path);
  }
  simulateExpiry(birth+3_600_000);
  assert.equal(db.rows.size,ttl.length+2);
  assert.ok(![...db.rows.keys()].some(path => path.includes('_limits/')));
  simulateExpiry(birth+14*DAY);
  assert.ok(![...db.rows.keys()].some(path => /monitor_events|_quota|_reservations/.test(path)));
  assert.ok([...db.rows.keys()].some(path => path.includes('monitor_daily')));
  simulateExpiry(birth+90*DAY);
  assert.ok([...db.rows.keys()].some(path => path.includes('monitor_daily')));
  assert.ok(![...db.rows.keys()].some(path => path.includes('feedback') && !path.includes('legacy')));
  simulateExpiry(birth+91*DAY);
  assert.deepEqual([...db.rows.keys()].sort(),['planview_google_trials/trial-subject','planview_monitor_meta/config','planview_private/protected','planview_test_feedback/legacy']);
});
