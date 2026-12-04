import { create } from 'zustand';
import { canon, cleanFirmware, cleanLookup, firmwarePatches, firmwarePrompt, mergePorts, specPrompt, type FirmwareResult, type FoundPort, type LookupResult } from './model/answers';
import { watched } from './model/firmware';
import { fromLegacy, isLegacy } from './model/legacy';
import { useStudio, studioOf } from './model/store';
import example from '../data/studio.example.json';
import { CATEGORIES, emptyStudio, uid, type Device, type Port, type Studio } from './model/types';
import { codeOf, use, within } from './platform';

export type { FirmwareResult, LookupResult };

const LOCAL = 'patchbay-studio-1';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** What this copy of the page can reach, found out after it loads. */
export const usePage = create<{
  /** Claude can be asked from the page (answers from memory). */
  ask: boolean;
  /** A web check can be started from the page: 'ready' once the task and the way to start it are both there. */
  web: 'no' | 'ready';
  weekly: boolean;
  weeklyBusy: boolean;
}>(() => ({ ask: false, web: 'no', weekly: false, weeklyBusy: false }));

let db: any = null;
let sample: any = null;
let mcp: any = null;
let remote = '';
let tasks: { check?: string; weekly?: string } = {};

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

/** Shown where nothing can be looked up: no server, and Claude not reachable from the page. */
export const NO_LOOKUPS = 'Nothing to look things up with here. Open this page in Claude, or run Patchbay on your computer; meanwhile add jacks and versions by hand.';
export const FROM_MEMORY = "From Claude's memory: check it against the manual.";

/** 'web' through the server on a computer, 'memory' through Claude on the hosted page, else nothing. */
export function useLookups(): 'web' | 'memory' | 'none' {
  const storage = useStudio((s) => s.storage);
  const ask = usePage((s) => s.ask);
  return storage === 'server' ? 'web' : ask ? 'memory' : 'none';
}
/** Firmware: the server, else a web check run in the cloud, else Claude's memory. */
export function useFirmwareRoute(): 'server' | 'cloud' | 'memory' | 'none' {
  const storage = useStudio((s) => s.storage);
  const { ask, web } = usePage();
  return storage === 'server' ? 'server' : web === 'ready' ? 'cloud' : ask ? 'memory' : 'none';
}
const firmwareRoute = () => {
  const { ask, web } = usePage.getState();
  return useStudio.getState().storage === 'server' ? 'server' : web === 'ready' ? 'cloud' : ask ? 'memory' : 'none';
};

/** Ask Claude from the page for one JSON value. Failures come back as a sentence a person can act on. */
async function askClaude(prompt: string): Promise<unknown> {
  if (!sample) throw new Error(NO_LOOKUPS);
  try {
    return await sample.json(prompt);
  } catch (e) {
    const code = codeOf(e);
    if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) {
      sample = null;
      usePage.setState({ ask: false });
      throw new Error('Claude is not allowed on this page, so lookups are off. Add jacks and versions by hand.');
    }
    if (code === 'rate_limited') throw new Error('Claude is busy or at its usage limit. Try again later.');
    if (code === 'session_expired') throw new Error('Sign in to Claude again, then retry.');
    if (code === 'refused' || code === 'empty_completion' || code === 'invalid_json') throw new Error('No usable answer came back. Try again.');
    throw new Error('Could not reach Claude. Try again.');
  }
}

export async function lookupSpec(maker: string, model: string, category: string): Promise<LookupResult> {
  if (useStudio.getState().storage === 'server') return { ...(await post<LookupResult>('/api/lookup', { maker, model, category })), via: 'web' };
  // Memory has no pages to cite: anything that looks like a source is dropped.
  return { ...cleanLookup(await askClaude(specPrompt(maker, model, category))), sources: [], via: 'memory' };
}

export async function lookupFirmware(maker: string, model: string): Promise<FirmwareResult> {
  if (useStudio.getState().storage === 'server') return post<FirmwareResult>('/api/firmware', { maker, model });
  const r = cleanFirmware(await askClaude(firmwarePrompt(maker, model)));
  return { ...r, url: undefined, sources: [], note: ["From Claude's memory, may be out of date.", r.note].filter(Boolean).join(' ') };
}

