import { describe, expect, it } from 'vitest';
import type { Cable, Device, NormalMode, Studio } from './types';
import { bayPorts, parseBayPort } from './patchbay';
import { trace } from './trace';
import { canConnect, isFixed, pruneCables } from './validate';
import { channelTable, midiChains } from './midi';
import { firmwareState, needsUpdate, parseVersion, watched } from './firmware';
import { stereoMate, stereoSide } from './stereo';
import { fromLegacy, isLegacy } from './legacy';
import { estimateSize, tidy } from './layout';

const gear = (id: string, extra: Partial<Device> = {}): Device => ({
  id,
  category: 'synth',
  maker: '',
  model: '',
  name: id,
  x: 0,
  y: 0,
  ports: [
    { id: 'out', name: 'Out', kind: 'audio', dir: 'out' },
    { id: 'in', name: 'In', kind: 'audio', dir: 'in' },
    { id: 'mout', name: 'MIDI out', kind: 'midi', dir: 'out' },
    { id: 'min', name: 'MIDI in', kind: 'midi', dir: 'in' },
    { id: 'mthru', name: 'MIDI thru', kind: 'midi', dir: 'thru' },
  ],
  midi: { rx: [], tx: [] },
  firmware: {},
  ...extra,
});
const bay = (id: string, mode: NormalMode, channels = 4): Device => ({
  ...gear(id),
  category: 'patchbay',
  ports: [],
  bay: { channels, normals: Array.from({ length: channels }, () => mode) },
});
const cable = (id: string, a: string, b: string): Cable => {
  const [ad, ap] = a.split(':');
  const [bd, bp] = b.split(':');
  return { id, from: { device: ad, port: ap }, to: { device: bd, port: bp }, kind: 'audio' };
};
const studio = (devices: Device[], cables: Cable[]): Studio => ({ version: 1, devices, cables });
const ends = (s: Studio, at: string) => {
  const [device, port] = at.split(':');
  return trace(s, { device, port })
    .ends.map((e) => `${e.device}:${e.port}`)
    .sort();
};

describe('patch bay ports', () => {
  it('makes four jacks a channel', () => {
    expect(bayPorts(24)).toHaveLength(96);
    expect(parseBayPort('b-r-12')).toEqual({ row: 'b', side: 'r', n: 12 });
    expect(parseBayPort('out')).toBeNull();
  });
});

describe('trace', () => {
  // synth out → top rear 1; bottom rear 1 → mixer in
  const wired = (mode: NormalMode, extra: Cable[] = [], more: Device[] = []) =>
    studio([gear('synth'), gear('mixer'), bay('pb', mode), ...more], [cable('c1', 'synth:out', 'pb:t-r-1'), cable('c2', 'pb:b-r-1', 'mixer:in'), ...extra]);

  it('normalled: the top rear feeds the bottom rear while nothing is patched', () => {
    expect(ends(wired('normal'), 'synth:out')).toEqual(['mixer:in', 'synth:out']);
    expect(ends(wired('half'), 'synth:out')).toEqual(['mixer:in', 'synth:out']);
  });

  it('thru: top and bottom never meet', () => {
    expect(ends(wired('thru'), 'synth:out')).toEqual(['synth:out']);
  });

  it('half-normalled: a plug in the top front listens in without breaking the normal', () => {
    const s = wired('half', [cable('p', 'pb:t-f-1', 'fx:in')], [gear('fx')]);
    expect(ends(s, 'synth:out')).toEqual(['fx:in', 'mixer:in', 'synth:out']);
  });

  it('normalled: a plug in the top front breaks the normal', () => {
    const s = wired('normal', [cable('p', 'pb:t-f-1', 'fx:in')], [gear('fx')]);
    expect(ends(s, 'synth:out')).toEqual(['fx:in', 'synth:out']);
    expect(ends(s, 'mixer:in')).toEqual(['mixer:in']);
  });

  it('a plug in the bottom front breaks the normal in both modes', () => {
    for (const mode of ['normal', 'half'] as const) {
      const s = wired(mode, [cable('p', 'fx:out', 'pb:b-f-1')], [gear('fx')]);
      expect(ends(s, 'mixer:in')).toEqual(['fx:out', 'mixer:in']);
      expect(ends(s, 'synth:out')).toEqual(['synth:out']);
    }
  });

  it('follows a patch across two bays', () => {
    const s = studio(
      [gear('synth'), gear('fx'), bay('a', 'thru'), bay('b', 'thru')],
      [cable('1', 'synth:out', 'a:t-r-2'), cable('2', 'a:t-f-2', 'b:b-f-3'), cable('3', 'b:b-r-3', 'fx:in')],
    );
    const t = trace(s, { device: 'a', port: 't-f-2' });
    expect([...t.cables].sort()).toEqual(['1', '2', '3']);
    expect(t.ends.map((e) => e.device).sort()).toEqual(['fx', 'synth']);
  });

  it('stops at gear', () => {
    const s = studio([gear('a'), gear('b'), gear('c')], [cable('1', 'a:out', 'b:in'), cable('2', 'b:out', 'c:in')]);
    expect(ends(s, 'a:out')).toEqual(['a:out', 'b:in']);
  });
});

