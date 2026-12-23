import { AppError } from '../errors.js';
import { createGeminiProvider } from './gemini.js';
import { createOpenAIProvider } from './openai.js';

const PROVIDERS = {
  gemini: {
    create: createGeminiProvider,
    envName: 'GEMINI_API_KEY',
    baseUrlEnvName: 'GEMINI_API_BASE_URL',
    exampleBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    webSearch: true,
  },
  openai: {
    create: createOpenAIProvider,
    envName: 'OPENAI_API_KEY',
    baseUrlEnvName: 'OPENAI_BASE_URL',
    exampleBaseUrl: 'https://openrouter.ai/api/v1',
    webSearch: false,
  },
};

/**
 * Pick the provider from the model name.
 * gemini-* names (without "/") go to Gemini. Any name with "/" or a name that
 * does not start with "gemini" goes to the OpenAI-compatible provider.
 */
export function providerForModel(modelName) {
  if (typeof modelName === 'string' && !modelName.includes('/') && modelName.startsWith('gemini')) {
    return 'gemini';
  }
  return 'openai';
}

export function createModel({ name, models = [name], keys = {}, baseUrls = {} }) {
  const available = models.length > 0 ? models : [name];

  // Unknown model names are never sent to a provider. They use the default.
  function resolveModel(requested) {
    if (typeof requested !== 'string') return name;
    const wanted = requested.trim();
    return available.includes(wanted) ? wanted : name;
  }

  function settingsFor(modelName) {
    const provider = providerForModel(modelName);
    const entry = PROVIDERS[provider];
    const apiKey = typeof keys[provider] === 'string' ? keys[provider].trim() : '';
    const baseUrl = typeof baseUrls[provider] === 'string'
      ? baseUrls[provider].trim().replace(/\/+$/, '')
      : '';
    return { provider, entry, apiKey, baseUrl };
  }

  function notConfiguredMessage(modelName) {
    const { entry, apiKey, baseUrl } = settingsFor(modelName);
    if (!apiKey) {
      return `Milo is not configured for "${modelName}". Add ${entry.envName} to the .env file, then restart the server.`;
    }
    if (!baseUrl) {
      return `Milo is not configured for "${modelName}". Add ${entry.baseUrlEnvName} to the .env file (for example ${entry.exampleBaseUrl}), then restart the server.`;
    }
    return null;
  }

  function isConfigured(modelName = name) {
    return notConfiguredMessage(modelName) === null;
  }

  function assertReady(modelName) {
    const message = notConfiguredMessage(modelName);
    if (message) {
      throw new AppError(message, { status: 503, code: 'MODEL_NOT_CONFIGURED' });
    }
  }

  const clients = new Map();
  function clientFor(modelName) {
    if (!clients.has(modelName)) {
      const { provider, entry, apiKey, baseUrl } = settingsFor(modelName);
      clients.set(modelName, entry.create({ modelName, provider, apiKey, baseUrl }));
    }
    return clients.get(modelName);
  }

  const ready = Object.fromEntries(available.map((item) => [item, isConfigured(item)]));

  return {
    provider: providerForModel(name),
    name,
    models: available,
    ready,
    providerFor: providerForModel,
    supportsWebSearch: (modelName) => PROVIDERS[providerForModel(modelName)].webSearch,
    isConfigured,
    assertReady,
    resolveModel,
    generate: (input) => {
      const modelName = resolveModel(input.model);
      assertReady(modelName);
      return clientFor(modelName).generate({ ...input, model: modelName });
    },
  };
}
