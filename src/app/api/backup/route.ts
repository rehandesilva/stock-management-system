import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { connectBackupDB } from '@/lib/backup-db';
import Category from '@/models/Category';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import PurchaseOrder from '@/models/PurchaseOrder';
import ReturnRecord from '@/models/ReturnRecord';
import AppSettings from '@/models/AppSettings';
import { handleApiError } from '@/lib/api-utils';

const COLLECTIONS = [
  { name: 'categories', model: Category },
  { name: 'subcategories', model: Subcategory },
  { name: 'variants', model: Variant },
  { name: 'stocktransactions', model: StockTransaction },
  { name: 'purchaseorders', model: PurchaseOrder },
  { name: 'returnrecords', model: ReturnRecord },
  { name: 'appsettings', model: AppSettings },
] as const;

export async function GET() {
  try {
    if (!process.env.BACKUP_MONGODB_URI) {
      return NextResponse.json({
        configured: false,
        connected: false,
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
      lastBackup: null,
      error: error instanceof Error ? error.message : 'Backup connection failed',
    });
  }
}

export async function POST() {
  try {
    await connectDB();
    const backupConn = await connectBackupDB();
    const backupDb = backupConn.db;
    if (!backupDb) {
      throw new Error('Backup database handle unavailable.');
    }

    if (mongoose.connection.name === backupConn.name && process.env.MONGODB_URI === process.env.BACKUP_MONGODB_URI) {
      return NextResponse.json(
        { error: 'BACKUP_MONGODB_URI must point to a different database than MONGODB_URI.' },
        { status: 400 }
      );
    }

    const snapshots = await Promise.all(
      COLLECTIONS.map(async ({ name, model }) => {
        const docs = await model.find().lean();
        return { name, docs };
      })
    );

    const counts: Record<string, number> = {};
    let totalDocuments = 0;

    for (const { name, docs } of snapshots) {
      const col = backupDb.collection(name);
      await col.deleteMany({});
      if (docs.length > 0) {
        await col.insertMany(docs as Record<string, unknown>[]);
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

    return NextResponse.json({
      message: `Backup completed (${totalDocuments} documents synced).`,
      lastBackup: logEntry,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
