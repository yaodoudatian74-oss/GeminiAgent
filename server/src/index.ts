/**
 * NOTE AI COMPANY ULTIMATE - APIサーバー
 */
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { initDb } from './db.js';
import { companyRouter } from './routes/company.js';
import { employeesRouter } from './routes/employees.js';
import { tasksRouter } from './routes/tasks.js';
import { skillsRouter } from './routes/skills.js';
import { meetingsRouter } from './routes/meetings.js';
import { researchRouter } from './routes/research.js';
import { plansRouter } from './routes/plans.js';
import { articlesRouter } from './routes/articles.js';
import { knowledgeRouter } from './routes/knowledge.js';
import { analyticsRouter } from './routes/analytics.js';
import { scheduleRouter } from './routes/schedule.js';
import { imagesRouter } from './routes/images.js';
import { browserRouter } from './routes/browser.js';
import { improveRouter } from './routes/improve.js';
import { startScheduler } from './services/schedule.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

initDb();

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'NOTE AI COMPANY ULTIMATE', ts: new Date().toISOString() });
});

app.use('/api/company', companyRouter);
app.use('/api/employees', employeesRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/skills', skillsRouter);
app.use('/api/meetings', meetingsRouter);
app.use('/api/research', researchRouter);
app.use('/api/plans', plansRouter);
app.use('/api/articles', articlesRouter);
app.use('/api/knowledge', knowledgeRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/images', imagesRouter);
app.use('/api/browser', browserRouter);
app.use('/api/improve', improveRouter);

// 本番: ビルド済みフロントを配信
const webDist = join(__dirname, '..', '..', 'web', 'dist');
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(join(webDist, 'index.html'));
  });
}

// エラーハンドラ (秘密情報を漏らさない汎用メッセージ)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server error]', err?.message ?? err);
  res.status(500).json({ error: 'サーバー内部エラーが発生しました' });
});

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  console.log(`[NOTE AI COMPANY] API listening on http://localhost:${PORT}`);
  startScheduler();
  console.log('[NOTE AI COMPANY] scheduler started');
});
