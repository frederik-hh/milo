import { readFileSync } from 'node:fs';
import { AppError } from '../errors.js';

const TIME_ZONE = 'Europe/Berlin';

// Edit server/persona.md to change Milo's personality and facts, then restart the server.
const PERSONA = readFileSync(new URL('../persona.md', import.meta.url), 'utf8').trim();

function buildSystemPrompt(sharedFacts, webSearch) {
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const searchLine = webSearch
    ? 'Web search is on for this chat. You can search the web when you need current facts. If you are unsure, say so.'
    : 'Web search is off right now. You cannot look anything up on the web. If you do not know something, say so.';

  const lines = [
    PERSONA,
    '',
    `Current date and time in Germany: ${now}.`,
    searchLine,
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

export function createChatAgent({ memory, model, historyLimit = 24, webSearch = true }) {
  return {
    name: 'chat',

    async handle({ conversationId, message, model: requestedModel }) {
      if (!model.isConfigured()) {
        throw new AppError(model.notConfiguredMessage, {
          status: 503,
          code: 'MODEL_NOT_CONFIGURED',
        });
      }

      const chosenModel = model.resolveModel(requestedModel);
      const [history, sharedFacts] = await Promise.all([
        memory.getMessages(conversationId),
        memory.getFacts(),
      ]);

      const context = history.slice(-historyLimit);
      const reply = await model.generate({
        model: chosenModel,
        webSearch,
        system: buildSystemPrompt(sharedFacts, webSearch),
        messages: [...context, { role: 'user', content: message }],
      });

      const at = new Date().toISOString();
      await memory.appendMessages(conversationId, [
        { role: 'user', content: message, at },
        { role: 'assistant', content: reply, at },
      ]);

      return { reply, model: chosenModel };
    },
  };
}
