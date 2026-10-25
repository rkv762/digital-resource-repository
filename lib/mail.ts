import nodemailer, { type Transporter } from 'nodemailer';

// Mail stub (SMTP settings from env; MailHog locally per docker-compose.yml).
// Delivery is real (nodemailer actually sends via SMTP_HOST/PORT) but no
// transactional templates/branding are built yet — see
// docs/implementation-status.md.

let transporter: Transporter | undefined;

function getTransporter() {
  if (!transporter) {
    // Local dev (MailHog) takes no auth; a real provider (e.g. Resend's
    // SMTP relay — smtp.resend.com, user "resend", password is the API
    // key) needs it, so only attach `auth` when credentials are actually
    // configured rather than sending an auth attempt MailHog doesn't want.
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? 'localhost',
      port: Number(process.env.SMTP_PORT ?? 1025),
      secure: process.env.SMTP_SECURE === 'true',
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }
  return transporter;
}

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail({ to, subject, text, html }: SendMailInput): Promise<void> {
  const from = process.env.SMTP_FROM ?? 'no-reply@drr.itped.example';
  try {
    await getTransporter().sendMail({ from, to, subject, text, html });
  } catch (err) {
    // Non-fatal: in this phase, mail delivery failure must not block
    // registration/reset flows. A real deployment should queue retries
    // (see worker/ in docker-compose.yml) — tracked in implementation-status.md.
    console.error('[mail] send failed', { to, subject, err });
  }
}

export async function sendRegistrationPendingEmail(to: string, userId: string) {
  await sendMail({
    to,
    subject: 'Registration received — pending Admin verification',
    text: `Thank you for registering as "${userId}" on the Digital Resource Repository for DISCOMs. Your request has been queued for Admin verification (FR-1.3). You will receive a separate email once your login is activated.`,
  });
}

export async function sendRegistrationApprovedEmail(to: string, userId: string) {
  await sendMail({
    to,
    subject: 'Your Member login has been activated',
    text: `Your Member login "${userId}" has been verified and activated (FR-1.4). You may now sign in.`,
  });
}

/**
 * `forUserId` is optional and only matters when one email address is
 * shared by more than one account (User.email is deliberately NOT unique
 * in the schema — the same named individual can legitimately hold
 * several roles, e.g. both an Admin and a Reviewer login). When present,
 * it's included so the recipient can tell which account a given link
 * resets, since app/api/auth/reset-password/request/route.ts sends one
 * separate email per matching account in that case.
 */
export async function sendPasswordResetEmail(to: string, resetUrl: string, forUserId?: string) {
  const accountNote = forUserId ? ` for the "${forUserId}" login` : '';
  await sendMail({
    to,
    subject: forUserId ? `Password reset request — "${forUserId}" login` : 'Password reset request',
    text: `A password reset was requested${accountNote}. Use this link within 1 hour: ${resetUrl}\nIf you did not request this, you can ignore this email.`,
  });
}

export async function sendMfaCodeEmail(to: string, code: string) {
  await sendMail({
    to,
    subject: 'Your one-time sign-in code',
    text: `Your one-time code is ${code}. It expires in 10 minutes (FR-2.8).`,
  });
}
