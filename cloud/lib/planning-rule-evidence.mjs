import {cleanRuleInput, rankRuleSources} from './rule-answer.mjs';
import {fetchPointCorpus} from './rule-sources.mjs';

const questions = Object.freeze({
  height: 'bouwhoogte maximale bouwlagen aantal verdiepingen hoofdgebouw goothoogte dakopbouw optoppen peil uitzonderingen',
  new_build: 'woning bouwen hoofdgebouw binnen bouwvlak bebouwingspercentage bouwregels omgevingsvergunning uitzonderingen'
});

export function evidenceInput(payload) {
  if (!payload || typeof payload.topic !== 'string' || !Object.hasOwn(questions, payload.topic) ||
      Object.keys(payload).some(key => !['point', 'topic', 'planId'].includes(key))) {
    throw Error('invalid_rules_request');
  }
  const input = cleanRuleInput({point: payload.point, query: questions[payload.topic], planId: payload.planId});
  if (payload.planId != null && !input.planId) throw Error('invalid_rules_request');
  return input;
}

// Ranked official excerpts are evidence for a point. Only a separate comparison
// of the provision's subject, qualifications and measurement can support a result.
export async function collectRuleEvidence(input, dsoKey, fetcher = fetch) {
  if (!dsoKey) return {state: 'unavailable', error: 'dso_key_missing', point: input.point, sources: [],
    coverage: {complete: false, legalCompleteness: false, documentsChecked: 0, warnings: ['dso_key_missing']}};
  const corpus = await fetchPointCorpus(input.point, dsoKey, fetcher);
  const {sources, coverage} = rankRuleSources(corpus, input.query);
  if (input.planId) coverage.warnings.push('Legacy IMRO provisions may also apply: ' + input.planId);
  return {state: sources.length ? 'matches' : 'no_matching_excerpt', point: corpus.point,
    asOf: corpus.asOf, checkedAt: corpus.availableAt, sources, coverage};
}
