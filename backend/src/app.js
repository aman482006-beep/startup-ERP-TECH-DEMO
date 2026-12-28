import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { config } from './config.js';
import { HttpError } from './http.js';
import routes from './routes/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../../frontend/school-app/dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', routes);

  // One server in production: the built React app, then any other path falls back
  // to index.html so the router can have its own URLs.
  if (config.production && existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((req, res, next) => next(new HttpError(404, 'There is no such page')));

  // eslint-disable-next-line no-unused-vars -- Express finds this by arity
  app.use((error, req, res, next) => {
    const known = error instanceof HttpError;
    const invalid = error?.name === 'CastError' || error?.name === 'ValidationError' || error?.code === 11000;
    const status = known ? error.status : invalid ? 400 : 500;
    if (status === 500) console.error(error);
    res.status(status).json({
      error: known ? error.message : invalid ? 'That request could not be understood' : 'Something went wrong on our side',
    });
  });

  return app;
}