describe('canConnect', () => {
  const s = studio([gear('a'), gear('b'), bay('pb', 'half')], [cable('x', 'a:out', 'pb:t-r-1')]);
  const ref = (k: string) => ({ device: k.split(':')[0], port: k.split(':')[1] });
  const why = (a: string, b: string) => {
    const v = canConnect(s, ref(a), ref(b));
    return v.ok ? 'ok' : v.why;
  };

  it('accepts an output into an input, either way round', () => {
    expect(why('b:out', 'a:in')).toBe('ok');
    expect(why('a:in', 'b:out')).toBe('ok');
  });
  it('refuses two outputs, two inputs, and a thru into an output', () => {
    expect(why('b:out', 'b:mout')).not.toBe('ok');
    expect(why('a:in', 'b:in')).toMatch(/inputs/);
    expect(why('a:mthru', 'b:mout')).toMatch(/outputs/);
  });
  it('refuses MIDI into audio and MIDI into a bay', () => {
    expect(why('a:mout', 'b:in')).toMatch(/MIDI/);
    expect(why('a:mout', 'pb:t-f-2')).toMatch(/patch bay/);
  });
  it('refuses a jack that is taken, and a cable to itself', () => {
    expect(why('b:out', 'pb:t-r-1')).toMatch(/already/);
    expect(why('b:out', 'b:out')).not.toBe('ok');
  });
  it('names the kind from the gear end', () => {
    expect(canConnect(s, ref('a:mout'), ref('b:min'))).toEqual({ ok: true, kind: 'midi' });
    expect(canConnect(s, ref('pb:t-f-3'), ref('pb:b-f-4'))).toEqual({ ok: true, kind: 'audio' });
  });
  it('tells fixed wiring from patch cables, and prunes cables whose jacks are gone', () => {
    expect(isFixed(cable('1', 'a:out', 'pb:t-r-1'))).toBe(true);
    expect(isFixed(cable('1', 'pb:t-f-1', 'pb:b-f-2'))).toBe(false);
    expect(pruneCables([gear('a'), bay('pb', 'half', 2)], [cable('1', 'a:out', 'pb:t-r-1'), cable('2', 'a:in', 'pb:b-r-3'), cable('3', 'a:out', 'gone:in')]).map((c) => c.id)).toEqual(['1']);
  });
});

describe('midi', () => {
  it('flags a channel two devices listen on', () => {
    const t = channelTable([gear('a', { midi: { rx: [1, 2], tx: [] } }), gear('b', { midi: { rx: [2], tx: [10] } })]);
    expect(t[0].shared).toBe(false);
    expect(t[1].shared).toBe(true);
    expect(t[9].tx.map((d) => d.id)).toEqual(['b']);
  });
  it('reads the chain from the cables, whichever way they were drawn', () => {
    const m = (id: string, a: string, b: string): Cable => ({ ...cable(id, a, b), kind: 'midi' });
    const s = studio([gear('keys'), gear('synth'), gear('box')], [m('1', 'synth:min', 'keys:mout'), m('2', 'synth:mthru', 'box:min')]);
    expect(midiChains(s).map((c) => c.map((d) => d.id))).toEqual([['keys', 'synth', 'box']]);
  });
});

