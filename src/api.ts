import { create } from 'zustand';
import { watched } from './model/firmware';
import { fromLegacy, isLegacy } from './model/legacy';
import { useStudio, studioOf } from './model/store';
import example from '../data/studio.example.json';
import { emptyStudio, type Port, type PortDir, type PortKind, type Studio } from './model/types';

const LOCAL = 'patchbay-studio-1';

export interface LookupResult {
  found: boolean;
  maker: string;
  model: string;
  ports: { name: string; kind: PortKind; dir: PortDir; connector?: string }[];
  midi: { rx: number[]; tx: number[] };
  note?: string;
  sources: string[];
}
export interface FirmwareResult {
  found: boolean;
  latest?: string;
  url?: string;
  releasedAt?: string;
  note?: string;
  sources: string[];
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('The Patchbay server is not running. Start it with npm run dev.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? (res.status >= 500 ? 'The Patchbay server is not running. Start it with npm run dev.' : `The server said ${res.status}.`));
  return data as T;
}

/** Lookups go through the server on the computer; a copy running without it cannot make them. */
export const NO_LOOKUPS = 'Looking things up on the web needs Patchbay running on your computer. Here, add jacks and versions by hand.';

export const lookupSpec = (maker: string, model: string, category: string) => post<LookupResult>('/api/lookup', { maker, model, category });
export const lookupFirmware = (maker: string, model: string) => post<FirmwareResult>('/api/firmware', { maker, model });

export function isStudio(x: unknown): x is Studio {
  const s = x as Studio;
  return !!s && s.version === 1 && Array.isArray(s.devices) && Array.isArray(s.cables) && s.devices.every((d) => typeof d.id === 'string' && Array.isArray(d.ports) && !!d.midi && !!d.firmware);
}

/** Read the studio from the server; if there is no server, keep it in this browser instead. */
export async function loadStudio() {
  try {
    const res = await fetch('/api/studio');
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (!isStudio(data)) throw new Error('shape');
    useStudio.getState().load(data, 'server');
  } catch {
    // No server (a hosted copy, a phone): this browser keeps the studio, starting from the example.
    let local: Studio = isStudio(example) ? (example as Studio) : emptyStudio();
    try {
      const raw = JSON.parse(localStorage.getItem(LOCAL) ?? 'null');
      if (isStudio(raw)) local = raw;
    } catch {}
    useStudio.getState().load(local, 'browser');
  }
}

/** Save a moment after each change settles. */
export function startSaving() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let again = false;
  const save = async () => {
    if (saving) return void (again = true);
    saving = true;
    const s = useStudio.getState();
    const body = JSON.stringify(studioOf(s));
    try {
      if (s.storage === 'browser') localStorage.setItem(LOCAL, body);
      else {
        const res = await fetch('/api/studio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body });
        if (!res.ok) throw new Error(String(res.status));
      }
      useStudio.setState({ saveState: 'saved' });
    } catch {
      useStudio.setState({ saveState: s.storage === 'browser' ? 'memory' : 'error' });
    }
    saving = false;
    if (again) {
      again = false;
      save();
    }
  };
  return useStudio.subscribe((s, prev) => {
    if (!s.loaded || (s.devices === prev.devices && s.cables === prev.cables && s.card === prev.card) || !prev.loaded) return;
    useStudio.setState({ saveState: 'saving' });
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  });
}

/** Which devices are being checked for firmware right now, and what went wrong last. */
export const useChecks = create<{ busy: Record<string, boolean>; error: string | null }>(() => ({ busy: {}, error: null }));

export async function checkFirmware(id: string): Promise<boolean> {
  const d = useStudio.getState().devices.find((x) => x.id === id);
  if (!d || useChecks.getState().busy[id]) return false;
  useChecks.setState((s) => ({ busy: { ...s.busy, [id]: true }, error: null }));
  try {
    const r = await lookupFirmware(d.maker, d.model || d.name);
    const now = useStudio.getState().devices.find((x) => x.id === id);
    if (now)
      useStudio.getState().updateDevice(id, {
        firmware: { ...now.firmware, latest: r.found ? r.latest : undefined, url: r.url, note: r.note ?? (r.found ? undefined : 'No firmware found for this device.'), checkedAt: new Date().toISOString() },
      });
    return true;
  } catch (e) {
    useChecks.setState({ error: (e as Error).message });
    return false;
  } finally {
    useChecks.setState((s) => ({ busy: { ...s.busy, [id]: false } }));
  }
}

/** Every device with firmware, two at a time. Stops at the first failure: the rest would fail the same way. */
export async function checkAllFirmware() {
  const ids = useStudio
    .getState()
    .devices.filter((d) => watched(d) && (d.model || d.maker))
    .map((d) => d.id);
  let failed = false;
  const worker = async () => {
    while (ids.length && !failed) if (!(await checkFirmware(ids.shift()!))) failed = true;
  };
  await Promise.all([worker(), worker()]);
  const err = useChecks.getState().error;
  useStudio.getState().say(failed && err ? err : 'Firmware checked.');
}

export const toPorts = (ports: LookupResult['ports']): Port[] => ports.map((p, i) => ({ id: `p${i + 1}-${Math.random().toString(36).slice(2, 6)}`, ...p }));

export function exportStudio() {
  const text = JSON.stringify(studioOf(useStudio.getState()), null, 1);
  // A hosted page may not be allowed to download: there the studio is also put on the clipboard.
  if (useStudio.getState().storage === 'browser')
    navigator.clipboard?.writeText(text).then(
      () => useStudio.getState().say('Copied the studio as JSON.'),
      () => {},
    );
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `patchbay-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importStudio(file: File) {
  try {
    const data = JSON.parse(await file.text());
    // A file from the earlier patch bay tool is converted on the way in.
    const studio = isLegacy(data) ? fromLegacy(data) : data;
    if (!isStudio(studio)) throw new Error();
    useStudio.getState().replace(studio);
    useStudio.getState().say('Imported. Undo brings back what was here.');
  } catch {
    useStudio.getState().say('That file is not a Patchbay studio.');
  }
}
