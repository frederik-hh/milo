# Agents

Each agent is one module in this folder. An agent can use the shared memory store,
the configured model, and the server config. The chat agent is the first one.
Inbox, Calendar, Research, and Coding can be added the same way.

## Add a sub agent

1. Create `server/agents/inbox.js`:

   ```js
   export function createInboxAgent({ memory, model }) {
     return {
       name: 'inbox',
       async handle(input) {
         const facts = await memory.getFacts();
         const reply = await model.generate({ system: '...', messages: [{ role: 'user', content: input }] });
         await memory.remember('inbox.lastCheck', new Date().toISOString());
         return { reply };
       },
     };
   }
   ```

2. Register it in `server/agents/index.js`:

   ```js
   import { createInboxAgent } from './inbox.js';
   // inside createAgents(context):
   inbox: createInboxAgent(context),
   ```

3. Add a route in `server/app.js` that calls `agents.inbox.handle(...)`.
   Use the same `AppError` shape for errors, so the web app can show them.

## Shared memory

`memory` is the `MemoryStore` in `server/memory/store.js`. It is safe to share
between agents. Use your own key names to avoid clashes.

- `getFacts()`, `getFact(key)` - read shared notes.
- `remember(key, value)`, `forget(key)` - change shared notes.
- `getMessages(conversationId)`, `appendMessages(conversationId, messages)`,
  `clearConversation(conversationId)` - read and change chat history.
