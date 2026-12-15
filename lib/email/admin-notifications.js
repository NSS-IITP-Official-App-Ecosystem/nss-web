import { ADMIN_STATUSES, ROLE_PRESETS, ROLES } from '../auth/constants.js';

async function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  const { Resend } = await import('resend');
  return new Resend(apiKey);
}

function getFromAddress() {
  return process.env.ADMIN_NOTIFICATION_FROM || 'NSS IIT Patna Admin <onboarding@resend.dev>';
}

/**
 * Best-effort notification to approved Super Admins when a new @iitp.ac.in
 * user submits an admin access registration request.
 */
export async function notifySuperAdminsOfPendingRequest({
  applicantName,
  applicantEmail,
  rollNumber = '',
  supabase,
  resendClient = null,
}) {
  try {
    const resend = resendClient || (await getResendClient());
    if (!resend) {
      return { sent: false, reason: 'RESEND_API_KEY not configured' };
    }

    const { data: superAdmins, error } = await supabase
      .from('profiles')
      .select('email')
      .eq('role', ROLES.SUPER_ADMIN)
      .eq('admin_status', ADMIN_STATUSES.APPROVED);

    if (error || !Array.isArray(superAdmins) || superAdmins.length === 0) {
      return { sent: false, reason: 'No approved super admins found' };
    }

    const recipients = superAdmins.map((s) => s.email).filter(Boolean);
    if (recipients.length === 0) {
      return { sent: false, reason: 'No super admin recipient emails' };
    }

    await resend.emails.send({
      from: getFromAddress(),
      to: recipients,
      subject: `NSS Admin Access Request: ${applicantName || applicantEmail}`,
      html: `
        <h3>New NSS IIT Patna Admin Access Request</h3>
        <p><strong>Name:</strong> ${applicantName || 'Not provided'}</p>
        <p><strong>Email:</strong> ${applicantEmail}</p>
        ${rollNumber ? `<p><strong>Roll Number:</strong> ${rollNumber}</p>` : ''}
        <p>Review and approve/reject this request in the NSS Admin Portal under <strong>Users &amp; Access</strong>.</p>
      `,
    });

    return { sent: true, recipients };
  } catch (err) {
    console.warn('Admin pending notification skipped:', err?.message);
    return { sent: false, reason: err?.message || 'Send failed' };
  }
}

/**
 * Best-effort notification to an applicant when a Super Admin approves or
 * rejects their admin portal access.
 */
export async function notifyUserApprovalStatusChange({
  targetEmail,
  targetName = '',
  adminStatus,
  role,
  resendClient = null,
}) {
  try {
    const resend = resendClient || (await getResendClient());
    if (!resend || !targetEmail) {
      return { sent: false, reason: 'RESEND_API_KEY not configured' };
    }

    const isApproved = adminStatus === ADMIN_STATUSES.APPROVED;
    const isRejected = adminStatus === ADMIN_STATUSES.REJECTED;
    if (!isApproved && !isRejected) {
      return { sent: false, reason: 'No status notification required' };
    }

    const roleLabel = ROLE_PRESETS[role]?.label || role || 'Volunteer';

    await resend.emails.send({
      from: getFromAddress(),
      to: [targetEmail],
      subject: isApproved
        ? 'NSS IIT Patna Admin Portal Access Approved'
        : 'NSS IIT Patna Admin Portal Access Update',
      html: isApproved
        ? `
          <h3>Your NSS Admin Access Has Been Approved</h3>
          <p>Hello ${targetName || 'Team Member'},</p>
          <p>Your account (<strong>${targetEmail}</strong>) has been approved with the role <strong>${roleLabel}</strong>.</p>
          <p>You can now sign in to the NSS IIT Patna Admin Portal.</p>
        `
        : `
          <h3>NSS Admin Access Request Declined</h3>
          <p>Hello ${targetName || 'Team Member'},</p>
          <p>Your request for access to the NSS IIT Patna Admin Portal for <strong>${targetEmail}</strong> was declined. Please contact the NSS PIC or General Secretary if you believe this was in error.</p>
        `,
    });

    return { sent: true, recipients: [targetEmail] };
  } catch (err) {
    console.warn('Approval status notification skipped:', err?.message);
    return { sent: false, reason: err?.message || 'Send failed' };
  }
}
