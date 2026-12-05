import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Category from '@/models/Category';
import { handleApiError } from '@/lib/api-utils';
import { getCachedCategories, invalidateCategoryCache } from '@/lib/server-data';

export async function GET() {
  try {
    const categories = await getCachedCategories();
    console.log('[API][variants] GET /api/categories -> getCachedCategories', {
      categoryCount: categories.length,
    });
    return NextResponse.json(categories);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();
    const category = await Category.create({
      name: body.name,
      description: body.description || '',
      color: body.color || '#6366f1',
      imageUrl: body.imageUrl || '',
    });
    invalidateCategoryCache();
    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
