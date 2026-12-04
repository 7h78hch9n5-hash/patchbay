import type { Cable, Device, Port, PortKind, PortRef, Studio } from './types';
import { key } from './types';
import { findPort, isBay } from './patchbay';

export type Verdict = { ok: true; kind: PortKind } | { ok: false; why: string };

const sends = (p: Port) => p.dir === 'out' || p.dir === 'thru';

/** May a cable run between these two jacks? Says why not in words fit to show a person. */
export function canConnect(s: Pick<Studio, 'devices' | 'cables'>, a: PortRef, b: PortRef, ignoreCable?: string): Verdict {
  if (key(a) === key(b)) return { ok: false, why: 'A cable needs two jacks.' };
  const da = s.devices.find((d) => d.id === a.device);
  const db = s.devices.find((d) => d.id === b.device);
  const pa = da && findPort(da, a.port);
  const pb = db && findPort(db, b.port);
  if (!da || !db || !pa || !pb) return { ok: false, why: 'That jack no longer exists.' };

  const bayA = isBay(da);
  const bayB = isBay(db);
  // A bay's jacks carry whatever is wired to them: audio or CV.
  const fitsBay = (k: PortKind) => k === 'audio' || k === 'cv' || k === 'other';
  let kind: PortKind;
  if (bayA && bayB) kind = 'audio';
  else if (bayA || bayB) {
    const gear = bayA ? pb : pa;
    if (!fitsBay(gear.kind)) return { ok: false, why: `A patch bay carries audio and CV, not ${gear.kind.toUpperCase()}.` };
    kind = gear.kind === 'other' ? 'audio' : gear.kind;
  } else {
    if (pa.kind !== pb.kind && pa.kind !== 'other' && pb.kind !== 'other')
      return { ok: false, why: `${pa.kind.toUpperCase()} does not plug into ${pb.kind.toUpperCase()}.` };
    kind = pa.kind === 'other' ? pb.kind : pa.kind;
    if (pa.dir !== 'both' && pb.dir !== 'both') {
      if (sends(pa) && sends(pb)) return { ok: false, why: 'Both of those are outputs.' };
      if (!sends(pa) && !sends(pb)) return { ok: false, why: 'Both of those are inputs.' };
    }
  }
  // A computer's USB jack stands for all its ports and hubs: it takes any number of cables.
  const many = (d: Device, p: Port) => d.category === 'computer' && p.kind === 'usb';
  const single = [...(many(da, pa) ? [] : [key(a)]), ...(many(db, pb) ? [] : [key(b)])];
  for (const c of s.cables) {
    if (c.id === ignoreCable) continue;
    if ((key(c.from) === key(a) && key(c.to) === key(b)) || (key(c.from) === key(b) && key(c.to) === key(a))) return { ok: false, why: 'Those two are already joined.' };
    for (const end of [c.from, c.to])
      if (single.includes(key(end))) return { ok: false, why: 'That jack already has a cable in it.' };
  }
  return { ok: true, kind };
}

/** Fixed wiring runs to the back of a bay; everything else is a patch cable. */
export function isFixed(c: Cable): boolean {
  return /^[tb]-r-\d+$/.test(c.from.port) || /^[tb]-r-\d+$/.test(c.to.port);
}

/** Drops cables whose jacks are gone (a device removed, a port deleted, a bay made smaller). */
export function pruneCables(devices: Device[], cables: Cable[]): Cable[] {
  const byId = new Map(devices.map((d) => [d.id, d]));
  const has = (r: PortRef) => {
    const d = byId.get(r.device);
    return !!d && !!findPort(d, r.port);
  };
  return cables.filter((c) => has(c.from) && has(c.to));
}