export function isStudio(x: unknown): x is Studio {
  const s = x as Studio;
  return !!s && s.version === 1 && Array.isArray(s.devices) && Array.isArray(s.cables) && s.devices.every((d) => typeof d.id === 'string' && Array.isArray(d.ports) && !!d.midi && !!d.firmware);
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const bodyNow = () => JSON.stringify(studioOf(useStudio.getState()));
/** The studio as last read from or written to where it is kept, to tell our own saves from someone else's. */
let kept = '';
/** The same, exactly as the store last handed it over (it may predate a default this version fills in). */
let seen = '';
let dirty = false;

function fromBrowser(): Studio {
  let local: Studio = isStudio(example) ? (example as Studio) : emptyStudio();
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL) ?? 'null');
    if (isStudio(raw)) local = raw;
  } catch {}
  return local;
}

/** The hosted page keeps the studio with itself, so it is the same on the phone and the computer. */
async function loadCloud(): Promise<boolean> {
  const store = await use('db');
  if (!store) return false;
  try {
    const ref = store.doc('studio/main');
    const snap = await within<any>(ref.get(), 10000);
    const data = snap.exists ? clone(snap.data()) : null;
    db = store;
    if (isStudio(data)) {
      seen = canon(data);
      useStudio.getState().load(data, 'cloud');
      kept = canon(JSON.parse(bodyNow()));
    } else {
      // First time: what this browser already holds moves in, so nothing is lost.
      useStudio.getState().load(fromBrowser(), 'cloud');
      const body = bodyNow();
      await ref.set(JSON.parse(body));
      kept = canon(JSON.parse(body));
    }
    // A change made on another device arrives here. Our own edits in flight win over it.
    ref.onSnapshot(
      (s: any) => {
        if (!s.exists || s.metadata?.hasPendingWrites || dirty) return;
        const theirs = clone(s.data());
        const raw = canon(theirs);
        if (!isStudio(theirs) || raw === kept || raw === seen) return;
        seen = raw;
        useStudio.getState().load(theirs, 'cloud');
        kept = canon(JSON.parse(bodyNow()));
      },
      () => {},
    );
    return true;
  } catch {
    db = null;
    return false;
  }
}

