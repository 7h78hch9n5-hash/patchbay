import type { Cable, Device, PortRef, Studio } from './types';
import { key } from './types';
import { bayPortId, isBay, parseBayPort, findPort } from './patchbay';

export interface Trace {
  /** `device:port` of every jack on the path. */
  ports: Set<string>;
  cables: Set<string>;
  /** The jacks on the path that belong to gear, not to a bay: where the signal really starts and ends. */
  ends: PortRef[];
}

interface Index {
  devices: Map<string, Device>;
  /** Cables by the jack they plug into. */
  byPort: Map<string, Cable[]>;
}

export function indexStudio(s: Pick<Studio, 'devices' | 'cables'>): Index {
  const devices = new Map(s.devices.map((d) => [d.id, d]));
  const byPort = new Map<string, Cable[]>();
  for (const c of s.cables)
    for (const end of [c.from, c.to]) {
      const k = key(end);
      const list = byPort.get(k);
      if (list) list.push(c);
      else byPort.set(k, [c]);
    }
  return { devices, byPort };
}

const plugged = (ix: Index, device: string, port: string) => (ix.byPort.get(`${device}:${port}`)?.length ?? 0) > 0;

/**
 * Is channel n's top rear jack joined to its bottom rear jack right now?
 * Normalled: until a plug goes in either front jack. Half-normalled: until a plug goes in the bottom front jack
 * (the top front jack only listens in). Thru: never.
 */
export function normalHolds(ix: Index, bay: Device, n: number): boolean {
  const mode = bay.bay?.normals[n - 1] ?? 'thru';
  if (mode === 'thru') return false;
  const bottom = plugged(ix, bay.id, bayPortId('b', 'f', n));
  if (mode === 'half') return !bottom;
  return !bottom && !plugged(ix, bay.id, bayPortId('t', 'f', n));
}

/** The jacks a bay joins to this one inside its case. */
function insideBay(ix: Index, bay: Device, port: string): string[] {
  const p = parseBayPort(port);
  if (!p) return [];
  const out = [bayPortId(p.row, p.side === 'f' ? 'r' : 'f', p.n)];
  if (normalHolds(ix, bay, p.n)) {
    const other = p.row === 't' ? 'b' : 't';
    out.push(bayPortId(other, 'r', p.n), bayPortId(other, 'f', p.n));
  }
  return out;
}

/** Everything electrically joined to a jack: along cables and through bays, stopping at gear. */
export function trace(s: Pick<Studio, 'devices' | 'cables'>, start: PortRef, ix = indexStudio(s)): Trace {
  const ports = new Set<string>();
  const cables = new Set<string>();
  const ends: PortRef[] = [];
  const queue: PortRef[] = [start];
  while (queue.length) {
    const at = queue.pop()!;
    const k = key(at);
    if (ports.has(k)) continue;
    const dev = ix.devices.get(at.device);
    if (!dev || !findPort(dev, at.port)) continue;
    ports.add(k);
    for (const c of ix.byPort.get(k) ?? []) {
      cables.add(c.id);
      queue.push(key(c.from) === k ? c.to : c.from);
    }
    if (isBay(dev)) for (const p of insideBay(ix, dev, at.port)) queue.push({ device: dev.id, port: p });
    else ends.push(at);
  }
  return { ports, cables, ends };
}

export function traceCable(s: Pick<Studio, 'devices' | 'cables'>, cable: Cable): Trace {
  return trace(s, cable.from);
}

/** "Minilogue · Out L" for a jack. */
export function describe(ix: Index, ref: PortRef): string {
  const d = ix.devices.get(ref.device);
  if (!d) return '';
  const p = findPort(d, ref.port);
  return `${d.name} · ${p?.name ?? ref.port}`;
}

/** What a bay point should be called: a person's own label, else whatever its rear jack is wired to. */
export function pointLabel(ix: Index, bay: Device, row: 't' | 'b', n: number): string {
  const own = bay.bay?.labels?.[bayPortId(row, 'f', n)];
  if (own) return own;
  const rear = { device: bay.id, port: bayPortId(row, 'r', n) };
  const c = ix.byPort.get(key(rear))?.[0];
  if (!c) return '';
  const other = key(c.from) === key(rear) ? c.to : c.from;
  const d = ix.devices.get(other.device);
  if (!d) return '';
  return `${d.name} ${findPort(d, other.port)?.name ?? ''}`.trim();
}

/** The gear and jack wired to the rear of a bay point, apart, for a label. A person's own label comes back as the device. */
export function pointParts(ix: Index, bay: Device, row: 't' | 'b', n: number): { device: string; port: string } | null {
  const own = bay.bay?.labels?.[bayPortId(row, 'f', n)];
  if (own) return { device: own, port: '' };
  const rear = { device: bay.id, port: bayPortId(row, 'r', n) };
  const c = ix.byPort.get(key(rear))?.[0];
  if (!c) return null;
  const other = key(c.from) === key(rear) ? c.to : c.from;
  const d = ix.devices.get(other.device);
  return d ? { device: d.name, port: findPort(d, other.port)?.name ?? '' } : null;
}

/** The jack at the other end of the cable in this jack, if any. */
export function otherEnd(ix: Index, ref: PortRef): PortRef | null {
  const c = ix.byPort.get(key(ref))?.[0];
  if (!c) return null;
  return key(c.from) === key(ref) ? c.to : c.from;
}
export type { Index };
