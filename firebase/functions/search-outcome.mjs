import {inspectJson, priceCatalog} from './request-meter.mjs';

// Associate each gateway operation with its primary source, once per request.
// The provider-call counters remain separate (one search may call many).
const sources = new Map([
  ['/api/dso/rules', 'DSO'], ['/api/rules/evidence', 'DSO'], ['/api/rules/search', 'DSO'],
  ['/api/permits/discover', 'KOOP'], ['/api/permits/point', 'KOOP'], ['/api/permits/search', 'KOOP'],
  ['/api/rp/plan', 'RP'], ['/api/routes', 'Routing'],
  ['/api/interpret', 'OpenAI'], ['/api/ai/test', 'OpenAI'],
]);
const sourceNames = new Set(sources.values());
const models = new Set([...Object.keys(priceCatalog.models), 'multiple', 'unknown', 'none']);
const states = ['complete', 'partial', 'unavailable', 'unknown'];
export const safeModel = model => models.has(model) ? model : 'unknown';
export const safeOutcome = outcome => states.includes(outcome) ? outcome : 'unknown';

function classify(data) {
  const {coverage, state, routes, instruments} = data;
  if (state === 'unavailable' || data.available === false || coverage?.available === false ||
      data.error || (coverage?.documentsChecked === 0 && coverage.complete === false && !data.sources?.length))
    return 'unavailable';
  if (Array.isArray(routes) && routes.some(row => row?.status === 'unavailable'))
    return routes.some(row => row?.status === 'available') ? 'partial' : 'unavailable';
  if (Array.isArray(instruments) && instruments.some(row => row?.error))
    return instruments.every(row => row?.error) ? 'unavailable' : 'partial';
  if (state === 'partial' || data.partial || data.complete === false || coverage?.partial || coverage?.complete === false)
    return 'partial';
  return 'complete';
}

export async function inspectOutcome(path, response) {
  if (!sources.has(path)) return 'unknown';
  if (!response.ok) return 'unavailable';
  return await inspectJson(response, classify, 2 * 1024 * 1024) || 'unknown';
}

// Revalidate stored dimensions, including on reads of legacy documents.
export function outcomeCounts(previous, event) {
  const groups = new Map();
  function group(source, model) {
    const key = source + '/' + safeModel(model);
    if (!groups.has(key)) groups.set(key, {source, model: safeModel(model), complete: 0, partial: 0, unavailable: 0, unknown: 0});
    return groups.get(key);
  }
  if (Array.isArray(previous)) for (const row of previous) {
    if (!sourceNames.has(row?.source)) continue;
    const totals = group(row.source, row.model);
    for (const key of states) if (Number.isSafeInteger(row[key]) && row[key] >= 0) totals[key] = row[key];
  }
  const source = sources.get(event?.endpoint);
  if (source) group(source, event.model)[safeOutcome(event.outcome)]++;
  return [...groups.values()];
}
