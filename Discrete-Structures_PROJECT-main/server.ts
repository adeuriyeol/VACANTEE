import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homeController } from './vacanTEE_DS2/Controllers/HomeController.ts';
import {
  DEPARTMENTS,
  getDurations,
  getOpenSlots,
  parseTimeInputToMinutes,
} from './vacanTEE_DS2/Data/ClinicMockData.ts';
import { CombinatoricsEngine } from './vacanTEE_DS2/Engines/CombinatoricsEngine.ts';
import { QueueRecurrenceEngine } from './vacanTEE_DS2/Engines/QueueRecurrenceEngine.ts';
import type { ClinicSlot } from './vacanTEE_DS2/Models/ClinicSlot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json());

  // ASP.NET UseStaticFiles() equivalent: serve vacanTEE_DS2/wwwroot at both "/" and "/wwwroot"
  const wwwrootDir = path.resolve(__dirname, 'vacanTEE_DS2/wwwroot');
  if (fs.existsSync(wwwrootDir)) {
    app.use(express.static(wwwrootDir));
    app.use('/wwwroot', express.static(wwwrootDir));
  }

  const engine1 = new CombinatoricsEngine();
  const engine2 = new QueueRecurrenceEngine();

  // API: Clinic metadata (equivalent of HomeController.Index data)
  app.get('/api/clinic-data', (_req, res) => {
    const indexMeta = homeController.index();
    res.json({
      title: indexMeta.title,
      departments: Object.values(DEPARTMENTS),
      slots: getOpenSlots(),
    });
  });

  // MVC Route parity: /Home and /Home/Index serve the main SPA view
  app.get(['/Home', '/Home/Index'], (_req, res) => {
    res.redirect('/');
  });

  // API & MVC-style Privacy route (equivalent of HomeController.Privacy)
  app.get('/api/privacy', (_req, res) => {
    res.json(homeController.privacy());
  });

  app.get('/Home/Privacy', (req, res) => {
    const privacyViewPath = path.resolve(
      __dirname,
      'vacanTEE_DS2/Views/Home/Privacy.html',
    );
    if (
      req.accepts(['html', 'json']) === 'html' &&
      fs.existsSync(privacyViewPath)
    ) {
      return res.sendFile(privacyViewPath);
    }
    return res.json(homeController.privacy());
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
        ...homeController.error(
          crypto.randomUUID(),
          'Invalid arrival time. Provide arrivalMins (0..1439) or HH:mm.',
        ),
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
        ...homeController.error(
          crypto.randomUUID(),
          'Provide between 1 and 5 departments to optimize order.',
        ),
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

  // API: JSON summary of HomeController.Test()
  app.get('/api/tests', (_req, res) => {
    res.json(homeController.test());
  });

  // MVC Route parity: plain-text output matching vacanTEE_DS2 /Home/Test
  app.get('/Home/Test', (_req, res) => {
    res.type('text/plain').send(homeController.test().plainTextReport);
  });

  // MVC Route parity: ErrorViewModel endpoint & HTML view
  app.get(['/api/error', '/Home/Error'], (req, res) => {
    const model = homeController.error(
      crypto.randomUUID(),
      'An error occurred while processing your request.',
    );
    const errorViewPath = path.resolve(
      __dirname,
      'vacanTEE_DS2/Views/Shared/Error.html',
    );
    if (
      req.path === '/Home/Error' &&
      req.accepts(['html', 'json']) === 'html' &&
      fs.existsSync(errorViewPath)
    ) {
      const html = fs
        .readFileSync(errorViewPath, 'utf8')
        .replace('{{REQUEST_ID}}', model.requestId ?? 'N/A')
        .replace('{{MESSAGE}}', model.message ?? '');
      return res.status(500).type('html').send(html);
    }
    return res.status(500).json(model);
  });

  const distPath = path.resolve(__dirname, '../dist');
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