describe('firmware', () => {
  it('parses and compares', () => {
    expect(parseVersion('v1.32b')).toEqual([1, 32]);
    expect(parseVersion('unknown')).toBeNull();
    expect(firmwareState({})).toBe('unknown');
    expect(firmwareState({ installed: '1.9', latest: '1.10' })).toBe('update');
    expect(firmwareState({ installed: 'OS 2.0.1', latest: 'v2.0.1' })).toBe('check');
    expect(firmwareState({ installed: 'v2.0.1', latest: '2.0.1' })).toBe('current');
    expect(firmwareState({ installed: '2.1', latest: '2.0.1' })).toBe('current');
  });
  it('never says up to date when it cannot tell', () => {
    expect(firmwareState({ latest: '1.2' })).toBe('check');
    expect(firmwareState({ installed: 'the blue one', latest: '1.2' })).toBe('check');
    expect(firmwareState({ installed: '1.2b', latest: '1.2' })).toBe('check');
  });
});

describe('stereo pairs', () => {
  const lr = (id: string, dir: 'in' | 'out') =>
    gear(id, {
      ports: [
        { id: 'l', name: dir === 'out' ? 'Output L' : 'Input L', kind: 'audio', dir },
        { id: 'r', name: dir === 'out' ? 'Output R' : 'Input R', kind: 'audio', dir },
        { id: 'mono', name: 'Filter', kind: 'audio', dir },
      ],
    });
  it('reads a side only from a marked L or R', () => {
    expect(stereoSide('Main Out L')).toEqual({ stem: 'main out', side: 'L' });
    expect(stereoSide('Right')).toEqual({ stem: '', side: 'R' });
    expect(stereoSide('Filter')).toBeNull();
    expect(stereoSide('MIDI Thru')).toBeNull();
  });
  it('pairs gear to gear', () => {
    const s = studio([lr('a', 'out'), lr('b', 'in')], []);
    expect(stereoMate(s, { device: 'a', port: 'l' }, { device: 'b', port: 'l' })).toEqual({ a: { device: 'a', port: 'r' }, b: { device: 'b', port: 'r' }, side: 'R' });
    expect(stereoMate(s, { device: 'a', port: 'mono' }, { device: 'b', port: 'l' })).toBeNull();
  });
  it('pairs gear to the neighbouring bay point, either way round', () => {
    const s = studio([lr('a', 'out'), bay('p', 'half')], []);
    expect(stereoMate(s, { device: 'a', port: 'l' }, { device: 'p', port: 't-r-3' })?.b).toEqual({ device: 'p', port: 't-r-4' });
    expect(stereoMate(s, { device: 'p', port: 't-r-3' }, { device: 'a', port: 'r' })?.a).toEqual({ device: 'p', port: 't-r-2' });
    expect(stereoMate(s, { device: 'a', port: 'l' }, { device: 'p', port: 't-r-4' })).toBeNull();
    expect(stereoMate(studio([bay('p', 'half'), bay('q', 'half')], []), { device: 'p', port: 't-f-1' }, { device: 'q', port: 'b-f-1' })).toBeNull();
  });
});

describe('watching for updates', () => {
  it('goes by kind until a choice is made', () => {
    expect(watched(gear('a'))).toBe(true);
    expect(watched(gear('a', { category: 'instrument' }))).toBe(false);
    expect(watched(gear('a', { category: 'computer' }))).toBe(false);
    expect(watched(gear('a', { category: 'computer', firmware: { watch: true } }))).toBe(true);
    expect(watched(gear('a', { firmware: { watch: false } }))).toBe(false);
    expect(watched(bay('p', 'half'))).toBe(false);
  });
  it('only flags an update on watched gear', () => {
    expect(needsUpdate(gear('a', { firmware: { installed: '1.0', latest: '1.1' } }))).toBe(true);
    expect(needsUpdate(gear('a', { firmware: { installed: '1.0', latest: '1.1', watch: false } }))).toBe(false);
  });
});

