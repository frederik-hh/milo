import { AppError } from '../errors.js';

const TIMEOUT_MS = 45_000;

/**
 * Google Gemini provider, using the generateContent REST endpoint.
 * The key goes in a header, never in the URL.
 */
export function createGeminiProvider({ modelName, apiKey, baseUrl }) {
  async function post(body) {
    let response;
    try {
      response = await fetch(`${baseUrl}/models/${encodeURIComponent(modelName)}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new AppError('Gemini took too long to answer. Please try again.', {
          status: 504,
          code: 'MODEL_TIMEOUT',
        });
      }
      throw new AppError("Milo could not reach Gemini. Check the server's internet connection.", {
        status: 502,
        code: 'MODEL_UNREACHABLE',
      });
    }

    const data = await response.json().catch(() => null);
    return { response, data };
  }

  function buildBody(messages, system, withSearch) {
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((message) => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }],
      })),
    };
    if (withSearch) {
      body.tools = [{ google_search: {} }];
    }
    return body;
  }

  // Some models do not support the google_search tool. Try once without it.
  function isGroundingError(status, data) {
    if (status !== 400) return false;
    const detail = typeof data?.error?.message === 'string' ? data.error.message : '';
    return /google_search|google search|grounding|\btools?\b/i.test(detail);
  }

  async function generate({ system, messages, webSearch = false }) {
    const withSearch = Boolean(webSearch);
    let { response, data } = await post(buildBody(messages, system, withSearch));

    if (withSearch && isGroundingError(response.status, data)) {
      ({ response, data } = await post(buildBody(messages, system, false)));
    }

    if (!response.ok) {
      const detail = typeof data?.error?.message === 'string' ? data.error.message.slice(0, 200) : '';
      throw new AppError(
        `Gemini returned an error (${response.status})${detail ? `: ${detail}` : '.'}`,
        { status: 502, code: 'MODEL_ERROR' },
      );
    }

    const text = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .filter((part) => typeof part === 'string' && part.length > 0)
      .join('')
      .trim();

    if (!text) {
      const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
      throw new AppError(
        `Gemini gave no reply${reason ? ` (${reason})` : ''}. Please try again or rephrase the message.`,
        { status: 502, code: 'MODEL_EMPTY_RESPONSE' },
      );
    }

    return text;
  }

  return { generate };
}
