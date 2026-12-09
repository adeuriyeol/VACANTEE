import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEPARTMENTS,
  getDurations,
  getOpenSlots,
  parseTimeInputToMinutes,
} from './src/engine/clinicMockData.ts';
import { CombinatoricsEngine } from './src/engine/combinatoricsEngine.ts';
import { QueueRecurrenceEngine } from './src/engine/queueRecurrenceEngine.ts';
import { runAllRepoTestCases } from './src/engine/testCases.ts';
import type { ClinicSlot } from './src/engine/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json());

  const engine1 = new CombinatoricsEngine();
  const engine2 = new QueueRecurrenceEngine();

  // API: Clinic metadata (departments & default open slots)
  app.get('/api/clinic-data', (_req, res) => {
    res.json({
      departments: Object.values(DEPARTMENTS),
      slots: getOpenSlots(),
    });
  });

  // API: Compute Engine 1 (Combinatorics) + Engine 2 (Recursive Wait & Induction)
  app.post('/api/schedule', (req, res) => {
    const body = req.body ?? {};
    const requiredDepts: string[] = Array.isArray(body.requiredDepts)
      ? body.requiredDepts.filter((d: unknown) => typeof d === 'string')
      : [];

    let arrivalMins: number =
      typeof body.arrivalMins === 'number' && Number.isFinite(body.arrivalMins)
        ? Math.trunc(body.arrivalMins)
        : -1;

    if (arrivalMins < 0 && typeof body.arrivalTime === 'string') {
      arrivalMins = parseTimeInputToMinutes(body.arrivalTime);
    }

    if (arrivalMins < 0 || arrivalMins >= 24 * 60) {
      return res.status(400).json({
        error: 'Invalid arrival time. Provide arrivalMins (0..1439) or HH:mm.',
      });
    }

    const activeSlots: ClinicSlot[] = Array.isArray(body.customSlots)
      ? body.customSlots
      : getOpenSlots();

    const durations = getDurations();
    for (const slot of activeSlots) {
      if (
        slot &&
        typeof slot.deptCode === 'string' &&
        typeof slot.durationMins === 'number'
      ) {
        durations[slot.deptCode] = slot.durationMins;
      }
    }

    const e1Result = engine1.run(activeSlots, requiredDepts, arrivalMins);
    const e2Result = engine2.run(e1Result, arrivalMins, durations);

    return res.json({
      arrivalMins,
      requiredDepts,
      engine1: e1Result,
      engine2: e2Result,
    });
  });

  // API: Evaluate all r! department orderings to find the sequence with minimum wait
  app.post('/api/optimize-order', (req, res) => {
    const body = req.body ?? {};
    const depts: string[] = Array.isArray(body.requiredDepts)
      ? body.requiredDepts.filter((d: unknown) => typeof d === 'string')
      : [];

    const arrivalMins: number =
      typeof body.arrivalMins === 'number' && Number.isFinite(body.arrivalMins)
        ? Math.trunc(body.arrivalMins)
        : 480;

    if (depts.length === 0 || depts.length > 5) {
      return res.status(400).json({
        error: 'Provide between 1 and 5 departments to optimize order.',
      });
    }

    const activeSlots: ClinicSlot[] = Array.isArray(body.customSlots)
      ? body.customSlots
      : getOpenSlots();

    const durations = getDurations();
    for (const slot of activeSlots) {
      if (
        slot &&
        typeof slot.deptCode === 'string' &&
        typeof slot.durationMins === 'number'
      ) {
        durations[slot.deptCode] = slot.durationMins;
      }
    }

    // Generate all permutations of the selected department codes (up to 5! = 120)
    const orderPerms: string[][] = [];
    const used = new Array<boolean>(depts.length).fill(false);
    const current: string[] = [];
    const build = () => {
      if (current.length === depts.length) {
        orderPerms.push([...current]);
        return;
      }
      for (let i = 0; i < depts.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        current.push(depts[i]);
        build();
        used[i] = false;
        current.pop();
      }
    };
    build();

    let bestOrder = depts;
    let bestE1 = engine1.run(activeSlots, depts, arrivalMins);
    let bestE2 = engine2.run(bestE1, arrivalMins, durations);
    let bestFinish =
      bestE2.status === 'SUCCESS'
        ? (bestE2.evaluatedSchedules[0]?.finishMins ?? Number.POSITIVE_INFINITY)
        : Number.POSITIVE_INFINITY;

    for (const order of orderPerms) {
      const e1 = engine1.run(activeSlots, order, arrivalMins);
      if (e1.status !== 'SUCCESS' || e1.validCount === 0) continue;
      const e2 = engine2.run(e1, arrivalMins, durations);
      if (e2.status !== 'SUCCESS') continue;

      const finish =
        e2.evaluatedSchedules[0]?.finishMins ?? Number.POSITIVE_INFINITY;
      if (
        bestE2.status !== 'SUCCESS' ||
        e2.totalWaitMins < bestE2.totalWaitMins ||
        (e2.totalWaitMins === bestE2.totalWaitMins && finish < bestFinish)
      ) {
        bestOrder = order;
        bestE1 = e1;
        bestE2 = e2;
        bestFinish = finish;
      }
    }

    return res.json({
      bestDepts: bestOrder,
      engine1: bestE1,
      engine2: bestE2,
      testedOrdersCount: orderPerms.length,
    });
  });

  // API: Equivalent of HomeController.Test() — executes all 6 repo test cases
  app.get('/api/tests', (_req, res) => {
    const results = runAllRepoTestCases();
    res.json({
      allPassed: results.every((r) => r.passed),
      total: results.length,
      results,
    });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`vacanTEE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
