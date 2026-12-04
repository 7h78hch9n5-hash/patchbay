import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StudioFile } from './schemas';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const dataDir = process.env.PATCHBAY_DATA ? resolve(process.env.PATCHBAY_DATA) : join(root, 'data');
const studioPath = join(dataDir, 'studio.json');
const examplePath = join(root, 'data', 'studio.example.json');
const cachePath = join(dataDir, 'spec-cache.json');

const missing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

async function writeAtomic(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}

/** The studio on disk. On the first run it starts from the example. */
export async function readStudio() {
  let text: string;
  try {
    text = await readFile(studioPath, 'utf8');
  } catch (e) {
    if (!missing(e)) throw e;
    try {
      text = await readFile(examplePath, 'utf8');
    } catch (e2) {
      if (!missing(e2)) throw e2;
      return { version: 1 as const, devices: [], cables: [] };
    }
  }
  return StudioFile.parse(JSON.parse(text));
}

let writing: Promise<void> = Promise.resolve();
/** Saves one after another, each replacing the file whole, with the last good copy kept beside it. */
export function writeStudio(data: unknown): Promise<void> {
  const studio = StudioFile.parse(data);
  const run = async () => {
    try {
      await copyFile(studioPath, `${studioPath}.bak`);
    } catch (e) {
      if (!missing(e)) throw e;
    }
    await writeAtomic(studioPath, JSON.stringify(studio, null, 1));
  };
  writing = writing.then(run, run);
  return writing;
}

export async function readCache(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(cachePath, 'utf8'));
  } catch {
    return {};
  }
}
export const writeCache = (cache: Record<string, unknown>) => writeAtomic(cachePath, JSON.stringify(cache, null, 1));
