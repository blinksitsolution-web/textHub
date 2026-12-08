import { existsSync } from 'fs';
import { resolve } from 'path';
import { config } from 'dotenv';

export function loadEnvFile(): void {
  const candidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')];
  for (const path of candidates) {
    if (existsSync(path)) {
      config({ path, override: false });
    }
  }
}
