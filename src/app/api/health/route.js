import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';

export async function GET() {
  try {
    await connectDB();
    return NextResponse.json({
      status: 'connected',
      readyState: mongoose.connection.readyState,
      database: mongoose.connection.name,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: 'disconnected',
        error: error.message,
      },
      { status: 503 }
    );
  }
}
