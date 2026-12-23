import { networkInterfaces } from 'node:os';
import { createApp } from './app.js';
import { createAgents } from './agents/index.js';
import { loadConfig } from './config.js';
import { MemoryStore } from './memory/store.js';
import { createModel } from './models/index.js';

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((info) => info && info.family === 'IPv4' && !info.internal)
    .map((info) => info.address);
}

async function main() {
  const config = loadConfig();
  const memory = new MemoryStore(config.memoryFile);
  await memory.init();

  const model = createModel(config.model);
  const agents = createAgents({ memory, model, historyLimit: config.historyLimit, webSearch: config.webSearch });
  const app = createApp({ config, memory, model, agents });

  const server = app.listen(config.port, config.host, () => {
    console.log(`Milo is running on http://localhost:${config.port}`);
    if (config.host === '0.0.0.0') {
      for (const address of lanAddresses()) {
        console.log(`On your home network: http://${address}:${config.port}`);
      }
    }
    console.log(
      `Model: ${model.provider}/${model.name}${model.isConfigured() ? '' : ' (no API key yet)'}`,
    );
    console.log(`Models: ${model.models.join(', ')}`);
    console.log(`Web search: ${config.webSearch ? 'on' : 'off'}`);
    console.log(`Memory: ${memory.filePath}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Milo could not start: port ${config.port} is already in use. Set another PORT in .env.`);
    } else {
      console.error(`Milo could not start: ${error.message}`);
    }
    process.exit(1);
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 5000).unref();
    });
  }
}

main().catch((error) => {
  console.error(`Milo could not start: ${error.message}`);
  process.exit(1);
});
