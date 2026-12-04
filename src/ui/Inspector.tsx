import { useStudio } from '../model/store';
import { useIndex } from '../model/hooks';
import { CATEGORY_TINT, KIND_TINT } from '../model/colors';
import { CATEGORIES, KIND_NAMES, type Cable, type Category, type Device, type NormalMode } from '../model/types';
import { NORMAL_NAMES } from '../model/patchbay';
import { describe, trace } from '../model/trace';
import { isFixed } from '../model/validate';
import { Channels, Choices, Group, PortsEditor, Row, Sources, Stepper, Swatches } from './controls';
import { FirmwareBlock } from './FirmwareView';
import { FindJacks } from './FindJacks';

export function Inspector() {
  const sel = useStudio((s) => s.selection);
  const device = useStudio((s) => (sel?.type === 'device' ? s.devices.find((d) => d.id === sel.id) : undefined));
  const cable = useStudio((s) => (sel?.type === 'cable' ? s.cables.find((c) => c.id === sel.id) : undefined));
  if (device) return device.bay ? <BayInspector d={device} /> : <DeviceInspector d={device} />;
  if (cable) return <CableInspector c={cable} />;
  return <p className="note">Select a block or a cable on the canvas to see and change it here.</p>;
}

function Identity({ d }: { d: Device }) {
  const { updateDevice } = useStudio.getState();
  return (
    <Row label="Name">
      <input className="field" value={d.name} onChange={(e) => updateDevice(d.id, { name: e.target.value }, 'name')} />
    </Row>
  );
}

function Footer({ d }: { d: Device }) {
  const { updateDevice, duplicateDevice, removeDevices } = useStudio.getState();
  return (
    <>
      <Group name="Notes">
        <textarea className="field" value={d.notes ?? ''} placeholder="Where it sits, what it is for, quirks" onChange={(e) => updateDevice(d.id, { notes: e.target.value }, 'notes')} />
      </Group>
      <div className="chips-row">
        <button className="chip" onClick={() => duplicateDevice(d.id)} title="⌘D">
          Duplicate
        </button>
        <button className="chip" onClick={() => removeDevices([d.id])}>
          Remove
        </button>
      </div>
    </>
  );
}

function DeviceInspector({ d }: { d: Device }) {
  const { updateDevice, setPorts } = useStudio.getState();
  const tint = CATEGORY_TINT[d.category];
  const hasMidi = d.ports.some((p) => p.kind === 'midi' || p.kind === 'usb');
  return (
    <>
      <Group name={d.name || 'Gear'} tint={tint}>
        <Identity d={d} />
        <Row label="Maker">
          <input className="field" value={d.maker} onChange={(e) => updateDevice(d.id, { maker: e.target.value }, 'maker')} />
        </Row>
        <Row label="Model">
          <input className="field" value={d.model} onChange={(e) => updateDevice(d.id, { model: e.target.value }, 'model')} />
        </Row>
        <Row label="Kind of gear">
          <Choices label="Kind of gear" stack value={d.category} options={CATEGORIES.filter((c) => c.id !== 'patchbay').map((c) => [c.id, c.name] as [Category, string])} onChange={(category) => updateDevice(d.id, { category })} />
        </Row>
      </Group>
      <Group name="MIDI" tint={KIND_TINT.midi}>
        {!hasMidi && <p className="note">This device has no MIDI or USB jack.</p>}
        <Row label="Listens on">
          <Channels label="Receive channels" value={d.midi.rx} onChange={(rx) => updateDevice(d.id, { midi: { ...d.midi, rx } })} />
        </Row>
        <Row label="Sends on">
          <Channels label="Send channels" value={d.midi.tx} onChange={(tx) => updateDevice(d.id, { midi: { ...d.midi, tx } })} />
        </Row>
      </Group>
      <Group name="Firmware" tint="var(--ctl-lfo)">
        <FirmwareBlock d={d} />
      </Group>
      <Group name="Jacks" tint={KIND_TINT.audio} count={d.ports.length}>
        <FindJacks d={d} />
        <PortsEditor ports={d.ports} onChange={(ports) => setPorts(d.id, ports, 'ports')} />
        {d.specSources?.length ? (
          <>
            <div className="sub">Read from</div>
            <Sources urls={d.specSources} />
          </>
        ) : null}
      </Group>
      <Footer d={d} />
    </>
  );
}

