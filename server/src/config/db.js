import mongoose from 'mongoose';

let memoryServer = null;

export async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gsha_directory';
  const mode = process.env.USE_IN_MEMORY_DB || 'auto';

  if (mode === 'true') {
    return startMemoryDB();
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    console.log(`[DB] Connected to MongoDB: ${uri}`);
    return { inMemory: false };
  } catch (err) {
    if (mode === 'auto') {
      console.warn(`[DB] Local MongoDB not reachable (${err.message}). Starting in-memory MongoDB for dev...`);
      return startMemoryDB();
    }
    throw err;
  }
}

async function startMemoryDB() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log(`[DB] Connected to in-memory MongoDB: ${memUri}`);
  return { inMemory: true };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
  }
}
