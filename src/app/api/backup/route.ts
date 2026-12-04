import { NextResponse } from 'next/server';
import { connectBackupDB } from '@/lib/backup-db';
import { syncBackupNow } from '@/lib/backup-sync';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    if (!process.env.BACKUP_MONGODB_URI) {
      return NextResponse.json({
        configured: false,
        connected: false,
        autoSync: false,
        lastBackup: null,
        error: 'BACKUP_MONGODB_URI is not configured in .env.local.',
      });
    }

    const backupConn = await connectBackupDB();
    const db = backupConn.db;
    if (!db) {
      throw new Error('Backup database handle unavailable.');
    }

    const lastBackup = await db
      .collection('backup_logs')
      .findOne({}, { sort: { createdAt: -1 } });

    return NextResponse.json({
      configured: true,
      connected: backupConn.readyState === 1,
      autoSync: true,
      database: backupConn.name,
      lastBackup: lastBackup
        ? {
            createdAt: lastBackup.createdAt,
            totalDocuments: lastBackup.totalDocuments,
            counts: lastBackup.counts,
          }
        : null,
    });
  } catch (error) {
    return NextResponse.json({
      configured: Boolean(process.env.BACKUP_MONGODB_URI),
      connected: false,
      autoSync: Boolean(process.env.BACKUP_MONGODB_URI),
      lastBackup: null,
      error: error instanceof Error ? error.message : 'Backup connection failed',
    });
  }
}

export async function POST() {
  try {
    const logEntry = await syncBackupNow();
    return NextResponse.json({
      message: `Backup completed (${logEntry.totalDocuments} documents synced).`,
      lastBackup: logEntry,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
