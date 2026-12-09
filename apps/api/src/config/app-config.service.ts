import { Injectable } from '@nestjs/common';
import { AppEnv, readEnv } from './env';

@Injectable()
export class AppConfig {
  readonly env: AppEnv;

  constructor() {
    this.env = readEnv();
  }

  get cookieSecure(): boolean {
    return this.env.COOKIE_SECURE === 'true';
  }

  get cookieSameSite(): 'lax' | 'strict' | 'none' {
    return this.env.COOKIE_SAMESITE;
  }
}
