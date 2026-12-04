import type { Cable, Category, Device, Port, Studio } from './types';
import { bayPortId } from './patchbay';
import { estimateSize, tidy } from './layout';

/** The file written by the earlier patch bay tool: gear, interfaces and bays of slots. */
interface OldGear {
  id: string;
  name: string;
  type?: string;
  outs?: string[];
  ins?: string[];
}
interface OldInterface {
  id: string;
  name: string;
  ins?: number;
  outs?: number;
}
interface OldSlot {
  row: number;
  col: number;
  conn: { gearId: string; port: string; dir?: string } | null;
}
interface OldFile {
  gear: OldGear[];
  interfaces?: OldInterface[];
  bays: { id: string; name: string; slots: OldSlot[] }[];
}

export function isLegacy(x: unknown): x is OldFile {
  const f = x as OldFile;
  return !!f && Array.isArray(f.gear) && Array.isArray(f.bays) && f.bays.every((b) => Array.isArray(b.slots));
}

const TYPES: Record<string, Category> = { synth: 'synth', fx: 'fx', drum: 'groovebox', instr: 'instrument', iface: 'interface', mixer: 'mixer', midi: 'controller' };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function fromLegacy(old: OldFile): Studio {
  const blank = { maker: '', model: '', x: 0, y: 0, midi: { rx: [], tx: [] }, firmware: {} };
  // The old name of each jack, to find it again from a bay slot.
  const jacks = new Map<string, { id: string; was: string; dir: 'in' | 'out' }[]>();
  const devices: Device[] = [];

  for (const g of old.gear) {
    const list: { id: string; was: string; dir: 'in' | 'out' }[] = [];
    const ports: Port[] = [];
    (g.outs ?? []).forEach((name, i) => {
      list.push({ id: `o${i + 1}`, was: name, dir: 'out' });
      ports.push({ id: `o${i + 1}`, name, kind: /\bcv\b/i.test(name) ? 'cv' : 'audio', dir: 'out' });
    });
    (g.ins ?? []).forEach((was, i) => {
      // Several inputs were typed as "L OUT": an input is an input.
      const name = was.replace(/\bOUT\b/i, 'IN');
      list.push({ id: `i${i + 1}`, was, dir: 'in' });
      ports.push({ id: `i${i + 1}`, name, kind: /\bcv\b/i.test(name) ? 'cv' : 'audio', dir: 'in' });
    });
    jacks.set(g.id, list);
    devices.push({ ...blank, id: g.id, category: TYPES[g.type ?? ''] ?? 'synth', name: g.name, ports });
  }
  for (const f of old.interfaces ?? []) {
    const list: { id: string; was: string; dir: 'in' | 'out' }[] = [];
    const ports: Port[] = [];
    for (let n = 1; n <= (f.ins ?? 0); n++) {
      list.push({ id: `in${n}`, was: `IN ${n}`, dir: 'in' });
      ports.push({ id: `in${n}`, name: `IN ${n}`, kind: 'audio', dir: 'in' });
    }
    for (let n = 1; n <= (f.outs ?? 0); n++) {
      list.push({ id: `out${n}`, was: `OUT ${n}`, dir: 'out' });
      ports.push({ id: `out${n}`, name: `OUT ${n}`, kind: 'audio', dir: 'out' });
    }
    jacks.set(f.id, list);
    devices.push({ ...blank, id: f.id, category: 'interface', name: f.name, ports });
  }

  const cables: Cable[] = [];
  const used = new Set<string>();
  for (const b of old.bays) {
    const channels = Math.max(4, ...b.slots.map((s) => s.col + 1));
    devices.push({ ...blank, id: b.id, category: 'patchbay', name: b.name, ports: [], bay: { channels, normals: Array.from({ length: channels }, () => 'half' as const) } });
    for (const s of b.slots) {
      if (!s.conn) continue;
      const list = jacks.get(s.conn.gearId) ?? [];
      const want = s.conn.dir === 'in' ? 'in' : 'out';
      const jack = list.find((j) => j.dir === want && same(j.was, s.conn!.port)) ?? list.find((j) => same(j.was, s.conn!.port));
      if (!jack || used.has(`${s.conn.gearId}:${jack.id}`)) continue;
      used.add(`${s.conn.gearId}:${jack.id}`);
      const gear = devices.find((d) => d.id === s.conn!.gearId)!;
      const kind = gear.ports.find((p) => p.id === jack.id)?.kind === 'cv' ? 'cv' : 'audio';
      cables.push({ id: `c-${b.id}-${s.row}-${s.col}`, from: { device: s.conn.gearId, port: jack.id }, to: { device: b.id, port: bayPortId(s.row === 0 ? 't' : 'b', 'r', s.col + 1) }, kind });
    }
  }

  const at = tidy(devices.map((d) => ({ id: d.id, category: d.category, ...estimateSize(d) })));
  return { version: 1, devices: devices.map((d) => ({ ...d, ...(at.get(d.id) ?? {}) })), cables };
}
