import type { Device, PortRef, Studio } from './types';
import { isBay, parseBayPort, bayPortId } from './patchbay';

type Side = 'L' | 'R';

/** "Output L" → stem "output", side L. A lone letter only counts after a space or mark, so "Filter" is not a right side. */
export function stereoSide(name: string): { stem: string; side: Side } | null {
  const m = /^(?:(.*?)[\s._\-/]+)?(l|r|left|right)$/i.exec(name.trim()) ?? /^(.*?)(left|right)$/i.exec(name.trim());
  if (m) return { stem: (m[1] ?? '').trim().toLowerCase(), side: m[2][0].toUpperCase() as Side };
  // Side first: "L OUT", "Left in".
  const lead = /^(l|r|left|right)[\s._\-/]+(.+)$/i.exec(name.trim());
  return lead ? { stem: lead[2].trim().toLowerCase(), side: lead[1][0].toUpperCase() as Side } : null;
}

/** The other half of a gear jack's stereo pair: same name but for L/R, same kind and direction. */
function gearMate(d: Device, portId: string): { port: string; side: Side } | null {
  const p = d.ports.find((x) => x.id === portId);
  const mine = p && stereoSide(p.name);
  if (!p || !mine) return null;
  const mate = d.ports.find((x) => {
    if (x.id === p.id || x.kind !== p.kind || x.dir !== p.dir) return false;
    const s = stereoSide(x.name);
    return !!s && s.stem === mine.stem && s.side !== mine.side;
  });
  return mate ? { port: mate.id, side: mine.side } : null;
}

/**
 * The cable that completes a stereo pair with a → b, if there is one.
 * Gear to gear: both jacks need a partner. Gear to bay: the partner lands on the neighbouring point,
 * the next one after an L, the one before after an R. Bay to bay is never paired.
 */
export function stereoMate(s: Pick<Studio, 'devices'>, a: PortRef, b: PortRef): { a: PortRef; b: PortRef; side: Side } | null {
  const da = s.devices.find((d) => d.id === a.device);
  const db = s.devices.find((d) => d.id === b.device);
  if (!da || !db) return null;
  const bayA = isBay(da);
  const bayB = isBay(db);
  if (bayA && bayB) return null;
  const neighbour = (d: Device, portId: string, side: Side): string | null => {
    const p = parseBayPort(portId);
    const n = p ? p.n + (side === 'L' ? 1 : -1) : 0;
    return p && n >= 1 && n <= d.bay!.channels ? bayPortId(p.row, p.side, n) : null;
  };
  if (bayA || bayB) {
    const [g, gRef, bayDev, bayRef] = bayA ? [db, b, da, a] : [da, a, db, b];
    const m = gearMate(g, gRef.port);
    const point = m && neighbour(bayDev, bayRef.port, m.side);
    if (!m || !point) return null;
    const ga = { device: g.id, port: m.port };
    const ba = { device: bayDev.id, port: point };
    const other: Side = m.side === 'L' ? 'R' : 'L';
    return bayA ? { a: ba, b: ga, side: other } : { a: ga, b: ba, side: other };
  }
  const ma = gearMate(da, a.port);
  const mb = gearMate(db, b.port);
  if (!ma || !mb) return null;
  return { a: { device: da.id, port: ma.port }, b: { device: db.id, port: mb.port }, side: ma.side === 'L' ? 'R' : 'L' };
}
