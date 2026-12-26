import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.');

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const baseRegisterSchema = {
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().optional(),
  password: passwordSchema,
  confirm_password: z.string().min(1, 'Please confirm your password.'),
};

export const customerRegisterSchema = z
  .object(baseRegisterSchema)
  .refine((val) => val.password === val.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

export const vendorRegisterSchema = z
  .object({
    ...baseRegisterSchema,
    business_name: z.string().trim().min(2, 'Business name is required.'),
    business_license_no: z.string().trim().optional(),
    tax_id: z.string().trim().optional(),
  })
  .refine((val) => val.password === val.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

export const deliveryRegisterSchema = z
  .object({
    ...baseRegisterSchema,
    vehicle_type: z.enum(['BIKE', 'SCOOTER', 'BICYCLE', 'VAN']),
    vehicle_number: z.string().trim().optional(),
    license_number: z.string().trim().optional(),
  })
  .refine((val) => val.password === val.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export const resetPasswordSchema = z
  .object({
    new_password: passwordSchema,
    confirm_password: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((val) => val.new_password === val.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

export function mapServerErrorsToForm(errors, setError) {
  if (!errors || typeof errors !== 'object') return;
  Object.entries(errors).forEach(([field, messages]) => {
    const first = Array.isArray(messages) ? messages[0] : String(messages);
    if (field !== 'non_field_errors' && field !== 'detail') {
      setError(field, { type: 'server', message: first });
    }
  });
}