describe('a computer USB jack', () => {
  const usb = (id: string, category: Device['category']) => gear(id, { category, ports: [{ id: 'u', name: 'USB', kind: 'usb', dir: 'both' }] });
  it('takes several cables; other jacks take one', () => {
    const s = studio([usb('mac', 'computer'), usb('a', 'synth'), usb('b', 'synth')], [{ ...cable('1', 'mac:u', 'a:u'), kind: 'usb' }]);
    expect(canConnect(s, { device: 'mac', port: 'u' }, { device: 'b', port: 'u' }).ok).toBe(true);
    expect(canConnect(s, { device: 'a', port: 'u' }, { device: 'b', port: 'u' }).ok).toBe(false);
    expect(canConnect(s, { device: 'mac', port: 'u' }, { device: 'a', port: 'u' }).ok).toBe(false);
  });
});

describe('the earlier tool\'s file', () => {
  const old = {
    gear: [
      { id: 'g1', name: 'OB-6', type: 'synth', outs: ['L OUT', 'R OUT'], ins: [] },
      { id: 'g2', name: 'Volante', type: 'fx', outs: ['L OUT', 'R OUT'], ins: ['L OUT', 'R OUT'] },
      { id: 'g3', name: 'Digitakt', type: 'drum', outs: ['MAIN L'], ins: [] },
    ],
    interfaces: [{ id: 'i1', name: 'Scarlett', ins: 2, outs: 1 }],
    bays: [
      {
        id: 'b1',
        name: 'Instruments',
        slots: [
          { row: 0, col: 0, conn: { gearId: 'g1', port: 'L OUT', dir: 'out' } },
          { row: 0, col: 1, conn: { gearId: 'g1', port: 'R OUT', dir: 'out' } },
          { row: 0, col: 23, conn: null },
          { row: 1, col: 0, conn: { gearId: 'i1', port: 'IN 1', dir: 'in' } },
          { row: 1, col: 5, conn: { gearId: 'gone', port: 'X', dir: 'out' } },
        ],
      },
    ],
  };
  it('becomes a studio with the same wiring', () => {
    expect(isLegacy(old)).toBe(true);
    expect(isLegacy({ version: 1, devices: [], cables: [] })).toBe(false);
    const s = fromLegacy(old);
    expect(s.devices.map((d) => d.category)).toEqual(['synth', 'fx', 'groovebox', 'interface', 'patchbay']);
    expect(s.devices[4].bay?.channels).toBe(24);
    expect(s.devices[1].ports.map((p) => `${p.name}:${p.dir}`)).toEqual(['L OUT:out', 'R OUT:out', 'L IN:in', 'R IN:in']);
    expect(s.cables).toHaveLength(3);
    expect(pruneCables(s.devices, s.cables)).toHaveLength(3);
    expect(s.cables[2]).toMatchObject({ from: { device: 'i1', port: 'in1' }, to: { device: 'b1', port: 'b-r-1' } });
    expect(stereoMate(s, { device: 'g1', port: 'o1' }, { device: 'g2', port: 'i1' })?.side).toBe('R');
  });
});

describe('tidy', () => {
  it('puts cards on the grid, in groups, without overlap', () => {
    const ds = [gear('s1'), gear('s2'), gear('f1', { category: 'fx' }), gear('k', { category: 'controller' }), bay('p', 'half', 24), ...Array.from({ length: 12 }, (_, i) => gear(`x${i}`))];
    const boxes = ds.map((d) => ({ id: d.id, category: d.category, ...estimateSize(d) }));
    const at = tidy(boxes);
    const placed = boxes.map((b) => ({ ...b, ...at.get(b.id)! }));
    for (const b of placed) expect([b.x % 16, b.y % 16]).toEqual([0, 0]);
    for (const a of placed) for (const b of placed) if (a.id < b.id) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    const x = (id: string) => at.get(id)!.x;
    expect(x('k')).toBeLessThan(x('s1'));
    expect(x('s1')).toBeLessThan(x('p'));
    expect(x('p')).toBeLessThan(x('f1'));
  });
});

import { canon as canonJson, cleanLookup as cleanFound, firmwarePatches, mergePorts } from './answers';

