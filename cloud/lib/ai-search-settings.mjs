// Server-owned, bounded choices for all PlanView AI search calls.
export const defaultSearchSettings = Object.freeze({ model: 'gpt-6-luna', reasoning: 'high' });
const efforts = Object.freeze(['low', 'medium', 'high']);
export const searchModels = Object.freeze([
  Object.freeze({ id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', reasoning: efforts }),
  Object.freeze({ id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', reasoning: efforts }),
  Object.freeze({ id: 'gpt-6-luna', label: 'GPT-6 Luna', reasoning: efforts })
]);

export function validSearchSettings(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === 2
    && typeof value.model === 'string' && typeof value.reasoning === 'string'
    && searchModels.some(option => option.id === value.model && option.reasoning.includes(value.reasoning));
}

export function searchSettingsOwner(env) {
  const owner = env.PLANVIEW_CREDENTIAL_OWNER_UID;
  return typeof owner === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(owner) ? owner : null;
}

export function hasSearchSettingsStore(env) {
  return !!searchSettingsOwner(env) && typeof env.AI_SEARCH_SETTINGS?.get === 'function'
    && typeof env.AI_SEARCH_SETTINGS?.set === 'function';
}

export function searchMetadata(settings = defaultSearchSettings) {
  if (!validSearchSettings(settings)) throw new Error('invalid_ai_model_settings');
  return { model: settings.model, reasoning: settings.reasoning, backend: 'openai-api' };
}