const MODES: [NormalMode, string][] = [
  ['normal', 'Normalled'],
  ['half', 'Half-normalled'],
  ['thru', 'Thru'],
];

function BayInspector({ d }: { d: Device }) {
  const { updateDevice, setBayChannels } = useStudio.getState();
  const bay = d.bay!;
  const all = new Set(bay.normals).size === 1 ? bay.normals[0] : undefined;
  return (
    <>
      <Group name={d.name || 'Patch bay'} tint={CATEGORY_TINT.patchbay}>
        <Identity d={d} />
        <Row label="Points a row">
          <Stepper value={bay.channels} min={4} max={48} step={4} onChange={(n) => setBayChannels(d.id, n)} />
        </Row>
        <Row label="Every point">
          <Choices label="Normalling for every point" value={(all ?? '') as NormalMode} options={MODES} onChange={(m) => updateDevice(d.id, { bay: { ...bay, normals: bay.normals.map(() => m) } })} />
        </Row>
        <Row label="Drawn">
          <Choices label="Direction" value={bay.rotated ? 'down' : 'across'} options={[['across', 'Across'], ['down', 'Down']]} onChange={(v) => updateDevice(d.id, { bay: { ...bay, rotated: v === 'down' } })} />
        </Row>
        <div className="chips-row">
          <button className="chip" onClick={() => useStudio.getState().setPrinting(d.id)}>
            Print labels
          </button>
        </div>
        <p className="note">
          Square jacks on the outer edges are the rear: wire gear to them once. Round jacks are the front, for patch cables. The line between a pair shows its normal; click it to change that point alone.
          {all ? '' : ' Points are set differently from each other.'}
        </p>
        <p className="note">
          {NORMAL_NAMES.normal}: top feeds bottom until either front jack is used. {NORMAL_NAMES.half}: the top front jack listens in; only the bottom one breaks the link. {NORMAL_NAMES.thru}: top and bottom never meet.
        </p>
      </Group>
      <Footer d={d} />
    </>
  );
}

function CableInspector({ c }: { c: Cable }) {
  const { updateCable, removeCables } = useStudio.getState();
  const ix = useIndex();
  const devices = useStudio((s) => s.devices);
  const cables = useStudio((s) => s.cables);
  const ends = trace({ devices, cables }, c.from, ix).ends;
  return (
    <>
      <Group name={isFixed(c) ? 'Fixed wiring' : 'Patch cable'} tint={c.color ?? KIND_TINT[c.kind]}>
        <Row label="From">
          <span className="value">{describe(ix, c.from)}</span>
        </Row>
        <Row label="To">
          <span className="value">{describe(ix, c.to)}</span>
        </Row>
        <Row label="Carries">
          <span className="value">{KIND_NAMES[c.kind]}</span>
        </Row>
        <Row label="Colour">
          <Swatches value={c.color} fallback={KIND_TINT[c.kind]} onChange={(color) => updateCable(c.id, { color })} />
        </Row>
        <Row label="Label">
          <input className="field" value={c.label ?? ''} placeholder="Shown on the cable" onChange={(e) => updateCable(c.id, { label: e.target.value || undefined }, 'label')} />
        </Row>
      </Group>
      <Group name="Signal path" tint={c.color ?? KIND_TINT[c.kind]} count={ends.length}>
        {ends.length ? (
          ends.map((e) => (
            <div className="list-row" key={`${e.device}:${e.port}`}>
              <span className="name">{describe(ix, e)}</span>
            </div>
          ))
        ) : (
          <p className="note">No gear on this path yet: it runs between patch bay points only.</p>
        )}
      </Group>
      <div className="chips-row">
        <button className="chip" onClick={() => removeCables([c.id])}>
          Unplug
        </button>
      </div>
    </>
  );
}
