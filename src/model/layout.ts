import type { Category, Device } from './types';
import { GRID_SIZE } from './types';

export interface Box {
  id: string;
  category: Category;
  w: number;
  h: number;
}

/** Left to right: what plays the gear, what makes sound, the bays, what treats sound, where it all ends up. */
const GROUPS: Category[][] = [
  ['controller', 'computer', 'hostbox'],
  ['synth', 'groovebox', 'instrument'],
  ['patchbay'],
  ['fx'],
  ['mixer', 'interface'],
];
const GAP_Y = 32;
const GAP_X = 48;
const GROUP_GAP = 112;
const up = (v: number) => Math.ceil(v / GRID_SIZE) * GRID_SIZE;

/** A rough size for a card that has not been drawn yet. */
export function estimateSize(d: Device, cardWidth = 256, row = 20): { w: number; h: number } {
  if (d.bay) return d.bay.rotated ? { w: 368, h: 80 + d.bay.channels * 24 + 32 } : { w: 44 + d.bay.channels * 24 + Math.floor((d.bay.channels - 1) / 8) * 8, h: 336 };
  let h = 62;
  for (const kind of ['audio', 'midi', 'usb', 'cv', 'other']) {
    const ps = d.ports.filter((p) => p.kind === kind);
    if (!ps.length) continue;
    const ins = ps.filter((p) => p.dir === 'in' || p.dir === 'both').length;
    h += 11 + Math.max(ins, ps.length - ins) * row;
  }
  return { w: cardWidth, h: d.ports.length ? h : h + 30 };
}

/**
 * Arrange cards in groups of columns, on the grid, with no two touching.
 * A group's columns are as tall as the tallest thing on the canvas wants, at least `minHeight`.
 */
export function tidy(boxes: Box[], minHeight = 900): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const limit = Math.max(minHeight, ...boxes.map((b) => b.h));
  let x = 0;
  for (const cats of GROUPS) {
    const group = cats.flatMap((c) => boxes.filter((b) => b.category === c));
    if (!group.length) continue;
    let y = 0;
    let colW = 0;
    for (const b of group) {
      if (y > 0 && y + b.h > limit) {
        x += up(colW) + GAP_X;
        y = 0;
        colW = 0;
      }
      out.set(b.id, { x, y });
      y = up(y + b.h + GAP_Y);
      colW = Math.max(colW, b.w);
    }
    x += up(colW) + GROUP_GAP;
  }
  return out;
}
