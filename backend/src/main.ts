import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { loadRootEnv } from './db';
loadRootEnv();
import { AppModule } from './app.module';

function resolveFrontendDist(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(__dirname, '../../../frontend/dist'),
    path.resolve(__dirname, '../../../../frontend/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.disable('x-powered-by');

  // Security headers
  expressApp.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const isProd = process.env.NODE_ENV === 'production';
  const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: isProd && allowedOrigins.length > 0 ? allowedOrigins : '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // In production (or when SERVE_FRONTEND=true), serve compiled React SPA
  if (isProd || process.env.SERVE_FRONTEND === 'true') {
    const distDir = resolveFrontendDist();
    if (distDir) {
      expressApp.use(express.static(distDir));
      expressApp.get('*', (req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
      console.log(`Serving production frontend from ${distDir}`);
    }
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Backend server running on port ${port} (${process.env.NODE_ENV || 'development'})`);
}

bootstrap();
