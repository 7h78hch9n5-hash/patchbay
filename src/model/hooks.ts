import { useStudio } from './store';
import { indexStudio, type Index } from './trace';
import type { Cable, Device } from './types';

let memo: { devices: Device[]; cables: Cable[]; ix: Index } | null = null;
/** The studio indexed for lookups, rebuilt only when it changes. */
export function getIndex(devices: Device[], cables: Cable[]): Index {
  if (!memo || memo.devices !== devices || memo.cables !== cables) memo = { devices, cables, ix: indexStudio({ devices, cables }) };
  return memo.ix;
}
export function useIndex(): Index {
  const devices = useStudio((s) => s.devices);
  const cables = useStudio((s) => s.cables);
  return getIndex(devices, cables);
}
