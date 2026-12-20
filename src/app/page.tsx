import React from 'react';
import { getDb } from '@/lib/db';
import type { Category, Product } from '@/lib/types';
import { StorefrontClient } from '@/components/StorefrontClient';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const db = getDb();

  const categories = (
    db
      .prepare(
        `SELECT c.*, COUNT(p.id) as product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
         GROUP BY c.id
         ORDER BY c.sort_order ASC, c.id ASC`
      )
      .all() as Category[]
  ).map((c) => ({ ...c }));

  const products = (
    db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p
         LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.is_active = 1
         ORDER BY p.is_featured DESC, p.id DESC`
      )
      .all() as Product[]
  ).map((p) => ({ ...p }));

  return <StorefrontClient initialProducts={products} categories={categories} />;
}
