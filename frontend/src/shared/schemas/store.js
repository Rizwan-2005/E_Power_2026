import { z } from 'zod';

export const storeFormSchema = z.object({
  name: z.string().trim().min(2, 'Store name is required.'),
  category: z.string().optional(),
  description: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email('Invalid store email.').or(z.literal('')).optional(),
  address_line: z.string().trim().min(3, 'Street address is required.'),
  city: z.string().trim().min(2, 'City is required.'),
  state: z.string().trim().min(2, 'State is required.'),
  postal_code: z.string().trim().min(4, 'Postal code is required.'),
  latitude: z.coerce.number().min(-90, 'Must be >= -90').max(90, 'Must be <= 90'),
  longitude: z.coerce.number().min(-180, 'Must be >= -180').max(180, 'Must be <= 180'),
  delivery_radius_km: z.coerce.number().min(0.5, 'Min 0.5 km').max(50, 'Max 50 km'),
  min_order_amount: z.coerce.number().min(0, 'Must be >= 0'),
});

export const vendorProfileSchema = z.object({
  business_name: z.string().trim().min(2, 'Business name is required.'),
  business_license_no: z.string().trim().optional(),
  tax_id: z.string().trim().optional(),
});

export const categoryFormSchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.'),
  category_type: z.enum(['STORE', 'PRODUCT', 'BOTH']),
  sort_order: z.coerce.number().min(0).default(0),
});