describe('jacks found for gear already on the canvas', () => {
  const have = [
    { name: 'L', kind: 'audio', dir: 'out' },
    { name: 'R', kind: 'audio', dir: 'out' },
  ] as const;
  const found = [
    { name: 'Output L', kind: 'audio', dir: 'out' },
    { name: 'Output R', kind: 'audio', dir: 'out' },
    { name: 'Headphones', kind: 'audio', dir: 'out' },
    { name: 'MIDI In', kind: 'midi', dir: 'in' },
    { name: 'MIDI Out', kind: 'midi', dir: 'out' },
    { name: 'USB', kind: 'usb', dir: 'both' },
  ] as const;
  it('offers only what is missing, matching a stereo pair by its sides', () => {
    expect(mergePorts([...have], [...found]).map((p) => p.name)).toEqual(['Headphones', 'MIDI In', 'MIDI Out', 'USB']);
  });
  it('matches the same name written another way, and a lone jack of the same kind', () => {
    expect(mergePorts([{ name: 'midi in', kind: 'midi', dir: 'in' }, { name: 'Main', kind: 'audio', dir: 'out' }], [...found]).map((p) => p.name)).toEqual(['Output R', 'Headphones', 'MIDI Out', 'USB']);
    expect(mergePorts([{ name: 'Left Output', kind: 'audio', dir: 'out' }], [{ name: 'Output L', kind: 'audio', dir: 'out' }])).toEqual([]);
  });
  it('finds nothing to add twice', () => {
    expect(mergePorts([...have, ...mergePorts([...have], [...found])], [...found])).toEqual([]);
  });
  it('drops jacks that are not in the expected shape', () => {
    const r = cleanFound({ found: true, maker: 'A', model: 'B', ports: [{ name: 'Out', kind: 'audio', dir: 'out' }, { name: 'X', kind: 'laser', dir: 'out' }, 'junk', { kind: 'midi', dir: 'in' }], midiRx: 'all' });
    expect(r.ports.map((p) => p.name)).toEqual(['Out']);
    expect(r.midi).toEqual({ rx: [], tx: [] });
    expect(cleanFound('nonsense').found).toBe(false);
  });
});

describe('results of a web firmware check', () => {
  const devices = [
    { id: 'a', firmware: { installed: '1.0', watch: true } },
    { id: 'b', firmware: { latest: '2.0', checkedAt: '2026-12-01T00:00:00.000Z' } },
  ];
  it('lands on the device it names, keeping what was typed', () => {
    const [p] = firmwarePatches(devices, [{ id: 'a', found: true, latest: '1.17', url: 'https://maker.example/dl', note: '', checkedAt: '2026-12-04T23:01:56Z' }, { id: 'gone', found: true, latest: '9', checkedAt: '2026-12-04T23:01:56Z' }]);
    expect(p).toEqual({ id: 'a', firmware: { installed: '1.0', watch: true, latest: '1.17', url: 'https://maker.example/dl', note: undefined, checkedAt: '2026-12-04T23:01:56.000Z' } });
  });
  it('is used once: an older or already applied result changes nothing', () => {
    expect(firmwarePatches(devices, [{ id: 'b', found: true, latest: '1.9', checkedAt: '2026-11-30T00:00:00Z' }, { id: 'b', found: true, latest: '2.0', checkedAt: '2026-12-01T00:00:00Z' }, { id: 'a', found: true, latest: '3' }])).toEqual([]);
  });
  it('a miss clears the old version and says so; a bad link is dropped', () => {
    const [p] = firmwarePatches(devices, [{ id: 'b', found: false, latest: '', url: 'javascript:alert(1)', note: '', checkedAt: '2026-12-04T00:00:00Z' }]);
    expect(p.firmware).toMatchObject({ latest: undefined, url: undefined, note: 'No firmware found for this device.' });
  });
});

describe('telling our own save from a change made elsewhere', () => {
  it('ignores key order and missing values', () => {
    expect(canonJson({ b: 1, a: [{ y: 2, x: undefined, z: null }] })).toBe(canonJson({ a: [{ z: null, y: 2 }], b: 1 }));
    expect(canonJson({ a: 1 })).not.toBe(canonJson({ a: 2 }));
  });
});
