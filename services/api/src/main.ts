import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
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
