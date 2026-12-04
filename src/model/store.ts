import { create } from 'zustand';
import type { Cable, CardStyle, Category, Device, Firmware, NormalMode, Port, PortKind, PortRef, Studio } from './types';
import { DEFAULT_CARD, emptyStudio, uid } from './types';
import { canConnect, pruneCables } from './validate';
import { indexStudio, trace, type Trace } from './trace';
import { nextNormal } from './patchbay';
import { stereoMate } from './stereo';

export const GRID = 16;
/** Under 820px the panel is a bottom sheet and starts closed. */
export const narrow = () => typeof window !== 'undefined' && window.innerWidth < 820;
export const snap = (v: number) => Math.round(v / GRID) * GRID;

export type Section = 'inspector' | 'add' | 'gear' | 'midi' | 'patch' | 'firmware' | 'search' | 'style';
export type Storage = 'server' | 'cloud' | 'browser';
export type Selection = { type: 'device' | 'cable'; id: string } | null;
export type Layers = Record<PortKind, boolean> & { fixed: boolean };

interface Snapshot {
  devices: Device[];
  cables: Cable[];
  card: CardStyle;
}

interface State extends Studio {
  card: CardStyle;
  loaded: boolean;
  /** 'server' on the computer; 'cloud' when the hosted page keeps it with itself; 'browser' when only localStorage is left. */
  storage: Storage;
  /** 'memory': nowhere to keep it (no server and no browser storage); it lasts until the page closes. */
  saveState: 'saved' | 'saving' | 'error' | 'memory';
  selection: Selection;
  hover: PortRef | null;
  trace: Trace | null;
  layers: Layers;
  section: Section;
  sheetOpen: boolean;
  /** A device to bring into view; the canvas clears it. */
  flyTo: string | null;
  /** The bay whose label sheet is open. */
  printing: string | null;
  toast: string | null;
  past: Snapshot[];
  future: Snapshot[];

  load(studio: Studio, storage: Storage): void;
  setFirmware(patches: { id: string; firmware: Firmware }[]): void;
  replace(studio: Studio): void;
  addDevice(d: Omit<Device, 'id' | 'x' | 'y'> & { x?: number; y?: number }): string;
  updateDevice(id: string, patch: Partial<Device>, coalesce?: string): void;
  moveDevices(moves: { id: string; x: number; y: number }[]): void;
  removeDevices(ids: string[]): void;
  duplicateDevice(id: string): void;
  setPorts(id: string, ports: Port[], coalesce?: string): void;
  setBayChannels(id: string, channels: number): void;
  cycleNormal(id: string, channel: number): void;
  setNormal(id: string, channel: number, mode: NormalMode): void;
  connect(a: PortRef, b: PortRef): boolean;
  updateCable(id: string, patch: Partial<Cable>, coalesce?: string): void;
  removeCables(ids: string[]): void;
  setCard(patch: Partial<CardStyle> | null): void;
  select(sel: Selection): void;
  setHover(ref: PortRef | null): void;
  toggleLayer(k: keyof Layers): void;
  setSection(s: Section): void;
  setSheetOpen(open: boolean): void;
  fly(id: string | null): void;
  setPrinting(id: string | null): void;
  say(text: string | null): void;
  undo(): void;
  redo(): void;
}

