import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

function emptyData() {
  return { version: 1, facts: {}, conversations: {} };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * One JSON file shared by the chat agent and every future sub agent.
 *
 * Shape:
 *   facts:         { [key]: value }                    shared, structured notes
 *   conversations: { [conversationId]: Message[] }     chat history
 *
 * Writes run one at a time through a queue, and each write goes to a temp
 * file first, then is renamed over the real file.
 */
export class MemoryStore {
  #filePath;
  #data = emptyData();
  #queue = Promise.resolve();

  constructor(filePath) {
    this.#filePath = filePath;
  }

  async init() {
    await mkdir(path.dirname(this.#filePath), { recursive: true });

    try {
      const raw = await readFile(this.#filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) {
        throw new Error('the file does not contain a JSON object');
      }
      this.#data = {
        version: 1,
        facts: isPlainObject(parsed.facts) ? parsed.facts : {},
        conversations: isPlainObject(parsed.conversations) ? parsed.conversations : {},
      };
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw new Error(`Milo cannot read the memory file ${this.#filePath}: ${error.message}`);
      }
      await this.#save();
    }
  }

  get filePath() {
    return this.#filePath;
  }

  async getFacts() {
    await this.#queue;
    return structuredClone(this.#data.facts);
  }

  async getFact(key) {
    await this.#queue;
    return structuredClone(this.#data.facts[key]);
  }

  async remember(key, value) {
    return this.#enqueue(async () => {
      this.#data.facts[key] = value;
      await this.#save();
    });
  }

  async forget(key) {
    return this.#enqueue(async () => {
      delete this.#data.facts[key];
      await this.#save();
    });
  }

  async getMessages(conversationId) {
    await this.#queue;
    return structuredClone(this.#data.conversations[conversationId] ?? []);
  }

  async appendMessages(conversationId, messages) {
    return this.#enqueue(async () => {
      const list = this.#data.conversations[conversationId] ?? [];
      list.push(...messages.map((message) => ({ ...message })));
      this.#data.conversations[conversationId] = list;
      await this.#save();
    });
  }

  async clearConversation(conversationId) {
    return this.#enqueue(async () => {
      delete this.#data.conversations[conversationId];
      await this.#save();
    });
  }

  #enqueue(task) {
    const run = this.#queue.then(task);
    // Keep the queue usable after a failed write.
    this.#queue = run.catch(() => {});
    return run;
  }

  async #save() {
    const tempFile = `${this.#filePath}.tmp`;
    await writeFile(tempFile, `${JSON.stringify(this.#data, null, 2)}\n`, 'utf8');
    await rename(tempFile, this.#filePath);
  }
}