/** Read the studio from the server; without one, from the hosted page's own store; failing that, from this browser. */
export async function loadStudio() {
  try {
    const res = await fetch('/api/studio');
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (!isStudio(data)) throw new Error('shape');
    useStudio.getState().load(data, 'server');
  } catch {
    if (!(await loadCloud())) useStudio.getState().load(fromBrowser(), 'browser');
    startPage();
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
    const body = bodyNow();
    try {
      if (s.storage === 'browser') localStorage.setItem(LOCAL, body);
      else if (s.storage === 'cloud') {
        const next = canon(JSON.parse(body));
        if (next !== kept) {
          await db.doc('studio/main').set(JSON.parse(body));
          kept = next;
        }
      } else {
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
    } else dirty = false;
  };
  return useStudio.subscribe((s, prev) => {
    if (!s.loaded || (s.devices === prev.devices && s.cables === prev.cables && s.card === prev.card) || !prev.loaded) return;
    dirty = true;
    useStudio.setState({ saveState: 'saving' });
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  });
}

/** Which devices are being checked for firmware right now, and what went wrong last. */
export const useChecks = create<{ busy: Record<string, boolean>; error: string | null }>(() => ({ busy: {}, error: null }));
const setBusy = (ids: string[], on: boolean) => useChecks.setState((s) => ({ busy: { ...s.busy, ...Object.fromEntries(ids.map((id) => [id, on])) } }));

/** Find out what the hosted page can do, and listen for results of web checks. */
async function startPage() {
  sample = await use('sample');
  usePage.setState({ ask: !!sample });
  if (!db) return;
  try {
    const cfg = await within<any>(db.doc('config/firmware').get(), 10000);
    const c = cfg.exists ? cfg.data() : {};
    tasks = { check: typeof c.check === 'string' ? c.check : undefined, weekly: typeof c.weekly === 'string' ? c.weekly : undefined };
    usePage.setState({ weekly: c.weeklyOn === true });
    mcp = tasks.check ? await use('mcp') : null;
    const listed = mcp ? await mcp.listTools() : null;
    remote = listed?.servers?.find((s: any) => s.kind !== 'artifact' && s.tools?.some((t: any) => t.name === 'fire_trigger'))?.server ?? '';
    if (remote) usePage.setState({ web: 'ready' });
  } catch {}
  // Results land in their own documents, apart from the studio, so a check can never overwrite an edit.
  db.collection('firmware').onSnapshot(
    (snap: any) => {
      const patches = firmwarePatches(
        useStudio.getState().devices,
        snap.docs.map((d: any) => d.data()),
      );
      if (!patches.length) return;
      useStudio.getState().setFirmware(patches);
      setBusy(patches.map((p) => p.id), false);
    },
    () => {},
  );
  let finished: unknown;
  db.doc('firmware-run/last').onSnapshot(
    (s: any) => {
      const at = s.exists ? s.data()?.finishedAt : undefined;
      if (finished !== undefined && at !== finished) endWait();
      finished = at ?? null;
    },
    () => {},
  );
}

let waitTimer: ReturnType<typeof setTimeout> | undefined;
let waiting: string[] = [];
function endWait(error?: string) {
  clearTimeout(waitTimer);
  if (!waiting.length) return;
  setBusy(waiting, false);
  waiting = [];
  if (error) useChecks.setState({ error });
  else useStudio.getState().say('Firmware checked on the web.');
}

/** Hand the check to a Claude session in the cloud, which can search the web and writes what it finds back to the page. */
async function checkOnWeb(devices: Device[]): Promise<boolean> {
  if (waiting.length) return false;
  const ids = devices.map((d) => d.id);
  setBusy(ids, true);
  useChecks.setState({ error: null });
  try {
    await db.doc('firmware-run/request').set({ at: new Date().toISOString(), devices: devices.slice(0, 40).map((d) => ({ id: d.id, maker: d.maker, model: d.model, name: d.name })) });
    await mcp.callTool(remote, 'fire_trigger', { trigger_id: tasks.check });
  } catch (e) {
    setBusy(ids, false);
    const code = codeOf(e);
    const gone = ['server_not_connected', 'needs_reauth', 'selection_required', 'not_in_manifest', 'blocked_by_policy', 'approval_required', 'consent_required', 'not_granted', 'capability_disabled', 'capability_removed'].includes(code);
    // Not coming back by itself: the next check uses Claude's memory instead.
    if (gone) usePage.setState({ web: 'no' });
    useChecks.setState({
      error: gone
        ? 'The web check could not be started from this page (it needs your Claude Code connector, and your leave to use it). Checks here now use Claude\'s memory.'
        : code === 'tool_error'
          ? 'The web check was refused. Is the "Patchbay firmware check" task still in your scheduled tasks?'
          : 'The web check may not have started. Wait a minute before trying again.',
    });
    return false;
  }
  waiting = ids;
  useStudio.getState().say('Checking on the web. Results arrive in a minute or two.');
  waitTimer = setTimeout(() => endWait('No answer from the web check yet. Results will show up here when it finishes.'), 12 * 60 * 1000);
  return true;
}

export async function checkFirmware(id: string): Promise<boolean> {
  const d = useStudio.getState().devices.find((x) => x.id === id);
  if (!d || useChecks.getState().busy[id]) return false;
  if (firmwareRoute() === 'cloud') return checkOnWeb([d]);
  setBusy([id], true);
  useChecks.setState({ error: null });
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
    setBusy([id], false);
  }
}

/** Every watched device. On the web in the cloud it is one run for all; otherwise two at a time, stopping at the first failure. */
export async function checkAllFirmware() {
  const list = useStudio.getState().devices.filter((d) => watched(d) && (d.model || d.maker || d.name));
  if (!list.length) return;
  if (firmwareRoute() === 'cloud') return void (await checkOnWeb(list));
  const ids = list.map((d) => d.id);
  let failed = false;
  const worker = async () => {
    while (ids.length && !failed) if (!(await checkFirmware(ids.shift()!))) failed = true;
  };
  await Promise.all([worker(), worker()]);
  const err = useChecks.getState().error;
  useStudio.getState().say(failed && err ? err : 'Firmware checked.');
}

/** Turn the weekly web check on or off. It is a scheduled task on the owner's Claude account. */
export async function setWeekly(on: boolean) {
  if (!mcp || !remote || !tasks.weekly || usePage.getState().weeklyBusy) return;
  usePage.setState({ weeklyBusy: true });
  try {
    await mcp.callTool(remote, 'update_trigger', { trigger_id: tasks.weekly, enabled: on });
    usePage.setState({ weekly: on });
    await db.doc('config/firmware').update({ weeklyOn: on });
    useStudio.getState().say(on ? 'A web check will run every week.' : 'The weekly check is off.');
  } catch {
    useStudio.getState().say('The weekly check could not be changed from here. It is under scheduled tasks in Claude.');
  } finally {
    usePage.setState({ weeklyBusy: false });
  }
}
export const hasWeekly = () => !!tasks.weekly;

