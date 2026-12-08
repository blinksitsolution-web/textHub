import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnvFile } from './config/load-env';
import { readEnv } from './config/env';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const env = readEnv();
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(env.PORT);
}

void bootstrap();
