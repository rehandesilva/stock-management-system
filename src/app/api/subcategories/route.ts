import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Subcategory from '@/models/Subcategory';
import Category from '@/models/Category';
import { handleApiError } from '@/lib/api-utils';
import { invalidateCategoryCache } from '@/lib/server-data';

export async function GET(request: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId')?.trim();

    const query: Record<string, unknown> = {};
    if (categoryId) {
      query.categoryId = categoryId;
    }

    const subcategories = await Subcategory.find(query).sort({ name: 1 }).lean();
    return NextResponse.json(subcategories);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();

    const categoryExists = await Category.exists({ _id: body.categoryId });
    if (!categoryExists) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }

    const subcategory = await Subcategory.create({
      categoryId: body.categoryId,
      name: body.name,
    });
    invalidateCategoryCache();

    return NextResponse.json(subcategory, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
