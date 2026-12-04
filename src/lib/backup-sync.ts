import mongoose from 'mongoose';
import { after } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { connectBackupDB } from '@/lib/backup-db';

const COLLECTION_NAMES = [
  'categories',
  'subcategories',
  'variants',
  'stocktransactions',
  'purchaseorders',
  'returnrecords',
  'appsettings',
] as const;

let syncInProgress = false;
let pendingResync = false;

export async function syncBackupNow() {
  if (!process.env.BACKUP_MONGODB_URI) {
    throw new Error('BACKUP_MONGODB_URI is not configured in .env.local.');
  }

  await connectDB();
  const primaryDb = mongoose.connection.db;
  if (!primaryDb) {
    throw new Error('Primary database handle unavailable.');
  }

  const backupConn = await connectBackupDB();
  const backupDb = backupConn.db;
  if (!backupDb) {
    throw new Error('Backup database handle unavailable.');
  }

  if (
    mongoose.connection.name === backupConn.name &&
    process.env.MONGODB_URI === process.env.BACKUP_MONGODB_URI
  ) {
    throw new Error('BACKUP_MONGODB_URI must point to a different database than MONGODB_URI.');
  }

  const snapshots = await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const docs = await primaryDb.collection(name).find({}).toArray();
      return { name, docs };
    })
  );

  const counts: Record<string, number> = {};
  let totalDocuments = 0;

  for (const { name, docs } of snapshots) {
    const col = backupDb.collection(name);
    await col.deleteMany({});
    if (docs.length > 0) {
      await col.insertMany(docs);
    }
    counts[name] = docs.length;
    totalDocuments += docs.length;
  }

  const logEntry = {
    createdAt: new Date().toISOString(),
    sourceDatabase: mongoose.connection.name,
    backupDatabase: backupConn.name,
    totalDocuments,
    counts,
  };

  await backupDb.collection('backup_logs').insertOne(logEntry);
  return logEntry;
}

async function runSerializedBackup() {
  if (syncInProgress) {
    pendingResync = true;
    return;
  }

  syncInProgress = true;
  try {
    await syncBackupNow();
  } catch (error) {
    console.error('Auto-backup failed:', error);
  } finally {
    syncInProgress = false;
    if (pendingResync) {
      pendingResync = false;
      await runSerializedBackup();
    }
  }
}

export function scheduleAutoBackup() {
  if (!process.env.BACKUP_MONGODB_URI) return;
  try {
    after(async () => {
      await runSerializedBackup();
    });
  } catch {
    void runSerializedBackup();
  }
}
