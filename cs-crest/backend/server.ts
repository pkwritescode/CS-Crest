import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import apiRouter from '../api/v1/router.ts';
import { getOdApprovalRecipient } from './services/emailService.ts';
import { syncPrincipalEmailReplies } from './services/emailReplyService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health probe (does not eagerly probe DB on boot)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'cs-crest' });
  });

  // Interactive Swagger / OpenAPI docs (re-reads openapi.yaml on each load)
  const openapiPath = path.resolve(__dirname, '../api/openapi.yaml');
  app.get('/api/openapi.json', (_req, res) => {
    const doc = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));
    res.json(doc);
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      swaggerOptions: { url: '/api/openapi.json' },
    })
  );

  // Mount REST API v1
  app.use('/api/v1', apiRouter);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API endpoint not found.' },
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, '../vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '../dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CS Crest server running on http://localhost:${PORT}`);
    const smtpReady = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
    if (smtpReady) {
      console.log(
        `[OD Email] Ready — sending from ${process.env.SMTP_USER} to ${getOdApprovalRecipient()}`
      );
      setInterval(() => {
        void syncPrincipalEmailReplies();
      }, 45_000).unref();
    } else {
      console.warn(
        `[OD Email] SMTP not configured — check SMTP_USER and SMTP_PASS in .env`
      );
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
