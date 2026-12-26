import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { createRateLimiter } from '../../src/middlewares/rateLimitMiddleware';
import { AppError } from '../../src/middlewares/errorHandler';

function createReq(ip: string): Request {
  return {
    ip,
    socket: { remoteAddress: ip },
  } as unknown as Request;
}

describe('rateLimitMiddleware', () => {
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 2,
    message: 'Limite excedido.',
  });

  beforeEach(() => {
    limiter.reset();
  });

  it('permite requisições dentro do limite configurado', () => {
    const next: NextFunction = vi.fn();
    limiter.middleware(createReq('10.0.0.1'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.1'), {} as Response, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
  });

  it('retorna AppError 429 com remaining_seconds ao ultrapassar o limite', () => {
    const next = vi.fn();
    limiter.middleware(createReq('10.0.0.2'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.2'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.2'), {} as Response, next);

    expect(next).toHaveBeenCalledTimes(3);
    const err = next.mock.calls[2][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(429);
    expect(err.message).toBe('Limite excedido.');
    expect(typeof err.details?.remaining_seconds).toBe('number');
    expect((err.details?.remaining_seconds as number) >= 1).toBe(true);
  });

  it('limpa contagem após reset', () => {
    const next = vi.fn();
    limiter.middleware(createReq('10.0.0.3'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.3'), {} as Response, next);
    limiter.reset();
    limiter.middleware(createReq('10.0.0.3'), {} as Response, next);

    expect(next).toHaveBeenNthCalledWith(3);
  });

  it('separa limites por endereço IP', () => {
    const next = vi.fn();
    limiter.middleware(createReq('10.0.0.4'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.4'), {} as Response, next);
    limiter.middleware(createReq('10.0.0.5'), {} as Response, next);

    expect(next).toHaveBeenNthCalledWith(3);
  });
});
