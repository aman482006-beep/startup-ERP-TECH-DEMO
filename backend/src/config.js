// Everything the server reads from the environment, with local defaults so it runs out of the box.
export const config = {
  production: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/school',
  secret: process.env.JWT_SECRET ?? 'change-me-to-a-long-random-string',
  // Get a free key at https://aistudio.google.com. Without one the built-in writer answers instead.
  geminiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModels: (process.env.GEMINI_MODELS ?? 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean),
};
