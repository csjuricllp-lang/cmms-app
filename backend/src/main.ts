import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SystemLoggerService } from './system-logs/system-logger.service';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import * as dns from 'dns';

// Force Node.js to use IPv4 first to prevent ENETUNREACH errors on Render/Railway
dns.setDefaultResultOrder('ipv4first');

// Global safety error handlers for transient background network drops
process.on('unhandledRejection', (reason: any) => {
  console.warn('[Process Safety] Handled unhandledRejection safely:', reason?.message || reason);
});
process.on('uncaughtException', (err: any) => {
  console.warn('[Process Safety] Handled uncaughtException safely:', err?.message || err);
});

import helmet from 'helmet';

// Patch BigInt serialization for Prisma
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === 'production';

  // CORS_ORIGINS is optional; explicit origins are required for Vercel apps.

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  const systemLogger = app.get(SystemLoggerService);
  app.useLogger(systemLogger);

  // Configure Express behind trusted reverse proxy
  const expressApp = app.getHttpAdapter().getInstance();
  if (expressApp && typeof expressApp.set === 'function') {
    expressApp.set('trust proxy', 1);
  }

  // Hardened Helmet HTTP Security Headers & CSP
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: isProduction ? [] : null,
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  app.use(cookieParser());
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));

  // Enforce HTTPS in production
  if (isProduction) {
    app.use((req, res, next) => {
      if (req.header('x-forwarded-proto') !== 'https') {
        res.redirect(`https://${req.header('host')}${req.url}`);
      } else {
        next();
      }
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true, // Fix 3: Reject unexpected fields (e.g. "role", "organizationId", "isAdmin") with 400
    }),
  );

  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
    : [
        'http://localhost:5173',
        'http://localhost:5174',
        'https://cmms-app-4l4d.vercel.app',
      ];

  app.use((req, res, next) => {
    if (req.headers['access-control-request-private-network']) {
      res.header('Access-Control-Allow-Private-Network', 'true');
    }
    next();
  });

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      // Allow localhost (any port) and the exact allowed origins
      if (
        allowedOrigins.includes(origin) ||
        /^https?:\/\/localhost(:\d+)?$/.test(origin)
      ) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  });

  const { IoAdapter } = require('@nestjs/platform-socket.io');
  app.useWebSocketAdapter(new IoAdapter(app));

  const port = Number(process.env.PORT) || 3001;
  await app.listen(port, '0.0.0.0');
  console.log(`Backend server successfully listening on port ${port} (0.0.0.0)`);
}

bootstrap();
