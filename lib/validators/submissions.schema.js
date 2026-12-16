import { z } from 'zod';

export const COLLABORATION_STATUSES = ['pending', 'reviewed', 'responded', 'archived'];
export const BLOOD_REQUEST_STATUSES = ['open', 'fulfilled', 'cancelled'];

export const updateCollaborationStatusSchema = z.object({
  id: z.string().uuid('Invalid collaboration request ID.'),
  status: z.enum(COLLABORATION_STATUSES, {
    errorMap: () => ({ message: 'Invalid collaboration status.' }),
  }),
});

export const updateBloodRequestStatusSchema = z.object({
  id: z.string().uuid('Invalid blood request ID.'),
  status: z.enum(BLOOD_REQUEST_STATUSES, {
    errorMap: () => ({ message: 'Invalid blood request status.' }),
  }),
});

export const updateThanksApprovalSchema = z.object({
  id: z.string().uuid('Invalid thanks entry ID.'),
  is_approved: z.boolean(),
});

export const deleteSubmissionSchema = z.object({
  id: z.string().uuid('Invalid record ID.'),
});
