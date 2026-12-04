import mongoose, { Connection } from 'mongoose';

interface BackupCache {
  conn: Connection | null;
  promise: Promise<Connection> | null;
}

const globalWithBackup = globalThis as typeof globalThis & {
  __backupMongooseCache?: BackupCache;
};

const cached: BackupCache = globalWithBackup.__backupMongooseCache || {
  conn: null,
  promise: null,
};
globalWithBackup.__backupMongooseCache = cached;

export async function connectBackupDB(): Promise<Connection> {
  const uri = process.env.BACKUP_MONGODB_URI;
  if (!uri) {
    throw new Error(
      'BACKUP_MONGODB_URI is not configured. Please set BACKUP_MONGODB_URI in .env.local.'
    );
  }

  if (cached.conn && cached.conn.readyState === 1) {
    return cached.conn;
  }

  if (cached.conn && cached.conn.readyState === 0) {
    cached.conn = null;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .createConnection(uri, {
        bufferCommands: false,
        maxPoolSize: 5,
        minPoolSize: 1,
        maxIdleTimeMS: 10000,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 20000,
        connectTimeoutMS: 5000,
      })
      .asPromise();
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    cached.conn = null;
    throw err;
  }

  return cached.conn;
}
