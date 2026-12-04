import { describe, expect, it } from 'vitest';
import { finalText, LookupError } from './claude';
import { cleanFirmware, cleanLookup, StudioFile } from './schemas';

describe('answers from the web are cut down to plain values', () => {
  it('keeps only https sources, bounded text and real channels', () => {
    const r = cleanLookup({
      found: true,
      maker: ' Acme\n',
      model: 'Mono 1',
      ports: [{ name: 'Out <b>L</b>'.padEnd(200, 'x'), kind: 'audio', dir: 'out', connector: '' }],
      midiRx: [1, 1, 17, 0, 2.5],
      midiTx: [],
      note: '',
      sources: ['https://acme.example/mono', 'javascript:alert(1)', 'http://plain.example'],
    });
    expect(r.maker).toBe('Acme');
    expect(r.ports[0].name).toHaveLength(60);
    expect(r.ports[0].connector).toBeUndefined();
    expect(r.midi.rx).toEqual([1]);
    expect(r.sources).toEqual(['https://acme.example/mono']);
  });
  it('a spec with no jacks counts as not found', () => {
    expect(cleanLookup({ found: true, maker: '', model: 'x', ports: [], midiRx: [], midiTx: [], note: '', sources: [] }).found).toBe(false);
  });
  it('firmware without a version is not found, and a bad link is dropped', () => {
    const none = cleanFirmware({ found: true, latest: '', url: 'http://x', releasedAt: 'soon', note: 'n', sources: [] });
    expect(none).toMatchObject({ found: false, latest: undefined, url: undefined, releasedAt: undefined });
    expect(cleanFirmware({ found: true, latest: '2.1', url: 'https://acme.example/dl', releasedAt: '2026-03-01', note: '', sources: [] })).toMatchObject({ found: true, latest: '2.1', url: 'https://acme.example/dl', releasedAt: '2026-03-01' });
  });
  it('reads the answer from the text after the last search', () => {
    expect(finalText([{ type: 'text', text: 'Searching' }, { type: 'web_search_tool_result' }, { type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }])).toBe('{"a":1}');
    expect(() => finalText([{ type: 'server_tool_use' }])).toThrow(LookupError);
  });
});

describe('studio file', () => {
  it('drops keys it does not know and refuses a wrong shape', () => {
    const ok = StudioFile.parse({ version: 1, devices: [], cables: [], extra: 'junk' });
    expect(ok).toEqual({ version: 1, devices: [], cables: [] });
    const dev = (category: string) => ({ id: category, category, maker: '', model: '', name: category, x: 0, y: 0, ports: [], midi: { rx: [], tx: [] }, firmware: {} });
    expect(StudioFile.parse({ version: 1, devices: [dev('mixer'), dev('interface'), dev('computer'), dev('hostbox')], cables: [] }).devices).toHaveLength(4);
    const card = { name: 15, text: 11, width: 256, radius: 14, row: 20, jack: 10, caps: true };
    const kept = StudioFile.parse({ version: 1, devices: [{ ...dev('synth'), firmware: { watch: false } }], cables: [], card });
    expect(kept.card).toEqual(card);
    expect(kept.devices[0].firmware.watch).toBe(false);
    expect(() => StudioFile.parse({ version: 1, devices: [dev('toaster')], cables: [] })).toThrow();
    expect(() => StudioFile.parse({ version: 2, devices: [], cables: [] })).toThrow();
    expect(() => StudioFile.parse({ version: 1, devices: [{ id: 'a' }], cables: [] })).toThrow();
  });
});
