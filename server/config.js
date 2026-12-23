import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Read .env from the project folder, even when Milo is started from another folder.
dotenv.config({ path: path.join(ROOT_DIR, '.env'), quiet: true });

const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_OPENAI_BASE_URL = 'https://openrouter.ai/api/v1';

function readPort(value) {
  const port = Number(value ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a whole number between 1 and 65535 (got "${value}").`);
  }
  return port;
}

function readText(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || fallback;
}

function readBool(value, fallback) {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (['true', '1', 'yes', 'on'].includes(text)) return true;
  if (['false', '0', 'no', 'off'].includes(text)) return false;
  return fallback;
}

function readModels(value, defaultName) {
  const list = (typeof value === 'string' ? value.split(',') : [])
    .map((item) => item.trim())
    .filter(Boolean);
  const unique = [...new Set(list)];
  if (unique.length === 0) return [defaultName];
  if (!unique.includes(defaultName)) unique.unshift(defaultName);
  return unique;
}

function readBaseUrl(value, fallback) {
  return readText(value, fallback).replace(/\/+$/, '');
}

export function loadConfig(env = process.env) {
  const defaultModel = readText(env.MODEL_NAME, 'gemini-3.5-flash-lite');

  return {
    rootDir: ROOT_DIR,
    publicDir: path.join(ROOT_DIR, 'public'),
    port: readPort(env.PORT),
    host: readText(env.HOST, '0.0.0.0'),
    memoryFile: env.MEMORY_FILE
      ? path.resolve(ROOT_DIR, env.MEMORY_FILE)
      : path.join(ROOT_DIR, 'data', 'memory.json'),
    historyLimit: 24,
    webSearch: readBool(env.WEB_SEARCH, true),
    model: {
      name: defaultModel,
      models: readModels(env.MODELS, defaultModel),
      baseUrls: {
        gemini: readBaseUrl(env.GEMINI_API_BASE_URL, DEFAULT_GEMINI_BASE_URL),
        openai: readBaseUrl(env.OPENAI_BASE_URL, DEFAULT_OPENAI_BASE_URL),
      },
      keys: {
        gemini: readText(env.GEMINI_API_KEY, ''),
        openai: readText(env.OPENAI_API_KEY, ''),
      },
    },
  };
}
