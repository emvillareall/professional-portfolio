import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function requireObject(value, allowed) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    throw new ApiError(400, 'Invalid request fields');
  }
}

export function summarize(scores) {
  if (!Array.isArray(scores) || scores.length < 1 || scores.length > 1000)
    throw new ApiError(422, 'Provide 1 to 1000 scores');
  const groups = new Map();
  for (const score of scores) {
    requireObject(score, ['category', 'value']);
    const category = typeof score.category === 'string' ? score.category.trim() : '';
    if (!category || category.length > 80 || !Number.isFinite(score.value) ||
        score.value < 0 || score.value > 100)
      throw new ApiError(422, 'Invalid category or score');
    const bucket = groups.get(category) ?? { count: 0, total: 0 };
    bucket.count++;
    bucket.total += score.value;
    groups.set(category, bucket);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([category, bucket]) => ({
    category, count: bucket.count,
    average: Math.round(bucket.total / bucket.count * 100) / 100
  }));
}

const transitions = Object.freeze({
  draft: ['review'], review: ['draft', 'approved'],
  approved: ['archived'], archived: []
});

export class RecordStore {
  #records = new Map();
  #nextId = 0;
  create(title) {
    const clean = typeof title === 'string' ? title.trim() : '';
    if (!clean || clean.length > 100) throw new ApiError(422, 'Title must have 1 to 100 characters');
    const id = 'DEMO-' + String(++this.#nextId).padStart(4, '0');
    const record = { id, title: clean, state: 'draft', version: 1 };
    this.#records.set(id, record);
    return { ...record };
  }
  get(id) {
    const record = this.#records.get(id);
    if (!record) throw new ApiError(404, 'Record not found');
    return { ...record };
  }
  transition(id, target, version) {
    const record = this.get(id);
    if (!Number.isInteger(version) || version !== record.version)
      throw new ApiError(409, 'Record version conflict');
    if (!transitions[record.state].includes(target))
      throw new ApiError(422, 'Invalid state transition');
    const updated = { ...record, state: target, version: version + 1 };
    this.#records.set(id, updated);
    return { ...updated };
  }
}
async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? ''))
    throw new ApiError(415, 'Expected application/json');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 65_536) throw new ApiError(413, 'Request body too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, 'Invalid JSON'); }
}
function send(res, status, value, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers
  });
  res.end(JSON.stringify(value));
}

export function makeServer(store = new RecordStore()) {
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && path === '/health')
        return send(res, 200, { status: 'ok', mode: 'demo' });
      if (req.method === 'POST' && path === '/reports') {
        const input = await readJson(req); requireObject(input, ['scores']);
        return send(res, 200, summarize(input.scores));
      }
      if (req.method === 'POST' && path === '/records') {
        const input = await readJson(req); requireObject(input, ['title']);
        const record = store.create(input.title);
        return send(res, 201, record, { Location: '/records/' + record.id });
      }
      const match = /^\/records\/(DEMO-\d+)(\/transition)?$/.exec(path);
      if (match && req.method === 'GET' && !match[2])
        return send(res, 200, store.get(match[1]));
      if (match && req.method === 'POST' && match[2]) {
        const input = await readJson(req); requireObject(input, ['state', 'version']);
        return send(res, 200, store.transition(match[1], input.state, input.version));
      }
      return send(res, 404, { error: 'Endpoint not found' });
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 500;
      if (!res.headersSent) send(res, status, { error: status === 500 ? 'Internal error' : err.message });
    }
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 5_000;
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  makeServer().listen(8080, '127.0.0.1', () => console.log('Demo API: http://127.0.0.1:8080'));
}
