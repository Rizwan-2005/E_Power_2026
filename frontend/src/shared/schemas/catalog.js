import { z } from 'zod';

export const productFormSchema = z.object({
  store: z.string().min(1, 'Select a store.'),
  category: z.string().optional(),
  name: z.string().trim().min(2, 'Product name is required.'),
  sku: z.string().trim().min(1, 'SKU is required.'),
  unit: z.string().trim().min(1, 'Unit is required (e.g., 500g, 1L).'),
  description: z.string().trim().optional(),
  price: z.coerce.number().min(0, 'Price cannot be negative.'),
  compare_at_price: z.union([z.literal(''), z.coerce.number().min(0)]).optional(),
  tax_rate: z.coerce.number().min(0, 'Tax rate cannot be negative.').max(100),
  initial_stock: z.coerce.number().int().min(0, 'Stock cannot be negative.').default(0),
  low_stock_threshold: z.coerce.number().int().min(0).default(5),
  is_active: z.boolean().default(true),
  is_available: z.boolean().default(true),
});

export const inventoryAdjustSchema = z.object({
  delta: z.coerce.number().int('Enter a whole number.'),
  reason: z.enum(['RESTOCK', 'ADJUSTMENT', 'RETURN']),
  note: z.string().trim().max(255).optional(),
  is_available: z.boolean(),
});
