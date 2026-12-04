import type { Device, NormalMode, Port } from './types';

export type BayRow = 't' | 'b';
export type BaySide = 'f' | 'r';

/** A bay jack's id: row (top, bottom), side (front, rear), channel from 1. */
export const bayPortId = (row: BayRow, side: BaySide, n: number) => `${row}-${side}-${n}`;

export function parseBayPort(id: string): { row: BayRow; side: BaySide; n: number } | null {
  const m = /^([tb])-([fr])-(\d+)$/.exec(id);
  return m ? { row: m[1] as BayRow, side: m[2] as BaySide, n: Number(m[3]) } : null;
}

/** Every jack of a bay. Top row jacks are outputs of the bay's face, bottom row inputs, by convention only. */
export function bayPorts(channels: number): Port[] {
  const out: Port[] = [];
  for (const row of ['t', 'b'] as const)
    for (const side of ['f', 'r'] as const)
      for (let n = 1; n <= channels; n++)
        out.push({
          id: bayPortId(row, side, n),
          name: `${row === 't' ? 'Top' : 'Bottom'} ${n} ${side === 'f' ? 'front' : 'rear'}`,
          kind: 'audio',
          dir: 'both',
          connector: '1/4"',
        });
  return out;
}

export const isBay = (d: Device) => d.category === 'patchbay' && !!d.bay;

/** The jacks of any device: its own, or a bay's generated ones. */
export function portsOf(d: Device): Port[] {
  return isBay(d) ? bayPorts(d.bay!.channels) : d.ports;
}

export function findPort(d: Device, id: string): Port | undefined {
  if (isBay(d)) {
    const p = parseBayPort(id);
    if (!p || p.n < 1 || p.n > d.bay!.channels) return undefined;
    return bayPorts(d.bay!.channels).find((x) => x.id === id);
  }
  return d.ports.find((p) => p.id === id);
}

export const NORMAL_NAMES: Record<NormalMode, string> = { normal: 'Normalled', half: 'Half-normalled', thru: 'Thru' };
export const nextNormal = (m: NormalMode): NormalMode => (m === 'normal' ? 'half' : m === 'half' ? 'thru' : 'normal');

/** Short name for a bay point as printed on a bay: "12 top". */
export function pointName(id: string): string {
  const p = parseBayPort(id);
  if (!p) return id;
  return `${p.n} ${p.row === 't' ? 'top' : 'bottom'}${p.side === 'r' ? ' rear' : ''}`;
}
