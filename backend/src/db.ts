import mongoose from 'mongoose';

let memoryServer: { stop: () => Promise<boolean> } | undefined;

/**
 * Connects to MongoDB. Without a URI (local dev / tests) an in-memory MongoDB is started instead,
 * so nothing is ever written to local disk, the same constraint Render's free tier imposes.
 */
export async function connectDb(uri?: string): Promise<string> {
  let target = uri;
  if (!target) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    memoryServer = server;
    target = server.getUri('stylesage');
  }
  await mongoose.connect(target, { maxPoolSize: 5 }); // small pool: 512 MB RAM budget
  return uri ? 'atlas' : 'in-memory';
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  await memoryServer?.stop();
  memoryServer = undefined;
}
