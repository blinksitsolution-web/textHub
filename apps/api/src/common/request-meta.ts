import type { Request } from 'express';
import type { RequestMeta } from './auth-context';

export function requestMeta(req: Request): RequestMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : req.ip;
  const userAgent = req.headers['user-agent'];
  return {
    ipAddress: ip?.slice(0, 64),
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : undefined,
  };
}
