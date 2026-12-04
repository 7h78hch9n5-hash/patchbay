import { z } from 'zod';

const https = (u: string) => /^https:\/\/[^\s]+$/.test(u);

/** What the model is asked to return for a piece of gear. Kept flat and required so it works as a strict output format. */
export const LookupAnswer = z.object({
  found: z.boolean().describe('false when no trustworthy spec for this exact model was found'),
  maker: z.string().describe("The maker's name as they write it"),
  model: z.string().describe("The model's name as the maker writes it"),
  ports: z.array(
    z.object({
      name: z.string().describe('As printed on the unit: "Output L", "MIDI In", "Sync Out"'),
      kind: z.enum(['audio', 'midi', 'usb', 'cv', 'other']),
      dir: z.enum(['in', 'out', 'thru', 'both']),
      connector: z.string().describe('e.g. 1/4" TS, 1/4" TRS, 3.5 mm, XLR, DIN-5, USB-B, USB-C; empty if unknown'),
    }),
  ),
  midiRx: z.array(z.number()).describe('Factory-default MIDI receive channels, 1-16; empty if unknown or not a MIDI device'),
  midiTx: z.array(z.number()).describe('Factory-default MIDI transmit channels, 1-16; empty if unknown'),
  note: z.string().describe('One short sentence on anything uncertain; empty if nothing'),
  sources: z.array(z.string()).describe('URLs of the pages the answer was read from'),
});
export type LookupAnswer = z.infer<typeof LookupAnswer>;

export const FirmwareAnswer = z.object({
  found: z.boolean().describe('false when this device has no user-updatable firmware, or no version could be confirmed'),
  latest: z.string().describe('The newest released firmware / OS version, as the maker writes it; empty if not found'),
  url: z.string().describe("The maker's download or release-notes page; empty if not found"),
  releasedAt: z.string().describe('Release date as YYYY-MM-DD if stated, else empty'),
  note: z.string().describe('One short sentence: what is uncertain, or why nothing was found; empty if nothing'),
  sources: z.array(z.string()),
});
export type FirmwareAnswer = z.infer<typeof FirmwareAnswer>;

const text = (s: string, max: number) => s.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max);
const channels = (list: number[]) => [...new Set(list.filter((n) => Number.isInteger(n) && n >= 1 && n <= 16))].sort((a, b) => a - b);

/** What the server hands the browser: the answer cut down to plain, bounded values. Web text is data, never markup or instructions. */
export function cleanLookup(a: LookupAnswer) {
  return {
    found: a.found && a.ports.length > 0,
    maker: text(a.maker, 80),
    model: text(a.model, 80),
    ports: a.ports.slice(0, 96).map((p) => ({ name: text(p.name, 60), kind: p.kind, dir: p.dir, connector: text(p.connector, 40) || undefined })),
    midi: { rx: channels(a.midiRx), tx: channels(a.midiTx) },
    note: text(a.note, 300) || undefined,
    sources: a.sources.filter(https).slice(0, 8),
  };
}
export type LookupResult = ReturnType<typeof cleanLookup>;

export function cleanFirmware(a: FirmwareAnswer) {
  const latest = text(a.latest, 40);
  return {
    found: a.found && !!latest,
    latest: latest || undefined,
    url: https(a.url) ? a.url : undefined,
    releasedAt: /^\d{4}-\d{2}-\d{2}$/.test(a.releasedAt) ? a.releasedAt : undefined,
    note: text(a.note, 300) || undefined,
    sources: a.sources.filter(https).slice(0, 8),
  };
}
export type FirmwareResult = ReturnType<typeof cleanFirmware>;

export const LookupRequest = z.object({ maker: z.string().trim().max(80), model: z.string().trim().min(1).max(80), category: z.string().max(20).optional() });
export const FirmwareRequest = z.object({ maker: z.string().trim().max(80), model: z.string().trim().min(1).max(80) });

const Port = z.object({ id: z.string(), name: z.string(), kind: z.enum(['audio', 'midi', 'usb', 'cv', 'other']), dir: z.enum(['in', 'out', 'thru', 'both']), connector: z.string().optional() });
const Ref = z.object({ device: z.string(), port: z.string() });
/** The studio file. Unknown keys are dropped, so a bad save cannot grow the file with junk. */
export const StudioFile = z.object({
  version: z.literal(1),
  devices: z.array(
    z.object({
      id: z.string(),
      category: z.enum(['patchbay', 'mixer', 'interface', 'computer', 'synth', 'fx', 'groovebox', 'instrument', 'controller', 'hostbox']),
      maker: z.string(),
      model: z.string(),
      name: z.string(),
      x: z.number(),
      y: z.number(),
      ports: z.array(Port),
      midi: z.object({ rx: z.array(z.number()), tx: z.array(z.number()) }),
      firmware: z.object({ installed: z.string().optional(), latest: z.string().optional(), url: z.string().optional(), checkedAt: z.string().optional(), note: z.string().optional(), watch: z.boolean().optional() }),
      notes: z.string().optional(),
      specSources: z.array(z.string()).optional(),
      bay: z.object({ channels: z.number().int().min(1).max(96), normals: z.array(z.enum(['normal', 'half', 'thru'])), labels: z.record(z.string(), z.string()).optional(), rotated: z.boolean().optional(), print: z.object({ span: z.number().min(50).max(1000), height: z.number().min(3).max(40), text: z.number().min(3).max(20), paper: z.enum(['a4', 'letter']) }).optional() }).optional(),
    }),
  ),
  cables: z.array(z.object({ id: z.string(), from: Ref, to: Ref, kind: z.enum(['audio', 'midi', 'usb', 'cv', 'other']), color: z.string().optional(), label: z.string().optional() })),
  card: z
    .object({ name: z.number().min(8).max(40), text: z.number().min(6).max(24), width: z.number().min(120).max(600), radius: z.number().min(0).max(40), row: z.number().min(12).max(40), jack: z.number().min(4).max(24), caps: z.boolean() })
    .optional(),
});
