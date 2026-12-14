import { z } from 'zod';

export const megaEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Mega Event title must be at least 3 characters.')
      .max(180, 'Mega Event title must be under 180 characters.'),
    description: z
      .string()
      .trim()
      .max(5000, 'Description must be under 5000 characters.')
      .optional()
      .default(''),
    start_date: z
      .string()
      .trim()
      .min(1, 'Start date is required.'),
    end_date: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val ? val : null)),
    events: z
      .array(z.string().min(1))
      .min(1, 'Select at least one event to include in this Mega Event.'),
  })
  .refine(
    (data) => {
      if (!data.start_date || !data.end_date) return true;
      return new Date(data.end_date) >= new Date(data.start_date);
    },
    {
      message: 'End date must be on or after the start date.',
      path: ['end_date'],
    }
  );
