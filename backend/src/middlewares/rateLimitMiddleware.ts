import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message: string;
}

const MAX_STORE_SIZE = 10000;

export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, number[]>();

  const pruneExpired = (now: number) => {
    const cutoff = now - options.windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, active);
      }
    }
  };

  const middleware = (req: Request, _res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const key = req.ip || req.socket?.remoteAddress || 'unknown';

    if (hits.size > MAX_STORE_SIZE) {
      pruneExpired(now);
    }

    const existing = hits.get(key) || [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= options.maxRequests) {
      const oldest = active[0];
      const remainingSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      hits.set(key, active);
      next(new AppError(options.message, 429, { remaining_seconds: remainingSeconds }));
      return;
    }

    active.push(now);
    hits.set(key, active);
    next();
  };

  const reset = () => {
    hits.clear();
  };

  return { middleware, reset };
}
