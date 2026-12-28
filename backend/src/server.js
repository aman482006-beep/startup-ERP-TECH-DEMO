import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';
import { aiLabel } from './writer.js';

await mongoose.connect(config.mongoUri);

createApp().listen(config.port, () => {
  console.log(`API on http://localhost:${config.port}`);
  console.log(`AI: ${aiLabel()}`);
});
