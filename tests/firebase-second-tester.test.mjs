import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createGateway} from '../firebase/functions/gateway.mjs';
import {createFeedbackApi} from '../firebase/functions/feedback-api.mjs';
import {createSearchFeedbackApi} from '../firebase/functions/search-feedback-api.mjs';
import {createMonitoredEngine} from '../firebase/functions/monitored-engine.mjs';
import {TEST_ACCOUNTS} from '../firebase/functions/login-policy.mjs';

const origin = 'https://testing.example';
const pins = {testUserUid: () => 'tester-two', testUser03Uid: () => 'tester-three', ownerUid: () => 'owner'};
function session(uid, email, provider = 'password') {
  return {uid, email, email_verified: true, firebase: {
    sign_in_provider: provider, identities: {'google.com': ['test-subject']},
  }};
}

function harness(permissions = pins) {
  let token;
  const quota = [], feedback = [], events = [], trials = [];
  const submit = async (uid, value, name) => {
    feedback.push({uid, name});
    return {receipt: {id: 'receipt'}};
  };
  const shared = {...permissions, store: {submit}};
  const engine = createMonitoredEngine({
    ...permissions, feedbackApi: createFeedbackApi(shared), searchFeedbackApi: createSearchFeedbackApi(shared),
    engine: async () => Response.json({configured: true}),
    quotaStore: {status: async uid => {quota.push(uid); return {limit: 150};}},
    store: {record: async event => events.push(event.user)},
  });
  const gateway = createGateway({...permissions,
    allowedEmails: () => ['owner@example.test', ...TEST_ACCOUNTS.map(({email}) => email)].join(','),
    verifyToken: async () => token, enrollTrial: async uid => {trials.push(uid); return null;},
    origins: new Set([origin]), engine, environment: () => ({}),
  });
  async function run(identity, path, body) {
    token = identity;
    const req = {path, method: body === undefined ? 'GET' : 'POST',
      get: key => ({origin, authorization: 'Bearer test', 'content-type': 'application/json'})[key],
      rawBody: body === undefined ? null : Buffer.from(JSON.stringify(body))};
    const res = {set() {}, status(code) {this.code = code; return this;}, type() {return this;},
      json(value) {this.body = value; return this;}, send(text) {this.body = JSON.parse(text); return this;}};
    await gateway(req, res);
    return res;
  }
  return {run, quota, feedback, events, trials};
}

test('two independently pinned password testers have individual weekly quota and attributed feedback', async () => {
  const h = harness();
  for (const [index, uid] of ['tester-two', 'tester-three'].entries()) {
    const {email, name} = TEST_ACCOUNTS[index];
    const tester = session(uid, email);
    const status = await h.run(tester, '/api/status');
    assert.equal(status.code, 200);
    assert.deepEqual(status.body, {configured: true, accountType: 'test-user', testerName: name});
    assert.deepEqual((await h.run(tester, '/api/quota')).body, {limited: true, limit: 150});
    assert.equal((await h.run(tester, '/api/feedback', {text: 'Example', submissionId: randomUUID()})).code, 201);
    assert.equal((await h.run(tester, '/api/search-feedback', {submissionId: randomUUID(), searchId: randomUUID(),
      kind: 'sites', rating: 'up', text: '', outcome: 'complete', resultCount: 2})).code, 201);
    assert.equal((await h.run(tester, '/api/admin/feedback')).code, 403);
    assert.equal((await h.run(tester, '/api/admin/search-feedback')).code, 403);
    assert.equal((await h.run(tester, '/api/admin/monitoring')).code, 403);
    assert.deepEqual(h.feedback.slice(-2), [{uid, name}, {uid, name}]);
  }
  assert.deepEqual(h.events, TEST_ACCOUNTS.map(a => a.name));
  assert.deepEqual(h.quota, ['tester-two', 'tester-three']);
  assert.deepEqual(h.trials, []);
  const owner = session('owner', 'owner@example.test', 'google.com');
  assert.deepEqual((await h.run(owner, '/api/quota')).body, {limited: false});
  assert.deepEqual((await h.run(owner, '/api/status')).body, {configured: true});
});

test('pinned names, UIDs and sign-in providers must agree even if an address is also on the email allowlist', async () => {
  const h = harness();
  const [two, three] = TEST_ACCOUNTS;
  const attempts = [
    session('tester-three', two.email),
    session('tester-two', three.email),
    session('unrelated', three.email),
    session('unrelated', three.email, 'google.com'),
    session('tester-three', three.email, 'google.com'),
    session('tester-three', 'owner@example.test', 'google.com'),
  ];
  for (const identity of attempts) assert.equal((await h.run(identity, '/api/status')).code, 403);
  assert.deepEqual(h.trials, []);
  for (const mismatch of [{testUser03Uid: () => ''}, {testUser03Uid: () => 'tester-two'}, {ownerUid: () => 'tester-three'}]) {
    const h = harness({...pins, ...mismatch});
    assert.equal((await h.run(session('tester-three', three.email), '/api/status')).code, 403);
    assert.deepEqual(h.trials, []);
  }
});
