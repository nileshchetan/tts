import crypto from 'crypto';
import type { Request } from 'express';

interface SessionCredential {
  apiKey: string;
  maskedKey: string;
  createdAt: number;
  lastUsedAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours in-memory session lifetime
const byokSessions = new Map<string, SessionCredential>();

// Periodic cleanup of expired session-only credentials
setInterval(() => {
  const now = Date.now();
  for (const [token, cred] of byokSessions.entries()) {
    if (now - cred.lastUsedAt > SESSION_TTL_MS) {
      byokSessions.delete(token);
    }
  }
}, 1000 * 60 * 15).unref();

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export function getServerOwnerApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw.length < 10) {
    return null;
  }
  return raw;
}

export function isServerOwnerKeyConfigured(): boolean {
  return getServerOwnerApiKey() !== null;
}

export function createByokSession(apiKey: string): {
  sessionToken: string;
  maskedKey: string;
} {
  const cleanKey = apiKey.trim();
  const sessionToken = crypto.randomBytes(32).toString('hex');
  const maskedKey = maskApiKey(cleanKey);
  const now = Date.now();
  byokSessions.set(sessionToken, {
    apiKey: cleanKey,
    maskedKey,
    createdAt: now,
    lastUsedAt: now,
  });
  return { sessionToken, maskedKey };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function getByokCredential(req: Request): SessionCredential | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const cred = byokSessions.get(token);
  if (!cred) return null;
  if (Date.now() - cred.lastUsedAt > SESSION_TTL_MS) {
    byokSessions.delete(token);
    return null;
  }
  cred.lastUsedAt = Date.now();
  return cred;
}

export function revokeByokSession(req: Request): boolean {
  const token = extractBearerToken(req);
  if (!token) return false;
  return byokSessions.delete(token);
}

export interface ResolvedAuth {
  apiKey: string;
  mode: 'owner-server-secret' | 'user-byok-session';
  maskedKey: string;
}

/**
 * Resolves which API key to use for a request:
 * 1. If a valid BYOK Bearer session token is presented, use that user's session key.
 * 2. Otherwise, if the server owner's GEMINI_API_KEY secret is configured, use Mode A.
 * 3. Otherwise, return null (unauthenticated -> prompt user on First Screen).
 */
export function resolveAuthForRequest(req: Request): ResolvedAuth | null {
  const byok = getByokCredential(req);
  if (byok) {
    return {
      apiKey: byok.apiKey,
      mode: 'user-byok-session',
      maskedKey: byok.maskedKey,
    };
  }

  const ownerKey = getServerOwnerApiKey();
  if (ownerKey) {
    return {
      apiKey: ownerKey,
      mode: 'owner-server-secret',
      maskedKey: maskApiKey(ownerKey),
    };
  }

  return null;
}
