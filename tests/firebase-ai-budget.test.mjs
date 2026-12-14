import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from './firebase-quota-fixture.mjs';
import {budgetMicros, createAiBudget} from '../firebase/functions/ai-budget.mjs';
import {createRequestMeter, reservationMicros} from '../firebase/functions/request-meter.mjs';
import {createMonitoredEngine} from '../firebase/functions/monitored-engine.mjs';

const endpoint = 'https://api.openai.com/v1/responses';
const body = JSON.stringify({model:'gpt-6-luna', input:[{role:'user', content:'secret prompt'}], max_output_tokens:8192});
const options = {method:'POST', body};
const measured = () => Response.json({model:'gpt-6-luna', service_tier:'default', usage:{
  input_tokens:100, output_tokens:10, input_tokens_details:{cached_tokens:0, cache_write_tokens:0}}});

test('budget is a validated decimal in USD. Invalid values and unsupported requests fail closed', async () => {
  assert.equal(budgetMicros('0.000001'), 1);
  assert.equal(budgetMicros('5.1'), 5_100_000);
  for (const invalid of ['', 'NaN', '1e3', '-1', '0.0000001', '5,10', 100, 'Infinity']) assert.throws(() => budgetMicros(invalid));
  assert.equal(await createAiBudget(database(), () => '0').reserve(1), null);
  for (const invalid of [undefined, '{}', body.replace('gpt-6-luna','unknown'), body.replace('8192','0')]) {
    assert.throws(() => reservationMicros(invalid));
  }
});

test('two instances competing for the final daily allowance serialize and settle exactly once', async () => {
  const db = database();
  let time = Date.parse('2026-03-29T21:59:50.000Z');
  const budgets = [1,2].map(() => createAiBudget(db, () => '0.005', {now:() => time}));
  const attempts = await Promise.all(Array.from({length:40}, (_,i) => budgets[i%2].reserve(1000)));
  const holds = attempts.filter(Boolean);
  assert.equal(holds.length, 5);
  assert.equal(db.rows.size, 6);
  assert.deepEqual(await budgets[0].status(), {limitMicros:5000, usedMicros:5000, resetsAt:'2026-03-29T22:00:00.000Z'});
  assert.deepEqual(await Promise.all([holds[0](100), holds[0](100)]), [true,false]);
  assert.equal((await budgets[1].status()).usedMicros, 4100);
  assert.ok(await budgets[0].reserve(900));
  assert.equal(await budgets[1].reserve(1), null);
  time += 10_000;
  assert.ok(await budgets[1].reserve(10));
  assert.ok(await holds[1](80));
  assert.equal((await budgets[0].status()).usedMicros, 10, 'late credits stay with the original day');
  for (const row of db.rows.values()) assert.ok(row.expiresAt instanceof Date && row.expiresAt > time);
});

test('reserve every prompt, charge measured usage, retain holds for unknown usage and provider failures', async () => {
  const db = database(), budget = createAiBudget(db, () => '1');
  const ceiling = reservationMicros(body);
  const responses = [measured(), Response.json({model:'unexpected-private-label'}), null];
  const meter = createRequestMeter({budget, fetcher:async () => {
    const response = responses.shift();
    if (!response) throw Error('private');
    return response;
  }});
  await meter.fetch(endpoint, options);
  await meter.finish();
  assert.equal((await budget.status()).usedMicros, 15);
  await meter.fetch(endpoint, options);
  await assert.rejects(meter.fetch(endpoint, options));
  assert.equal((await meter.finish()).prompts, 3);
  assert.equal((await budget.status()).usedMicros, 15 + 2 * ceiling);
  assert.doesNotMatch(JSON.stringify([...db.rows]), /secret|private|prompt/);
});

