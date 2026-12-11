import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from './validators.ts';

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 32 ? envSecret : EPHEMERAL_SIGNING_SECRET;
}

export interface SessionPrincipal {
  userId: number;
  username: string;
  role: UserRole;
  employeeId: number | null;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  principal?: SessionPrincipal;
}

export function hashPassword(password: string): { saltHex: string; hashHex: string } {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new Error('Password must be between 8 and 128 characters.');
  }
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 32);
  return {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
  };
}

export function verifyPassword(candidate: string, saltHex: string, expectedHashHex: string): boolean {
  if (!candidate || !saltHex || !expectedHashHex) {
    return false;
  }
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(expectedHashHex, 'hex');
    const actual = crypto.scryptSync(candidate, salt, 32);
    if (actual.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function verifyPlaintextConstantTime(candidate: string, expected: string): boolean {
  const candidateBuf = Buffer.from(candidate, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidateBuf, expectedBuf);
}

export function issueSessionToken(principal: Omit<SessionPrincipal, 'exp'>): string {
  const exp = Math.floor(Date.now() / 1000) + 8 * 3600;
  const payloadObj: SessionPrincipal = { ...principal, exp };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string): SessionPrincipal | null {
  if (!token || !token.includes('.')) {
    return null;
  }
  const [payloadB64, sig] = token.split('.', 2);
  if (!payloadB64 || !sig) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionPrincipal;
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in to perform this action.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const principal = verifySessionToken(token);
    if (!principal) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(principal.role)) {
      res.status(403).json({ error: `Access restricted. Required role: ${allowedRoles.join(' or ')}.` });
      return;
    }
    req.principal = principal;
    next();
  };
}
