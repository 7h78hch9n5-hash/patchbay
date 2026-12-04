import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { LookupError } from './claude';
import { lookupFirmware, lookupSpec } from './lookup';
import { FirmwareRequest, LookupRequest } from './schemas';
import { readStudio, writeStudio } from './studioFile';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/studio', async (_req, res) => res.json(await readStudio()));
  app.put('/api/studio', async (req, res) => {
    await writeStudio(req.body);
    res.json({ ok: true });
  });
  app.post('/api/lookup', async (req, res) => {
    const { maker, model, category } = LookupRequest.parse(req.body);
    res.json(await lookupSpec(maker, model, category));
  });
  app.post('/api/firmware', async (req, res) => {
    const { maker, model } = FirmwareRequest.parse(req.body);
    res.json(await lookupFirmware(maker, model));
  });

  const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  if (existsSync(join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof LookupError) return res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError || err instanceof SyntaxError) return res.status(400).json({ error: 'That request was not in the expected shape.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. See its log.' });
  });
  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787);
  // Local only: the studio file and the API key stay on this machine.
  createApp().listen(port, '127.0.0.1', () => console.log(`Patchbay server on http://localhost:${port}`));
}
