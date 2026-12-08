import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthContext } from './auth-context';

export interface AuthedRequest {
  auth?: AuthContext;
  cookies?: Record<string, string>;
  header(name: string): string | undefined;
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<AuthedRequest>().auth;
});
