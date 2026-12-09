import { createHash, randomBytes } from 'crypto';
import type { PrismaClient } from '../generated/prisma/client';
import { sendPlatformEmail } from './mailer';
import { generateTotpSecret, otpauthUrl, verifyTotp } from './totp';

export async function issueEmailToken(
  db: PrismaClient,
  userId: string,
  email: string,
  purpose: 'verify' | 'reset',
): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const hours = purpose === 'reset' ? 2 : 48;
  await db.emailToken.create({
    data: {
      userId,
      purpose,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
    },
  });
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const path = purpose === 'reset' ? '/reset-password' : '/verify-email';
  await sendPlatformEmail(db, {
    to: email,
    subject: purpose === 'reset' ? 'Reset your TextHub password' : 'Verify your TextHub email',
    body: `${origin}${path}?token=${token}`,
  });
}

export async function consumeEmailToken(
  db: PrismaClient,
  token: string,
  purpose: 'verify' | 'reset',
): Promise<{ userId: string } | null> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const row = await db.emailToken.findUnique({ where: { tokenHash } });
  if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt.getTime() < Date.now())
    return null;
  await db.emailToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  if (purpose === 'verify') {
    await db.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
  }
  return { userId: row.userId };
}

export async function beginMfa(db: PrismaClient, userId: string, email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.mfaEnabled) throw new Error('Two-factor authentication is already on.');
  const secret = generateTotpSecret();
  await db.user.update({ where: { id: userId }, data: { totpSecret: secret, mfaEnabled: false } });
  return { secret, otpauthUrl: otpauthUrl(secret, email) };
}

export async function enableMfa(db: PrismaClient, userId: string, code: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.totpSecret || !verifyTotp(user.totpSecret, code)) {
    throw new Error('That authenticator code is not valid.');
  }
  await db.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
}

export async function disableMfa(db: PrismaClient, userId: string, code: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.mfaEnabled || !user.totpSecret || !verifyTotp(user.totpSecret, code)) {
    throw new Error('That authenticator code is not valid.');
  }
  await db.user.update({ where: { id: userId }, data: { mfaEnabled: false, totpSecret: null } });
}

export function checkTotp(secret: string | null, enabled: boolean, code: string | undefined): void {
  if (!enabled) return;
  if (!secret || !code || !verifyTotp(secret, code)) {
    throw new Error('AUTHENTICATOR');
  }
}
