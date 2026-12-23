import { AppError } from '../errors.js';

const TIME_ZONE = 'Europe/Berlin';

function buildSystemPrompt(sharedFacts) {
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const lines = [
    "You are Milo, Frederik's always-on personal assistant. He lives in Germany.",
    `Current date and time in Germany: ${now}.`,
    'Reply in short, casual English. Use plain text only: no markdown, no headings, no bullet symbols.',
    'Be direct and useful. If you do not know something, say so. Ask a short question only when you need more information.',
  ];

  const facts = Object.entries(sharedFacts);
  if (facts.length > 0) {
    lines.push('', 'What you know about Frederik (use it when it helps, do not repeat it back):');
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
