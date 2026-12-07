import { loadConfig } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { resetDemo } from './demo/seed.js';

const config = loadConfig();
const dbKind = await connectDb(config.MONGODB_URI);
if (config.DEMO_MODE) {
  const t0 = Date.now();
  await resetDemo();
  console.log(`Demo wardrobe seeded in ${Date.now() - t0} ms`);
}
const app = createApp(config);

const server = app.listen(config.PORT, () => {
  const mb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const ai = config.AI_API_KEY ? (config.AI_PROVIDER ?? 'gemini') : 'off (fallback tagging)';
  const storage = config.CLOUDINARY_CLOUD_NAME ? 'cloudinary' : 'mongo';
  console.log(`StyleSage API on :${config.PORT} (db: ${dbKind}, ai: ${ai}, images: ${storage}, rss: ${mb} MB)`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
