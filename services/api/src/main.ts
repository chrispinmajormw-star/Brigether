import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Render sits in front of the app; trust its proxy so rate limits see each visitor's real IP.
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.enableCors({
    origin: process.env.WEB_ORIGIN?.split(',').map((s) => s.trim()) ?? 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // Render provides PORT; locally we fall back to API_PORT / 4000.
  const port = process.env.PORT ?? process.env.API_PORT ?? 4000;
  await app.listen(port, '0.0.0.0');
  console.log(`Brigether API on :${port}`);
}
bootstrap();
