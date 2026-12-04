import type { Device, Studio } from './types';
import { findPort } from './patchbay';

export interface ChannelRow {
  channel: number;
  rx: Device[];
  tx: Device[];
  /** More than one device listens here: they will all play the same notes. */
  shared: boolean;
}

export function channelTable(devices: Device[]): ChannelRow[] {
  return Array.from({ length: 16 }, (_, i) => {
    const channel = i + 1;
    const rx = devices.filter((d) => d.midi.rx.includes(channel));
    const tx = devices.filter((d) => d.midi.tx.includes(channel));
    return { channel, rx, tx, shared: rx.length > 1 };
  });
}

export interface MidiLink {
  cable: string;
  from: { device: Device; port: string };
  to: { device: Device; port: string };
}

/** Each MIDI cable as sender → receiver, whichever way round it was drawn. */
export function midiLinks(s: Pick<Studio, 'devices' | 'cables'>): MidiLink[] {
  const byId = new Map(s.devices.map((d) => [d.id, d]));
  const out: MidiLink[] = [];
  for (const c of s.cables) {
    if (c.kind !== 'midi' && c.kind !== 'usb') continue;
    const da = byId.get(c.from.device);
    const db = byId.get(c.to.device);
    const pa = da && findPort(da, c.from.port);
    const pb = db && findPort(db, c.to.port);
    if (!da || !db || !pa || !pb) continue;
    const aSends = pa.dir === 'out' || pa.dir === 'thru' || (pa.dir === 'both' && pb.dir === 'in');
    const [fd, fp, td, tp] = aSends ? [da, pa, db, pb] : [db, pb, da, pa];
    out.push({ cable: c.id, from: { device: fd, port: fp.name }, to: { device: td, port: tp.name } });
  }
  return out;
}

/** MIDI chains from each device nothing feeds: "Keystep → Minilogue → Digitakt". */
export function midiChains(s: Pick<Studio, 'devices' | 'cables'>): Device[][] {
  const links = midiLinks(s);
  const next = new Map<string, Device[]>();
  const fed = new Set<string>();
  for (const l of links) {
    const list = next.get(l.from.device.id) ?? [];
    if (!list.includes(l.to.device)) list.push(l.to.device);
    next.set(l.from.device.id, list);
    fed.add(l.to.device.id);
  }
  const chains: Device[][] = [];
  const walk = (path: Device[]) => {
    const last = path[path.length - 1];
    const outs = (next.get(last.id) ?? []).filter((d) => !path.includes(d));
    if (!outs.length) chains.push(path);
    else for (const d of outs) walk([...path, d]);
  };
  const heads = [...next.keys()].filter((id) => !fed.has(id));
  // A ring has no head: start anywhere in it.
  const starts = heads.length ? heads : [...next.keys()].slice(0, 1);
  for (const id of starts) {
    const d = s.devices.find((x) => x.id === id);
    if (d) walk([d]);
  }
  return chains;
}
