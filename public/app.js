const API = {
  health: '/api/health',
  chat: '/api/chat',
  messages: (conversationId) => `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
};

const STORAGE_KEY = 'milo.conversationId';
const MODEL_STORAGE_KEY = 'milo.model';
const CONVERSATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_INPUT_HEIGHT = 148;

const els = {
  messages: document.querySelector('#messages'),
  composer: document.querySelector('#composer'),
  input: document.querySelector('#input'),
  send: document.querySelector('#send'),
  newChat: document.querySelector('#newChat'),
  status: document.querySelector('#status'),
  statusText: document.querySelector('#statusText'),
  model: document.querySelector('#model'),
};

let conversationId = readStoredId();
let selectedModel = readStoredModel();
let availableModels = [];
let defaultModelName = null;
let readyByModel = {};
let healthLoaded = false;
let sending = false;
let typingEl = null;

class ApiError extends Error {}

function readStoredId() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value && CONVERSATION_ID_PATTERN.test(value) ? value : null;
  } catch {
    return null;
  }
}

function storeId(id) {
  try {
    if (id) {
      localStorage.setItem(STORAGE_KEY, id);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // The chat still works when storage is blocked.
  }
}

function readStoredModel() {
  try {
    return localStorage.getItem(MODEL_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function storeModel(name) {
  try {
    if (name) {
      localStorage.setItem(MODEL_STORAGE_KEY, name);
    } else {
      localStorage.removeItem(MODEL_STORAGE_KEY);
    }
  } catch {
    // The picker still works for this page view when storage is blocked.
  }
}

function updateReadyStatus() {
  if (!healthLoaded) return;
  const modelName = selectedModel ?? defaultModelName;
  const ready = modelName in readyByModel ? readyByModel[modelName] : true;
  if (ready) {
    setStatus('ready', 'Ready');
  } else {
    setStatus('warning', 'API key needed');
  }
}

function setupModelPicker(models, defaultName) {
  availableModels = Array.isArray(models) && models.length > 0 ? models : [];
  if (availableModels.length === 0) {
    return;
  }

  const fallback = availableModels.includes(defaultName) ? defaultName : availableModels[0];
  els.model.replaceChildren(
    ...availableModels.map((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name === fallback ? `${name} (default)` : name;
      return option;
    }),
  );

  if (!selectedModel || !availableModels.includes(selectedModel)) {
    selectedModel = fallback;
  }
  els.model.value = selectedModel;
  els.model.disabled = false;
}

function setStatus(state, text) {
  els.status.dataset.state = state;
  els.statusText.textContent = text;
}

async function refreshHealth() {
  try {
    const response = await fetch(API.health, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    defaultModelName = typeof data?.model?.name === 'string' ? data.model.name : null;
    readyByModel = data?.model?.ready && typeof data.model.ready === 'object' ? data.model.ready : {};
    healthLoaded = true;
    setupModelPicker(data?.model?.models, data?.model?.name);
    updateReadyStatus();
  } catch {
    setStatus('offline', "Can't reach server");
  }
}

/* Rendering */

function renderEmpty() {
  const section = document.createElement('section');
  section.className = 'empty-state';

  const mark = document.createElement('div');
  mark.className = 'empty-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = 'm';

  const title = document.createElement('h2');
  title.textContent = 'Hey Frederik.';

  const text = document.createElement('p');
  text.textContent = "How can I help? I'll keep this thread on your server, so we can pick it up again later.";

  section.append(mark, title, text);
  els.messages.replaceChildren(section);
}

function clearEmptyState() {
  els.messages.querySelector('.empty-state')?.remove();
}

function appendMessage(role, text) {
  const row = document.createElement('div');
  row.className = `message ${role}`;

  if (role === 'assistant') {
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = 'm';
    row.append(avatar);
  }

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  row.append(bubble);

  els.messages.append(row);
  return row;
}

function appendNotice(text) {
  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.setAttribute('role', 'alert');
  notice.textContent = text;
  els.messages.append(notice);
  return notice;
}

function showTyping() {
  clearEmptyState();

  typingEl = document.createElement('div');
  typingEl.className = 'message assistant';
  typingEl.setAttribute('aria-label', 'Milo is typing');

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = 'm';

  const bubble = document.createElement('div');
  bubble.className = 'bubble typing-bubble';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));

  typingEl.append(avatar, bubble);
  els.messages.append(typingEl);
  scrollToBottom();
}

function hideTyping() {
  typingEl?.remove();
  typingEl = null;
}

function scrollToBottom(behavior = 'smooth') {
  els.messages.scrollTo({ top: els.messages.scrollHeight, behavior });
}

/* Composer */

function resizeInput() {
  els.input.style.height = 'auto';
  const nextHeight = Math.min(els.input.scrollHeight, MAX_INPUT_HEIGHT);
  els.input.style.height = `${nextHeight}px`;
  els.input.style.overflowY = els.input.scrollHeight > MAX_INPUT_HEIGHT ? 'auto' : 'hidden';
}

function updateSend() {
  els.send.disabled = sending || els.input.value.trim().length === 0;
}

function focusInput() {
  els.input.focus({ preventScroll: true });
}

/* Actions */

async function restoreConversation() {
  if (!conversationId) {
    renderEmpty();
    return;
  }

  try {
    const response = await fetch(API.messages(conversationId), { cache: 'no-store' });
    if (response.status === 400) {
      conversationId = null;
      storeId(null);
      renderEmpty();
      return;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const stored = Array.isArray(data.messages) ? data.messages : [];
    const valid = stored.filter(
      (item) => (item?.role === 'user' || item?.role === 'assistant') && typeof item.content === 'string',
    );

    if (valid.length === 0) {
      renderEmpty();
      return;
    }

    els.messages.replaceChildren();
    for (const item of valid) {
      appendMessage(item.role, item.content);
    }
    scrollToBottom('auto');
  } catch {
    renderEmpty();
  }
}

async function sendMessage(rawText) {
  const text = rawText.trim();
  if (!text || sending) {
    return;
  }

  sending = true;
  els.newChat.disabled = true;
  clearEmptyState();
  appendMessage('user', text);

  els.input.value = '';
  resizeInput();
  updateSend();
  showTyping();

  try {
    const response = await fetch(API.chat, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        conversationId: conversationId ?? undefined,
        model: selectedModel ?? undefined,
      }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new ApiError(data?.error?.message || `Milo could not answer (HTTP ${response.status}).`);
    }
    if (typeof data?.reply !== 'string' || data.reply.length === 0) {
      throw new ApiError('Milo sent an empty reply. Please try again.');
    }

    hideTyping();
    if (typeof data.conversationId === 'string') {
      conversationId = data.conversationId;
      storeId(conversationId);
    }
    appendMessage('assistant', data.reply);
    setStatus('ready', 'Ready');
  } catch (error) {
    hideTyping();
    if (error instanceof ApiError) {
      appendNotice(error.message);
    } else {
      appendNotice("Can't reach Milo. Check that the server is running and that your phone is on the home network.");
    }
    refreshHealth();
  } finally {
    sending = false;
    els.newChat.disabled = false;
    updateSend();
    scrollToBottom();
    if (window.matchMedia('(pointer: fine)').matches) {
      focusInput();
    }
  }
}

function startNewChat() {
  if (sending) {
    return;
  }
  conversationId = null;
  storeId(null);
  els.input.value = '';
  resizeInput();
  updateSend();
  renderEmpty();
  focusInput();
}

/* Events */

els.composer.addEventListener('submit', (event) => {
  event.preventDefault();
  sendMessage(els.input.value);
});

els.input.addEventListener('input', () => {
  resizeInput();
  updateSend();
});

els.input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (els.input.value.trim() && !sending) {
      els.composer.requestSubmit();
    }
  }
});

els.newChat.addEventListener('click', startNewChat);

els.model.addEventListener('change', () => {
  selectedModel = els.model.value;
  storeModel(selectedModel);
  updateReadyStatus();
});

window.addEventListener('online', refreshHealth);

/* Start */

resizeInput();
updateSend();
refreshHealth();
restoreConversation();
