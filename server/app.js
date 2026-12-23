import { randomUUID } from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { AppError } from './errors.js';

const CONVERSATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_LENGTH = 4000;

function readConversationId(value, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === '')) {
    return randomUUID();
  }
  if (typeof value !== 'string' || !CONVERSATION_ID_PATTERN.test(value)) {
    throw new AppError('conversationId is not valid.', {
      status: 400,
      code: 'INVALID_CONVERSATION_ID',
    });
  }
  return value.toLowerCase();
}

export function createApp({ config, memory, model, agents }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      model: {
        provider: model.provider,
        name: model.name,
        models: model.models,
        configured: model.isConfigured(),
      },
      webSearch: config.webSearch,
    });
  });

  app.post('/api/chat', async (req, res, next) => {
    try {
      if (!model.isConfigured()) {
        throw new AppError(model.notConfiguredMessage, {
          status: 503,
          code: 'MODEL_NOT_CONFIGURED',
        });
      }

      const { message, conversationId: rawConversationId, model: requestedModel } = req.body ?? {};

      if (typeof message !== 'string' || message.trim().length === 0) {
        throw new AppError('Type a message first.', {
          status: 400,
          code: 'INVALID_MESSAGE',
        });
      }

      const text = message.trim();
      if (text.length > MAX_MESSAGE_LENGTH) {
        throw new AppError(`That message is too long. Keep it under ${MAX_MESSAGE_LENGTH} characters.`, {
          status: 400,
          code: 'MESSAGE_TOO_LONG',
        });
      }

      const conversationId = readConversationId(rawConversationId, { optional: true });
      const { reply, model: usedModel } = await agents.chat.handle({
        conversationId,
        message: text,
        model: requestedModel,
      });

      res.json({
        conversationId,
        reply,
        model: { provider: model.provider, name: usedModel },
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/conversations/:conversationId/messages', async (req, res, next) => {
    try {
      const conversationId = readConversationId(req.params.conversationId);
      const messages = await memory.getMessages(conversationId);
      res.json({ conversationId, messages });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Unknown API route.' },
    });
  });

  app.use(express.static(path.join(config.publicDir), { index: 'index.html' }));

  // JSON parse errors, oversized bodies, and errors from routes.
  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong on the server.';

    if (error instanceof AppError) {
      status = error.status;
      code = error.code;
      message = error.message;
    } else if (error.type === 'entity.too.large') {
      status = 413;
      code = 'BODY_TOO_LARGE';
      message = 'That request is too large.';
    } else if (error.type === 'entity.parse.failed') {
      status = 400;
      code = 'INVALID_JSON';
      message = 'The request body is not valid JSON.';
    }

    if (status >= 500 && !(error instanceof AppError)) {
      console.error('Unexpected server error:', error);
    }

    res.status(status).json({ error: { code, message } });
  });

  return app;
}
