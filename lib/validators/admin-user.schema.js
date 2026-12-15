import { z } from 'zod';
import {
  ADMIN_STATUSES,
  ALL_PERMISSION_KEYS,
  ASSIGNABLE_ROLES,
} from '../auth/constants.js';

export const userApprovalSchema = z.object({
  user_id: z.string().min(1, 'User ID is required.'),
  admin_status: z.enum([
    ADMIN_STATUSES.PENDING,
    ADMIN_STATUSES.APPROVED,
    ADMIN_STATUSES.REJECTED,
  ]),
});

export const userAccessSchema = z
  .object({
    user_id: z.string().min(1, 'User ID is required.'),
    role: z.enum(ASSIGNABLE_ROLES),
    admin_status: z.enum([
      ADMIN_STATUSES.PENDING,
      ADMIN_STATUSES.APPROVED,
      ADMIN_STATUSES.REJECTED,
    ]),
    permissions: z.array(z.enum(ALL_PERMISSION_KEYS)).default([]),
    all_wings: z.boolean().default(false),
    allowed_wing_ids: z.array(z.string().min(1)).default([]),
  })
  .refine(
    (data) => {
      if (data.admin_status !== ADMIN_STATUSES.APPROVED) return true;
      if (data.role === 'super_admin' || data.all_wings) return true;
      return data.allowed_wing_ids.length > 0;
    },
    {
      message: 'Select at least one wing or enable "All Wings" access for an approved wing-scoped role.',
      path: ['allowed_wing_ids'],
    }
  );
