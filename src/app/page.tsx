import React from 'react';
import HomeClient from '@/components/HomeClient';
import { getCachedCategories } from '@/lib/server-data';
import type { CategoryDTO } from '@/types/inventory';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialCategories: CategoryDTO[] | undefined;
  let initialError = '';

  try {
    const categories = await getCachedCategories();
    initialCategories = categories as unknown as CategoryDTO[];
  } catch (err) {
    initialError = err instanceof Error ? err.message : 'Failed to load categories from database';
  }

  return <HomeClient initialCategories={initialCategories} initialError={initialError} />;
}
