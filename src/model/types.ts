export type Category = 'patchbay' | 'mixer' | 'interface' | 'computer' | 'synth' | 'fx' | 'groovebox' | 'instrument' | 'controller' | 'hostbox';
export type PortKind = 'audio' | 'midi' | 'usb' | 'cv' | 'other';
export type PortDir = 'in' | 'out' | 'thru' | 'both';
export type NormalMode = 'normal' | 'half' | 'thru';

export interface Port {
  id: string;
  name: string;
  kind: PortKind;
  dir: PortDir;
  /** '1/4" TRS', 'DIN-5', 'USB-B'… */
  connector?: string;
}

export interface Firmware {
  installed?: string;
  latest?: string;
  url?: string;
  checkedAt?: string;
  note?: string;
  /** Whether this gear is included when checking for updates. Unset: decided by its kind. */
  watch?: boolean;
}

/** span: centre of the first jack to centre of the last, on the real bay. */
export interface LabelPrint {
  span: number;
  height: number;
  text: number;
  paper: 'a4' | 'letter';
}
export const DEFAULT_PRINT: LabelPrint = { span: 366, height: 7, text: 5.5, paper: 'a4' };
export const GRID_SIZE = 16;

export interface Device {
  id: string;
  category: Category;
  maker: string;
  model: string;
  name: string;
  x: number;
  y: number;
  /** Gear only. A patch bay's jacks are generated from `bay`. */
  ports: Port[];
  /** MIDI channels 1–16 the device listens on and sends on. */
  midi: { rx: number[]; tx: number[] };
  firmware: Firmware;
  notes?: string;
  specSources?: string[];
  /** Present when category is 'patchbay'. */
  bay?: {
    channels: number;
    /** One per channel. */
    normals: NormalMode[];
    /** A person's own label for a point, by port id; otherwise it is read from the rear wiring. */
    labels?: Record<string, string>;
    /** Drawn a quarter turn round, points running down, so labels read level. */
    rotated?: boolean;
    /** For printing label strips, in mm (text in pt). */
    print?: LabelPrint;
  };
}

export interface PortRef {
  device: string;
  port: string;
}

export interface Cable {
  id: string;
  from: PortRef;
  to: PortRef;
  kind: PortKind;
  /** Unset: the colour of its kind. */
  color?: string;
  label?: string;
}

/** How cards are drawn on the canvas. Sizes in px. */
export interface CardStyle {
  name: number;
  text: number;
  width: number;
  radius: number;
  row: number;
  jack: number;
  caps: boolean;
}
export const DEFAULT_CARD: CardStyle = { name: 15, text: 11, width: 256, radius: 14, row: 20, jack: 10, caps: true };

export interface Studio {
  version: 1;
  devices: Device[];
  cables: Cable[];
  card?: CardStyle;
}

export const CATEGORIES: { id: Category; name: string; plural: string }[] = [
  { id: 'patchbay', name: 'Patch bay', plural: 'Patch bays' },
  { id: 'mixer', name: 'Mixer', plural: 'Mixers' },
  { id: 'interface', name: 'Audio interface', plural: 'Audio interfaces' },
  { id: 'computer', name: 'Computer', plural: 'Computers' },
  { id: 'synth', name: 'Synth', plural: 'Synths' },
  { id: 'fx', name: 'FX', plural: 'FX' },
  { id: 'groovebox', name: 'Groovebox', plural: 'Grooveboxes' },
  { id: 'instrument', name: 'Instrument', plural: 'Instruments' },
  { id: 'controller', name: 'MIDI controller', plural: 'MIDI controllers' },
  { id: 'hostbox', name: 'MIDI host box', plural: 'MIDI host boxes' },
];

export const PORT_KINDS: PortKind[] = ['audio', 'midi', 'usb', 'cv', 'other'];
export const KIND_NAMES: Record<PortKind, string> = { audio: 'Audio', midi: 'MIDI', usb: 'USB', cv: 'CV', other: 'Other' };

export const key = (r: PortRef) => `${r.device}:${r.port}`;
export const uid = () => Math.random().toString(36).slice(2, 10);
export const emptyStudio = (): Studio => ({ version: 1, devices: [], cables: [] });
