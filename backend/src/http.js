import { z } from 'zod';

// One error type for every answer the API gives: status plus a sentence a person can read.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Any MongoDB id the client can send us.
export const id = z.string().regex(/^[0-9a-f]{24}$/i, 'That is not a valid id');

// Validate a request body, or explain what was wrong in one short sentence.
export const check = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? 'Something in the body was wrong');
  return result.data;
};

// Load a document or 404. Takes the query, so callers can inline it.
export const found = async (query, what) => {
  const doc = await query;
  if (!doc) throw new HttpError(404, `That ${what} no longer exists`);
  return doc;
};

// Wrap an async route so thrown errors reach the error handler (Express 5 does this itself,
// but it keeps the routes free of try/catch either way).
export const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
