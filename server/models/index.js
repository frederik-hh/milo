import { AppError } from '../errors.js';
import { createGeminiProvider } from './gemini.js';

// To add OpenRouter later: write ./openrouter.js with the same { generate } shape,
// add it here, and add OPENROUTER_API_KEY to config.model.keys.
const PROVIDERS = {
  gemini: {
    create: createGeminiProvider,
    envName: 'GEMINI_API_KEY',
    label: 'Gemini',
  },
};

export function createModel({ provider, name, models = [name], baseUrl, keys = {} }) {
  const entry = PROVIDERS[provider];

  if (!entry) {
    throw new Error(
      `Unknown MODEL_PROVIDER "${provider}". Available providers: ${Object.keys(PROVIDERS).join(', ')}.`,
    );
  }

  const apiKey = keys[provider] || '';
  const available = models.length > 0 ? models : [name];

  // Unknown model names are never sent to the provider. They use the default.
  function resolveModel(requested) {
    if (typeof requested !== 'string') return name;
    const wanted = requested.trim();
    return available.includes(wanted) ? wanted : name;
  }

  const clients = new Map();
  function clientFor(modelName) {
    if (!clients.has(modelName)) {
      clients.set(modelName, entry.create({ modelName, apiKey, baseUrl }));
    }
    return clients.get(modelName);
  }

  return {
    provider,
    name,
    models: available,
    isConfigured: () => Boolean(apiKey),
    notConfiguredMessage: `Milo is not configured yet. Add ${entry.envName} to the .env file, then restart the server.`,
    resolveModel,
    generate: (input) => clientFor(resolveModel(input.model)).generate(input),
  };
}
