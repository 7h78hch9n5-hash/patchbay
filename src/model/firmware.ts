import type { Device, Firmware } from './types';

export type FirmwareState = 'unknown' | 'current' | 'update' | 'check';

/** "v1.32b" → [1, 32]. Null when there is no number to compare. */
export function parseVersion(v: string | undefined): number[] | null {
  if (!v) return null;
  const m = v.match(/\d+(?:\.\d+)*/);
  return m ? m[0].split('.').map(Number) : null;
}

export function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * unknown: never checked. check: a latest version is known but cannot be compared with what is installed
 * (nothing recorded, or no number in one of them), so a person has to look. Never "current" on a guess.
 */
export function firmwareState(f: Firmware): FirmwareState {
  if (!f.latest) return 'unknown';
  const have = parseVersion(f.installed);
  const latest = parseVersion(f.latest);
  if (!have || !latest) return 'check';
  // Letters after the number ("1.2b" against "1.2") cannot be ordered safely.
  if (compareVersions(have, latest) === 0 && f.installed!.trim().replace(/^v/i, '') !== f.latest.trim().replace(/^v/i, '')) return 'check';
  return compareVersions(have, latest) < 0 ? 'update' : 'current';
}

export const FIRMWARE_WORDS: Record<FirmwareState, string> = {
  unknown: 'Not checked',
  current: 'Up to date',
  update: 'Update available',
  check: 'Check by hand',
};

/** Is this gear included when checking for updates? Its own setting, else by kind: things without firmware are left out. */
export function watched(d: Pick<Device, 'category' | 'firmware'>): boolean {
  if (d.category === 'patchbay') return false;
  return d.firmware.watch ?? (d.category !== 'instrument' && d.category !== 'computer');
}
/** A newer version is known for gear that is being watched. */
export const needsUpdate = (d: Pick<Device, 'category' | 'firmware'>) => watched(d) && firmwareState(d.firmware) === 'update';
