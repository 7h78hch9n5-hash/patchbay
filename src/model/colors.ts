import type { Cable, Category, PortKind } from './types';

/** The ten Confluence pastels (ctl-tint-1 … 10). */
export const TINTS = ['#a3d2e3', '#c4b5ea', '#f0a8a0', '#dccb9f', '#f0d88e', '#abb9e6', '#e6b3c6', '#9fd8b8', '#9fc5e8', '#cdb89a'];

export const CATEGORY_TINT: Record<Category, string> = {
  patchbay: '#cdb89a',
  mixer: '#9fc5e8',
  interface: '#c4b5ea',
  computer: '#a3d2e3',
  synth: '#f0a8a0',
  fx: '#abb9e6',
  groovebox: '#f0d88e',
  instrument: '#9fd8b8',
  controller: '#e6b3c6',
  hostbox: '#dccb9f',
};

export const KIND_TINT: Record<PortKind, string> = {
  audio: '#a3d2e3',
  midi: '#c4b5ea',
  usb: '#dccb9f',
  cv: '#9fd8b8',
  other: '#969696',
};

export const cableColor = (c: Pick<Cable, 'color' | 'kind'>) => c.color ?? KIND_TINT[c.kind];
