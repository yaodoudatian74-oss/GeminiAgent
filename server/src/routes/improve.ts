import { Router } from 'express';
import { selfEvaluate, handoverTask } from '../services/improve.js';
import { hasApiKey } from '../services/gemini.js';

export const improveRouter = Router();

// 社員の自己評価
improveRouter.post('/self-eval/:employeeId', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try { res.json(await selfEvaluate(req.params.employeeId)); }
  catch (e) { res.status(502).json({ error: (e as Error).message }); }
});

// タスク引き継ぎ
improveRouter.post('/handover', (req, res) => {
  const { taskId, toEmployeeId, progressNote } = req.body ?? {};
  if (!taskId || !toEmployeeId) return res.status(400).json({ error: 'taskIdとtoEmployeeIdが必要です' });
  try { handoverTask(taskId, toEmployeeId, progressNote); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: (e as Error).message }); }
});
