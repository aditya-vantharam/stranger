import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { connectDatabase } from './server/config/database.ts';
import { env, getAllowedOrigins, logConfigDiagnostics } from './server/config/env.ts';
import { store } from './server/services/storeService.ts';
import { attachSocketHandlers } from './server/sockets/socketHandler.ts';
import apiRouter from './server/routes/api.ts';
import adminRouter from './server/routes/admin.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';

async function bootstrap() {
  logConfigDiagnostics();
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = getAllowedOrigins();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Id', 'X-Session-Token'],
    })
  );

  app.use(express.json({ limit: '64kb' }));

  // Connect MongoDB (or fallback cleanly to in-memory store when MONGODB_URI is unset)
  await connectDatabase();
  await store.clearActiveUsers();
  await store.initializeVisitorCount();

  // REST APIs
  app.use('/api', apiRouter);
  app.use('/api/admin', adminRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global safe API error handler
  app.use(errorHandler);

  const server = http.createServer(app);

  // Attach Socket.IO to the same HTTP server on port 3000
  const io = new SocketIOServer(server, {
    cors: {
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 1e5,
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  attachSocketHandlers(io);

  // Mount Vite middleware in development, static dist in production
  const distDir = path.resolve(process.cwd(), 'dist');
  const useProdStatic = env.isProduction && fs.existsSync(distDir);

  if (!useProdStatic) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(
      `[StrangerConnect] Server running on http://localhost:${env.PORT} (${useProdStatic ? 'production' : 'development'})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[StrangerConnect] Fatal startup error:', err);
  process.exit(1);
});
