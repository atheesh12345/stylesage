import { loadConfig } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';

const config = loadConfig();
const dbKind = await connectDb(config.MONGODB_URI);
const app = createApp(config);

const server = app.listen(config.PORT, () => {
  const mb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  console.log(`StyleSage API on :${config.PORT} (db: ${dbKind}, rss: ${mb} MB)`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
