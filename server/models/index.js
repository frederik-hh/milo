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

export function createModel({ provider, name, baseUrl, keys = {} }) {
  const entry = PROVIDERS[provider];

  if (!entry) {
    throw new Error(
      `Unknown MODEL_PROVIDER "${provider}". Available providers: ${Object.keys(PROVIDERS).join(', ')}.`,
    );
  }

  const apiKey = keys[provider] || '';
  const client = entry.create({ modelName: name, apiKey, baseUrl });

  return {
    provider,
    name,
    isConfigured: () => Boolean(apiKey),
    notConfiguredMessage: `Milo is not configured yet. Add ${entry.envName} to the .env file, then restart the server.`,
    generate: (input) => client.generate(input),
  };
}
