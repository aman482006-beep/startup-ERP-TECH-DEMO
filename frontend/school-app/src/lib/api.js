import { demoRequest, demoStreamComment } from './demo.js';

const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1';

// The browser only talks to this origin: /api is passed on to Express, so the
// login cookie stays first-party.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
  if (STATIC_DEMO) return demoRequest(method, path, body);
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    let message = response.statusText || 'Something went wrong';
    try {
      const problem = await response.json();
      if (problem?.error) message = problem.error;
    } catch {
      // the answer had no body; keep the status line
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};

// The report comment, one word at a time, as Server-Sent Events.
export async function streamComment(studentId, tone, { onPiece, signal } = {}) {
  if (STATIC_DEMO) return demoStreamComment(studentId, tone, { onPiece });
  const response = await fetch(`/api/reports/${studentId}/write`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify({ tone }),
    signal,
  });
  if (!response.ok || !response.body) {
    let message = 'The comment could not be written';
    try {
      message = (await response.json()).error ?? message;
    } catch {
      // no body
    }
    throw new ApiError(response.status, message);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let problem = null;

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let cut;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      let event = 'message';
      let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue;
      const payload = JSON.parse(data);
      if (event === 'piece') onPiece?.(payload);
      else if (event === 'problem') problem = payload.message;
    }
  }

  if (problem) throw new Error(problem);
}
