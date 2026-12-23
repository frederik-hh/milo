import { AppError } from '../errors.js';

const TIMEOUT_MS = 45_000;

function textFromContent(content) {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        return typeof part?.text === 'string' ? part.text : '';
      })
      .join('')
      .trim();
  }
  return '';
}

function readErrorDetail(data, raw) {
  let candidate = raw;
  if (typeof data?.error?.message === 'string') {
    candidate = data.error.message;
  } else if (typeof data?.error === 'string') {
    candidate = data.error;
  } else if (typeof data?.message === 'string') {
    candidate = data.message;
  }
  if (typeof candidate !== 'string') return '';
  return candidate.replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 300);
}

function readableError(status, detail) {
  const suffix = detail ? `: ${detail}` : '';
  if (status === 401 || status === 403) {
    return new AppError(
      `The OpenAI-compatible provider rejected the API key (${status})${suffix}. Check OPENAI_API_KEY and OPENAI_BASE_URL.`,
      { status: 502, code: 'MODEL_AUTH_ERROR' },
    );
  }
  if (status === 429) {
    return new AppError(
      `The OpenAI-compatible provider is rate limited or out of quota (429)${suffix}. Wait a bit and try again, or check your plan and credits.`,
      { status: 429, code: 'MODEL_RATE_LIMITED' },
    );
  }
  if (status === 404) {
    return new AppError(
      `The OpenAI-compatible provider could not find the model or route (404)${suffix}. Check the model name and OPENAI_BASE_URL.`,
      { status: 502, code: 'MODEL_ERROR' },
    );
  }
  return new AppError(
    `The OpenAI-compatible provider returned an error (${status})${suffix}.`,
    { status: 502, code: 'MODEL_ERROR' },
  );
}

/**
 * OpenAI-compatible provider (OpenRouter, OpenAI, and other services with the
 * same /chat/completions API). Plain chat only. No web search.
 */
export function createOpenAIProvider({ modelName, apiKey, baseUrl }) {
  async function generate({ system, messages }) {
    const body = {
      model: modelName,
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        ...messages.map((message) => ({
          role: message.role === 'assistant' ? 'assistant' : 'user',
          content: message.content,
        })),
      ],
    };

    let response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new AppError('The OpenAI-compatible provider took too long to answer. Please try again.', {
          status: 504,
          code: 'MODEL_TIMEOUT',
        });
      }
      throw new AppError(
        "Milo could not reach the OpenAI-compatible provider. Check the server's internet connection and OPENAI_BASE_URL.",
        { status: 502, code: 'MODEL_UNREACHABLE' },
      );
    }

    const raw = await response.text().catch(() => '');
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw readableError(response.status, readErrorDetail(data, raw));
    }

    const text = textFromContent(data?.choices?.[0]?.message?.content);
    if (!text) {
      const reason = data?.choices?.[0]?.finish_reason;
      throw new AppError(
        `The OpenAI-compatible provider gave no reply${reason ? ` (${reason})` : ''}. Please try again or pick another model.`,
        { status: 502, code: 'MODEL_EMPTY_RESPONSE' },
      );
    }

    return text;
  }

  return { generate };
}
