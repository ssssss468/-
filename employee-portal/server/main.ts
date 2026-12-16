import { NestFactory } from '@nestjs/core';
import { configureApp } from '@lark-apaas/fullstack-nestjs-core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { __express as engine } from 'hbs';
import { join } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  process.env.LOG_REQUEST_BODY = 'false';
  process.env.LOG_RESPONSE_BODY = 'false';
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  await configureApp(app, { disableSwagger: true });
  app.setBaseViewsDir(join(process.cwd(), 'dist/client'));
  app.setViewEngine('html'); app.engine('html', engine);
  await app.listen(Number(process.env.SERVER_PORT || 3000), process.env.SERVER_HOST || 'localhost');
}
void bootstrap();
