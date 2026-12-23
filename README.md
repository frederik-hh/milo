# Milo

Milo is Frederik's personal assistant. This first version is one small Node.js server and a chat web app. The web app works in a browser on a phone or iPad (mobile layout) and on a desktop.

The separate Android and Windows apps are not in this version. They can both use this same server later. No server is set up or deployed yet.

## What is inside

- `server/` – Express server with `POST /api/chat`, `GET /api/conversations/:id/messages`, and `GET /api/health`.
- `server/memory/store.js` – one shared memory store in `data/memory.json` (chat history and shared facts). The file is created on first start.
- `server/agents/` – the chat agent. Inbox, Calendar, Research, and Coding can be added later as separate modules that share the memory store. See `server/agents/README.md`.
- `server/models/` – two providers and the model factory. `gemini.js` uses Google Gemini. `openai.js` uses any OpenAI-compatible API (OpenRouter, OpenAI, and others). The model factory sends each model name to the right provider.
- `public/` – the chat UI in plain HTML, CSS, and JS. No build step.

## Run on Debian

Node.js 20 or newer is needed. Node.js 22 LTS is a good choice.

1. Install Node.js and npm:

   ```bash
   sudo apt update
   sudo apt install -y curl ca-certificates
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   node --version
   ```

2. Put this project folder on the ThinkCentre, open it, and install the packages:

   ```bash
   cd milo
   npm install
   ```

3. Create the config file and add your key:

   ```bash
   cp .env.example .env
   nano .env
   ```

   Set `GEMINI_API_KEY` to a key from <https://aistudio.google.com/apikey>. Never commit `.env`.

4. For a quick test, start the server:

   ```bash
   npm start
   ```

   Open <http://localhost:3000> on the ThinkCentre.

   If `GEMINI_API_KEY` is empty, the server still starts. The chat then shows a clear error: "Milo is not configured for \"gemini-3.5-flash-lite\". Add GEMINI_API_KEY to the .env file, then restart the server."

5. For always-on use, stop the test server with Ctrl+C, then start Milo with pm2:

   ```bash
   sudo npm install -g pm2
   pm2 start server/index.js --name milo
   pm2 save
   pm2 startup
   ```

   `pm2 startup` prints one `sudo` command. Copy and run that command to start Milo after a reboot.

   Useful pm2 commands:

   ```bash
   pm2 logs milo        # see the server log
   pm2 restart milo     # restart after changing .env or code
   pm2 status
   ```

## Reach Milo from your phone or iPad

The server must listen on `0.0.0.0` so other devices can connect. This is the default (`HOST=0.0.0.0` in `.env`). If you set `HOST=127.0.0.1`, only the ThinkCentre itself can open the page.

Use the ThinkCentre's home network IP address as the host and `3000` as the port. The server prints its home network addresses on start. You can also find the ThinkCentre address with:

```bash
hostname -I
```

Connect the phone or iPad to the same home Wi-Fi. Open this address in the browser, using your ThinkCentre IP:

```text
http://<ThinkCentre-IP>:3000
```

For example: `http://192.168.1.50:3000`.

- On iPhone or iPad, use Safari: Share > Add to Home Screen.
- On Android, use Chrome's menu: Add to Home screen.

If the phone or iPad cannot connect:

- Check that the device is on the same home network, not a guest network. Some routers block devices from talking to each other ("client isolation").
- Check that `.env` has `HOST=0.0.0.0` and that Milo was restarted after the change.
- If `ufw` is active on Debian, allow the port: `sudo ufw allow 3000/tcp` (check with `sudo ufw status`).
- Give the ThinkCentre a fixed IP address in your router, so the address does not change.

Keep it local: this version has no login. Do not forward port 3000 on your router and do not expose it to the internet.

The server needs internet access to reach Gemini. The phone or iPad only needs to reach the ThinkCentre.

## Settings in `.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port for the server. |
| `HOST` | `0.0.0.0` | Listen on all network interfaces. Use `127.0.0.1` to block other devices. |
| `MODEL_NAME` | `gemini-3.5-flash-lite` | Default model. It can be a Gemini model or an OpenAI-compatible model. |
| `MODELS` | `MODEL_NAME` only | Models in the chat page dropdown, comma separated. Mix both providers here. `MODEL_NAME` is always included. |
| `WEB_SEARCH` | `true` | Let Milo use Google Search for chat replies. Set to `false` to turn it off. Gemini models only. |
| `GEMINI_API_KEY` | empty | Key from Google AI Studio. |
| `OPENAI_API_KEY` | empty | Key for OpenRouter, OpenAI, or another OpenAI-compatible service. |
| `OPENAI_BASE_URL` | `https://openrouter.ai/api/v1` | API base URL for the OpenAI-compatible service. For OpenAI itself use `https://api.openai.com/v1`. |
| `MEMORY_FILE` | `./data/memory.json` | Shared memory file. |

`MODEL_PROVIDER` is no longer used. Old `.env` files with that line still work. You can delete the line.

Back up `data/memory.json` if you want to keep your history and facts.

## Providers and model names

Milo picks the provider from the model name:

- A name that starts with `gemini` and has no `/` goes to Gemini. Example: `gemini-2.5-flash`.
- Any other name, or a name with `/`, goes to the OpenAI-compatible provider. Examples: `openai/gpt-4o-mini`, `openrouter/auto`, `llama-3.3-70b`.

`MODEL_NAME` is the default model. It uses whichever provider its name belongs to. An unknown model name in a chat request falls back to `MODEL_NAME`.

The persona, system prompt, and memory work the same way for both providers. The OpenAI-compatible provider does plain chat only. Milo does not send web search to it. For those models, the system prompt says that web search is off.

To try a model from another service, add the model name to `MODELS`, set `OPENAI_API_KEY` and `OPENAI_BASE_URL`, then restart Milo. For example, to use an OpenAI-compatible service with a key from that service:

```dotenv
OPENAI_API_KEY=your-key-from-the-service
OPENAI_BASE_URL=https://api.example.com/v1
MODEL_NAME=provider/model-name
MODELS=gemini-3.5-flash-lite,provider/model-name
```

Use the model name exactly as the service writes it. Then pick it in the chat page dropdown.

The system prompt, memory, and chat agent do not need to change.
