import { NextResponse } from 'next/server';

export function handleApiError(error) {
  console.error('API Error:', error);

  if (error.name === 'ValidationError') {
    const messages = Object.values(error.errors).map((e) => e.message);
    return NextResponse.json({ error: messages.join(', ') }, { status: 400 });
  }

  if (error.code === 11000) {
    const keys = Object.keys(error.keyPattern || {});
    if (keys.includes('sizeName') || keys.includes('partNumber')) {
      return NextResponse.json(
        {
          error:
            'A model with this same name, part number, brand, and subcategory already exists.',
        },
        { status: 409 }
      );
    }
    if (keys.includes('categoryId') && keys.includes('name')) {
      return NextResponse.json(
        { error: 'A subcategory with this name already exists in this category.' },
        { status: 409 }
      );
    }
    const field = keys[0] || 'field';
    return NextResponse.json(
      { error: `A record with this ${field} already exists.` },
      { status: 409 }
    );
  }

  if (error.name === 'CastError') {
    return NextResponse.json({ error: 'Invalid record identifier.' }, { status: 400 });
  }

  return NextResponse.json(
    { error: error.message || 'Internal server error' },
    { status: 500 }
  );
}