test('the owner and testers share one budget. Denied calls refund unused slots, preserve free search and source evidence', async () => {
  const db = database(), budget = createAiBudget(db, () => '0');
  const events = [];
  let refunds = 0, calls = 0;
  const wrapper = createMonitoredEngine({
    budget, ownerUid:() => 'owner', testUserUid:() => 'tester', store:{record:event => events.push(event)},
    quotaStore:{reserve:async () => ({allowed:true,reservation:{}}),refund:async () => refunds++},
    fetcher:async () => { calls++; return measured(); },
    engine:async (request, env, user, config, schema, fetcher) => {
      if (request.url.endsWith('/routes')) return Response.json({routes:[{status:'available'}]});
      try { await fetcher(endpoint, options); } catch {
        if (request.url.endsWith('/permits/search')) return Response.json({sources:[{id:'one'}],coverage:{warnings:['ai_unavailable']}});
        return Response.json({error:'provider_unavailable'}, {status:502});
      }
      return Response.json({ok:true});
    },
  });
  const run = (user, path) => wrapper(new Request('https://test/api/'+path,{method:'POST'}),{},user);
  for (const user of ['owner','tester']) {
    const denied = await run(user,'interpret');
    assert.equal(denied.status,429);
    assert.deepEqual(await denied.json(),{error:'daily_ai_budget'});
  }
  const sources = await run('tester','permits/search');
  assert.equal(sources.status,200);
  assert.deepEqual(await sources.json(),{sources:[{id:'one'}],coverage:{warnings:['daily_ai_budget'],partial:true}});
  assert.equal(events.at(-1).outcome,'partial');
  assert.equal((await run('tester','routes')).status,200);
  assert.equal(refunds,2);
  assert.equal(calls,0);
  assert.ok(events.every(event => event.metrics.prompts === 0));
  db.fail(Error('private'));
  const failed = await run('owner','interpret');
  assert.equal(failed.status,503);
  assert.deepEqual(await failed.json(),{error:'ai_budget_unavailable'});
});

test('a second permit prompt cannot bypass the project limit', async () => {
  const db = database(), budget = createAiBudget(db, () => (reservationMicros(body) / 1e6).toFixed(6));
  let calls = 0;
  const meter = createRequestMeter({budget, fetcher:async () => { calls++; return Response.json({}); }});
  await meter.fetch(endpoint, options);
  await assert.rejects(meter.fetch(endpoint, options), /daily_ai_budget/);
  assert.equal((await meter.finish()).prompts,1);
  assert.equal(calls,1);
});

test('unmetered OpenAI endpoints and damaged counters deny traffic, and failed settlement keeps the full reservation', async () => {
  const db = database();
  const budget = createAiBudget(db, () => '5', {now:() => Date.parse('2026-12-11T12:15:00Z')});
  let failures = 0, calls = 0;
  const create = () => createRequestMeter({budget,onBudgetError:() => failures++,fetcher:async () => {
    calls++;
    db.fail(Error('storage offline'));
    return measured();
  }});
  await assert.rejects(create().fetch('https://api.openai.com/v1/new',options),/ai_budget_unavailable/);
  const meter = create();
  await meter.fetch(endpoint,options);
  assert.equal((await meter.finish()).prompts,1);
  db.fail(null);
  assert.equal((await budget.status()).usedMicros,reservationMicros(body));
  db.rows.set('planview_ai_budget/2026-12-11',{usedMicros:-1});
  await assert.rejects(create().fetch(endpoint,options),/ai_budget_unavailable/);
  assert.equal(failures,3);
  assert.equal(calls,1);
});

test('owner budget snapshot is separate from the monitoring window and access remains private', async () => {
  const budget = createAiBudget(database(),() => '5');
  await budget.reserve(1000);
  const wrapper = createMonitoredEngine({budget,ownerUid:() => 'owner',store:{read:async () => ({})}});
  const read = uid => wrapper(new Request('https://test/api/admin/monitoring'),{},uid);
  assert.equal((await read('tester')).status,403);
  const dashboard = await (await read('owner')).json();
  assert.equal(dashboard.budget.limitMicros,5_000_000);
  assert.equal(dashboard.budget.usedMicros,1000);
});
