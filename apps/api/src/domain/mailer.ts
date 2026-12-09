import type { PrismaClient } from '../generated/prisma/client';

export interface OutboundEmail {
  to: string;
  subject: string;
  body: string;
}

/** Stores every message in the mailbox, then sends SMTP when SMTP_HOST is set. */
export async function sendPlatformEmail(
  db: PrismaClient,
  email: OutboundEmail,
): Promise<'smtp' | 'mock'> {
  await db.emailMessage.create({
    data: { toEmail: email.to, subject: email.subject, body: email.body },
  });
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return 'mock';
  const nodemailer = await import('nodemailer');
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? '' }
      : undefined,
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM ?? 'TextHub <no-reply@texthub.local>',
    to: email.to,
    subject: email.subject,
    text: email.body,
  });
  return 'smtp';
}
