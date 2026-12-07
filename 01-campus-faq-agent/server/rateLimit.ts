import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import type { ApiErrorPayload } from '../shared/types.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function pruneExpired(now: number): void {
  if (buckets.size < 250) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export function rateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const now = Date.now();
  pruneExpired(now);

  const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
  const existing = buckets.get(clientKey);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + config.rateLimitWindowMs;
    buckets.set(clientKey, { count: 1, resetAt });
    res.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, config.rateLimitMax - 1)));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAt / 1000)));
    next();
    return;
  }

  if (existing.count >= config.rateLimitMax) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
    res.setHeader('X-RateLimit-Remaining', '0');
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));
    const payload: ApiErrorPayload = {
      error: `Too many questions sent recently. Please wait ${retryAfterSeconds}s and try again.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
    };
    res.status(429).json(payload);
    return;
  }

  existing.count += 1;
  const remaining = Math.max(0, config.rateLimitMax - existing.count);
  res.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
  res.setHeader('X-RateLimit-Remaining', String(remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));
  next();
}