export const toPorts = (ports: FoundPort[]): Port[] => ports.map((p) => ({ id: uid(), ...p }));

/** Jacks found for gear already on the canvas, waiting for a yes. */
export interface Find {
  state: 'busy' | 'ready' | 'none' | 'error';
  result?: LookupResult;
  /** Found jacks the device does not have yet. */
  add: FoundPort[];
  /** Ones the person unticked, by position in `add`. */
  skip: Record<number, boolean>;
  error?: string;
}
export const useFinds = create<{ finds: Record<string, Find>; all: boolean }>(() => ({ finds: {}, all: false }));
const setFind = (id: string, f: Find | null) =>
  useFinds.setState((s) => {
    const { [id]: _, ...rest } = s.finds;
    return { finds: f ? { ...rest, [id]: f } : rest };
  });

export async function findJacks(id: string): Promise<boolean> {
  const d = useStudio.getState().devices.find((x) => x.id === id);
  if (!d || d.bay || useFinds.getState().finds[id]?.state === 'busy') return false;
  setFind(id, { state: 'busy', add: [], skip: {} });
  try {
    const r = await lookupSpec(d.maker.trim(), (d.model || d.name).trim(), CATEGORIES.find((c) => c.id === d.category)!.name);
    const now = useStudio.getState().devices.find((x) => x.id === id);
    if (!now) return (setFind(id, null), true);
    if (!r.found) return (setFind(id, { state: 'none', result: r, add: [], skip: {} }), true);
    setFind(id, { state: 'ready', result: r, add: mergePorts(now.ports, r.ports), skip: {} });
    return true;
  } catch (e) {
    setFind(id, { state: 'error', add: [], skip: {}, error: (e as Error).message });
    return false;
  }
}

export const toggleFound = (id: string, i: number) => {
  const f = useFinds.getState().finds[id];
  if (f) setFind(id, { ...f, skip: { ...f.skip, [i]: !f.skip[i] } });
};
export const dismissFind = (id: string) => setFind(id, null);

/** Add what was found and ticked. Jacks already on the card, their names and their cables are left as they are. */
export function acceptFind(id: string) {
  const f = useFinds.getState().finds[id];
  const d = useStudio.getState().devices.find((x) => x.id === id);
  setFind(id, null);
  if (!f?.result || f.state !== 'ready' || !d) return;
  const r = f.result;
  const empty = !d.midi.rx.length && !d.midi.tx.length;
  useStudio.getState().updateDevice(id, {
    ports: [...d.ports, ...toPorts(f.add.filter((_, i) => !f.skip[i]))],
    maker: d.maker || r.maker,
    model: d.model || r.model,
    midi: empty ? r.midi : d.midi,
    specSources: r.sources.length ? r.sources : d.specSources,
  });
}

/** Gear that has audio jacks only: the cards that came from an older file, or were typed in quickly. */
export const lacksMidi = (d: Device) => !d.bay && d.category !== 'instrument' && !d.ports.some((p) => p.kind === 'midi' || p.kind === 'usb');

export async function findJacksForAll() {
  if (useFinds.getState().all) return;
  const ids = useStudio.getState().devices.filter(lacksMidi).map((d) => d.id);
  useFinds.setState({ all: true });
  let failed = false;
  const worker = async () => {
    while (ids.length && !failed) if (!(await findJacks(ids.shift()!))) failed = true;
  };
  await Promise.all([worker(), worker()]);
  useFinds.setState({ all: false });
  const err = Object.values(useFinds.getState().finds).find((f) => f.state === 'error')?.error;
  useStudio.getState().say(failed && err ? err : 'Jacks found. Look them over, then accept.');
}
export function acceptAllFinds() {
  for (const [id, f] of Object.entries(useFinds.getState().finds)) if (f.state === 'ready') acceptFind(id);
}

export async function exportStudio() {
  const text = JSON.stringify(studioOf(useStudio.getState()), null, 1);
  const filename = `patchbay-${new Date().toISOString().slice(0, 10)}.json`;
  const { storage, say } = useStudio.getState();
  if (storage !== 'server') {
    // The hosted page cannot download by itself: Claude saves the file for it.
    const downloads = await use('downloads');
    if (downloads)
      try {
        await downloads.save({ filename, data: text });
        return say('Saved the studio as a file.');
      } catch (e) {
        if (codeOf(e) === 'declined') return;
      }
    navigator.clipboard?.writeText(text).then(
      () => say('Copied the studio as JSON.'),
      () => {},
    );
  }
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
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
