import { createChatAgent } from './chat.js';

/**
 * Every agent gets the same context: the shared memory store, the model,
 * and the server config. Add future sub agents here, for example:
 *
 *   inbox: createInboxAgent(context),
 *   calendar: createCalendarAgent(context),
 *   research: createResearchAgent(context),
 *   coding: createCodingAgent(context),
 */
export function createAgents(context) {
  return {
    chat: createChatAgent(context),
  };
}
