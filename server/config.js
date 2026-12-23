import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Read .env from the project folder, even when Milo is started from another folder.
dotenv.config({ path: path.join(ROOT_DIR, '.env'), quiet: true });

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

export function loadConfig(env = process.env) {
  return {
    rootDir: ROOT_DIR,
    publicDir: path.join(ROOT_DIR, 'public'),
    port: readPort(env.PORT),
    host: readText(env.HOST, '0.0.0.0'),
    memoryFile: env.MEMORY_FILE
      ? path.resolve(ROOT_DIR, env.MEMORY_FILE)
      : path.join(ROOT_DIR, 'data', 'memory.json'),
    historyLimit: 24,
    model: {
      provider: readText(env.MODEL_PROVIDER, 'gemini').toLowerCase(),
      name: readText(env.MODEL_NAME, 'gemini-3.5-flash-lite'),
      baseUrl: readText(env.GEMINI_API_BASE_URL, 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, ''),
      keys: {
        gemini: readText(env.GEMINI_API_KEY, ''),
      },
    },
  };
}
