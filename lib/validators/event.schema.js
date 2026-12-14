import { z } from 'zod';

export const eventMediaItemSchema = z.object({
  id: z.string().optional(),
  media_url: z
    .string()
    .trim()
    .min(1, 'Media URL or path cannot be empty.'),
  caption: z
    .string()
    .trim()
    .max(240, 'Caption must be under 240 characters.')
    .optional()
    .default(''),
  is_thumbnail: z.boolean().default(false),
  sourceType: z.enum(['repo', 'drive', 'upload', 'external']).optional(),
});

const resourceUrlSchema = z
  .string()
  .trim()
  .min(1, 'Resource link cannot be empty.')
  .refine(
    (val) => val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/'),
    'Resource must start with https://, http://, or /'
  );

export const eventSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Event title must be at least 3 characters.')
    .max(180, 'Event title must be under 180 characters.'),
  venue: z
    .string()
    .trim()
    .max(160, 'Venue must be under 160 characters.')
    .optional()
    .default(''),
  details: z
    .string()
    .trim()
    .min(10, 'Event details must be at least 10 characters.')
    .max(10000, 'Event details are too long.'),
  event_date: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (val ? val : null)),
  wing_ids: z
    .array(z.string().min(1))
    .min(1, 'Select at least one wing for this event.'),
  tags: z.array(z.string().trim().min(1)).default([]),
  resources: z.array(resourceUrlSchema).default([]),
  collaborators: z.array(z.string().min(1)).default([]),
  media: z.array(eventMediaItemSchema).default([]),
});
