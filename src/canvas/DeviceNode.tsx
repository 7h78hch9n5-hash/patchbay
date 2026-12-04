import { memo } from 'react';
import { Position, type NodeProps } from '@xyflow/react';
import { useStudio } from '../model/store';
import { CATEGORY_TINT, KIND_TINT } from '../model/colors';
import { CATEGORIES, KIND_NAMES, PORT_KINDS, type Port } from '../model/types';
import { needsUpdate } from '../model/firmware';
import { Jack } from './Jack';

const dirWord = { in: 'input', out: 'output', thru: 'thru', both: 'in and out' } as const;

export const DeviceNode = memo(function DeviceNode({ id }: NodeProps) {
  const d = useStudio((s) => s.devices.find((x) => x.id === id));
  if (!d) return null;
  const update = needsUpdate(d);
  const full = [d.maker, d.model].filter(Boolean).join(' ');
  const type = CATEGORIES.find((c) => c.id === d.category)?.name ?? '';

  // A MIDI jack carries its channels: what the device listens on at an input, what it sends at an output.
  const channels = (p: Port) => {
    if (p.kind !== 'midi') return '';
    const list = p.dir === 'in' ? d.midi.rx : p.dir === 'out' ? d.midi.tx : [];
    return list.length ? ` · ${list.join(', ')}` : '';
  };
  const jack = (p: Port, side: Position) => (
    <div className="port" key={p.id}>
      <Jack device={d.id} port={p.id} position={side} color={KIND_TINT[p.kind]} title={`${p.name}: ${KIND_NAMES[p.kind]} ${dirWord[p.dir]}${p.connector ? `, ${p.connector}` : ''}`} />
      <span>
        {p.name}
        {channels(p) && <span className="num chan">{channels(p)}</span>}
      </span>
    </div>
  );

  return (
    <div className="block device" style={{ '--tint': CATEGORY_TINT[d.category] } as React.CSSProperties}>
      <div className="block-head">
        <div className="eyebrow">
          <span>{type}</span>
          {full && full !== d.name && <span className="full">{full}</span>}
        </div>
        <div className="block-title">
          <span className="block-name">{d.name}</span>
          {update && <span className="fw-dot" title={`Firmware ${d.firmware.latest} is available`} />}
        </div>
      </div>
      {d.ports.length === 0 && <div className="device-empty">No jacks yet. Add them in the panel.</div>}
      {PORT_KINDS.map((kind) => {
        const ports = d.ports.filter((p) => p.kind === kind);
        if (!ports.length) return null;
        const ins = ports.filter((p) => p.dir === 'in' || p.dir === 'both');
        const outs = ports.filter((p) => p.dir === 'out' || p.dir === 'thru');
        return (
          <div className="port-section" key={kind} aria-label={KIND_NAMES[kind]}>
            <div className="port-cols">
              <div className="port-col ins">{ins.map((p) => jack(p, Position.Left))}</div>
              <div className="port-col outs">{outs.map((p) => jack(p, Position.Right))}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
