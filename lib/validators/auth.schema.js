import { z } from 'zod';
import { ALLOWED_DOMAIN } from '../auth/constants.js';
import { isIitpEmail } from '../auth/permissions.js';

export const iitpEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address.')
  .refine((val) => isIitpEmail(val), {
    message: `Only @${ALLOWED_DOMAIN} institutional email addresses are permitted.`,
  });

export const adminLoginSchema = z.object({
  email: iitpEmailSchema,
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters long.'),
});

export const adminRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must be under 100 characters.'),
    email: iitpEmailSchema,
    rollNumber: z
      .string()
      .trim()
      .max(30, 'Roll number is too long.')
      .optional()
      .or(z.literal('')),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: iitpEmailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters long.')
      .max(128, 'Password is too long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be under 100 characters.'),
  rollNumber: z
    .string()
    .trim()
    .max(30, 'Roll number is too long.')
    .optional()
    .or(z.literal('')),
  phoneNumber: z
    .string()
    .trim()
    .max(20, 'Phone number must be under 20 characters.')
    .regex(/^(\+?[0-9\s\-]*)?$/, 'Invalid phone number format.')
    .optional()
    .or(z.literal('')),
});
