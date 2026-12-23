import { readFileSync } from 'node:fs';
import { AppError } from '../errors.js';

const TIME_ZONE = 'Europe/Berlin';

// Edit server/persona.md to change Milo's personality and facts, then restart the server.
const PERSONA = readFileSync(new URL('../persona.md', import.meta.url), 'utf8').trim();

function buildSystemPrompt(sharedFacts) {
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const lines = [
    PERSONA,
    '',
    `Current date and time in Germany: ${now}.`,
  ];

  const facts = Object.entries(sharedFacts);
  if (facts.length > 0) {
    lines.push('', 'Extra shared facts (use them when they help, do not repeat them back):');
    for (const [key, value] of facts) {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      lines.push(`- ${key}: ${text}`);
    }
  }

  return lines.join('\n');
}

export function createChatAgent({ memory, model, historyLimit = 24 }) {
  return {
    name: 'chat',

    async handle({ conversationId, message }) {
      if (!model.isConfigured()) {
        throw new AppError(model.notConfiguredMessage, {
          status: 503,
          code: 'MODEL_NOT_CONFIGURED',
        });
      }

      const [history, sharedFacts] = await Promise.all([
        memory.getMessages(conversationId),
        memory.getFacts(),
      ]);

      const context = history.slice(-historyLimit);
      const reply = await model.generate({
        system: buildSystemPrompt(sharedFacts),
        messages: [...context, { role: 'user', content: message }],
      });

      const at = new Date().toISOString();
      await memory.appendMessages(conversationId, [
        { role: 'user', content: message, at },
        { role: 'assistant', content: reply, at },
      ]);

      return { reply };
    },
  };
}