const MAX_HISTORY = 100;
let lastCoalesce: { key: string; at: number } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStudio = create<State>((set, get) => {
  /** Every change to the studio goes through here so it can be undone. */
  const change = (fn: (s: Snapshot) => Snapshot | null, coalesce?: string) => {
    const s = get();
    const before: Snapshot = { devices: s.devices, cables: s.cables, card: s.card };
    const after = fn(before);
    if (!after) return false;
    const now = Date.now();
    const joins = !!coalesce && lastCoalesce?.key === coalesce && now - lastCoalesce.at < 1500;
    lastCoalesce = coalesce ? { key: coalesce, at: now } : null;
    const next = { ...after, cables: pruneCables(after.devices, after.cables) };
    set({
      ...next,
      past: joins ? s.past : [...s.past, before].slice(-MAX_HISTORY),
      future: [],
      trace: retrace(next, get().hover, get().selection),
    });
    return true;
  };

  const retrace = (s: Snapshot, hover: PortRef | null, sel: Selection): Trace | null => {
    if (hover) return trace(s, hover);
    if (sel?.type === 'cable') {
      const c = s.cables.find((x) => x.id === sel.id);
      if (c) return trace(s, c.from);
    }
    return null;
  };

  return {
    ...emptyStudio(),
    card: DEFAULT_CARD,
    loaded: false,
    storage: 'server',
    saveState: 'saved',
    selection: null,
    hover: null,
    trace: null,
    layers: { audio: true, midi: true, usb: true, cv: true, other: true, fixed: true },
    section: 'gear',
    sheetOpen: !narrow(),
    flyTo: null,
    printing: null,
    toast: null,
    past: [],
    future: [],

    load: (studio, storage) => set({ card: { ...DEFAULT_CARD, ...studio.card }, devices: studio.devices, cables: pruneCables(studio.devices, studio.cables), loaded: true, storage, past: [], future: [] }),
    replace: (studio) => {
      change((b) => ({ devices: studio.devices, cables: studio.cables, card: studio.card ? { ...DEFAULT_CARD, ...studio.card } : b.card }));
      set({ selection: null });
    },

    addDevice: (d) => {
      const id = uid();
      const s = get();
      // Below everything already there, so a new block never lands on top of another.
      const y = d.y ?? snap(Math.max(0, ...s.devices.map((x) => x.y + 220)));
      change((b) => ({ ...b, devices: [...b.devices, { ...d, id, x: snap(d.x ?? 0), y }] }));
      set({ selection: { type: 'device', id }, flyTo: id, section: 'inspector' });
      return id;
    },
    updateDevice: (id, patch, coalesce) => {
      change((b) => ({ ...b, devices: b.devices.map((d) => (d.id === id ? { ...d, ...patch } : d)) }), coalesce && `${id}:${coalesce}`);
    },
    setFirmware: (patches) => {
      const by = new Map(patches.map((p) => [p.id, p.firmware]));
      if (by.size) change((b) => ({ ...b, devices: b.devices.map((d) => (by.has(d.id) ? { ...d, firmware: by.get(d.id)! } : d)) }));
    },
    moveDevices: (moves) => {
      const by = new Map(moves.map((m) => [m.id, m]));
      const s = get();
      if (!moves.some((m) => s.devices.some((d) => d.id === m.id && (d.x !== m.x || d.y !== m.y)))) return;
      change((b) => ({ ...b, devices: b.devices.map((d) => (by.has(d.id) ? { ...d, x: by.get(d.id)!.x, y: by.get(d.id)!.y } : d)) }));
    },
    removeDevices: (ids) => {
      if (!ids.length) return;
      change((b) => ({ ...b, devices: b.devices.filter((d) => !ids.includes(d.id)) }));
      const sel = get().selection;
      if (sel?.type === 'device' && ids.includes(sel.id)) set({ selection: null });
    },
    duplicateDevice: (id) => {
      const d = get().devices.find((x) => x.id === id);
      if (!d) return;
      const { id: _, ...rest } = d;
      get().addDevice({ ...rest, name: `${d.name} copy`, x: d.x + GRID * 2, y: d.y + GRID * 2 });
    },
    setPorts: (id, ports, coalesce) => get().updateDevice(id, { ports }, coalesce),
    setBayChannels: (id, channels) => {
      change((b) => ({
        ...b,
        devices: b.devices.map((d) => {
          if (d.id !== id || !d.bay) return d;
          const normals = Array.from({ length: channels }, (_, i) => d.bay!.normals[i] ?? d.bay!.normals[0] ?? 'half');
          return { ...d, bay: { ...d.bay, channels, normals } };
        }),
      }));
    },
    cycleNormal: (id, channel) => {
      const d = get().devices.find((x) => x.id === id);
      if (d?.bay) get().setNormal(id, channel, nextNormal(d.bay.normals[channel - 1] ?? 'thru'));
    },
    setNormal: (id, channel, mode) => {
      change((b) => ({
        ...b,
        devices: b.devices.map((d) =>
          d.id === id && d.bay ? { ...d, bay: { ...d.bay, normals: d.bay.normals.map((m, i) => (i === channel - 1 ? mode : m)) } } : d,
        ),
      }));
    },

    connect: (a, b) => {
      const verdict = canConnect(get(), a, b);
      if (!verdict.ok) {
        get().say(verdict.why);
        return false;
      }
      const first: Cable = { id: uid(), from: a, to: b, kind: verdict.kind };
      // An L or R brings its other half along, when that jack is there and free.
      const mate = stereoMate(get(), a, b);
      const withFirst = { devices: get().devices, cables: [...get().cables, first] };
      const pair = mate && canConnect(withFirst, mate.a, mate.b).ok ? mate : null;
      const added = pair ? [first, { id: uid(), from: pair.a, to: pair.b, kind: verdict.kind }] : [first];
      change((s) => ({ ...s, cables: [...s.cables, ...added] }));
      if (pair) get().say(`Paired the ${pair.side} side too`);
      return true;
    },
    updateCable: (id, patch, coalesce) => {
      change((b) => ({ ...b, cables: b.cables.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), coalesce && `${id}:${coalesce}`);
    },
    removeCables: (ids) => {
      if (!ids.length) return;
      change((b) => ({ ...b, cables: b.cables.filter((c) => !ids.includes(c.id)) }));
      const sel = get().selection;
      if (sel?.type === 'cable' && ids.includes(sel.id)) set({ selection: null });
    },

    // null puts every setting back.
    setCard: (patch) => {
      change((b) => ({ ...b, card: patch ? { ...b.card, ...patch } : DEFAULT_CARD }), 'card');
    },

    select: (selection) => {
      const s = get();
      if (s.selection?.id === selection?.id && s.selection?.type === selection?.type) return;
      set({ selection, trace: retrace(s, s.hover, selection), ...(selection ? { section: 'inspector' as const, ...(narrow() ? {} : { sheetOpen: true }) } : {}) });
    },
    setHover: (hover) => {
      const s = get();
      if (s.hover?.device === hover?.device && s.hover?.port === hover?.port) return;
      set({ hover, trace: retrace(s, hover, s.selection) });
    },
    toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
    setSection: (section) => set({ section, sheetOpen: true }),
    setSheetOpen: (sheetOpen) => set({ sheetOpen }),
    fly: (flyTo) => set({ flyTo }),
    setPrinting: (printing) => set({ printing }),
    say: (toast) => {
      clearTimeout(toastTimer);
      set({ toast });
      if (toast) toastTimer = setTimeout(() => set({ toast: null }), 3200);
    },

    undo: () => {
      const s = get();
      const prev = s.past[s.past.length - 1];
      if (!prev) return;
      lastCoalesce = null;
      set({ ...prev, past: s.past.slice(0, -1), future: [{ devices: s.devices, cables: s.cables, card: s.card }, ...s.future], trace: null, hover: null });
    },
    redo: () => {
      const s = get();
      const next = s.future[0];
      if (!next) return;
      lastCoalesce = null;
      set({ ...next, future: s.future.slice(1), past: [...s.past, { devices: s.devices, cables: s.cables, card: s.card }], trace: null, hover: null });
    },
  };
});

export const studioOf = (s: Studio): Studio => ({ version: 1, devices: s.devices, cables: s.cables, card: s.card });

export function newDevice(category: Category, maker: string, model: string, ports: Port[] = []): Omit<Device, 'id' | 'x' | 'y'> {
  return { category, maker, model, name: model || maker || 'New gear', ports, midi: { rx: [], tx: [] }, firmware: {} };
}

export function newBay(name: string, channels: number, mode: NormalMode): Omit<Device, 'id' | 'x' | 'y'> {
  return {
    category: 'patchbay',
    maker: '',
    model: '',
    name: name || 'Patch bay',
    ports: [],
    midi: { rx: [], tx: [] },
    firmware: {},
    bay: { channels, normals: Array.from({ length: channels }, () => mode) },
  };
}

export { indexStudio };
