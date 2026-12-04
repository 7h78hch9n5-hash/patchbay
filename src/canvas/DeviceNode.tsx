import { memo } from 'react';
import { Position, type NodeProps } from '@xyflow/react';
import { useStudio } from '../model/store';
import { CATEGORY_TINT, KIND_TINT } from '../model/colors';
import { KIND_NAMES, PORT_KINDS, type Port } from '../model/types';
import { firmwareState } from '../model/firmware';
import { Jack } from './Jack';

const dirWord = { in: 'input', out: 'output', thru: 'thru', both: 'in and out' } as const;

export const DeviceNode = memo(function DeviceNode({ id }: NodeProps) {
  const d = useStudio((s) => s.devices.find((x) => x.id === id));
  if (!d) return null;
  const update = firmwareState(d.firmware) === 'update';
  const sub = [d.maker, d.model].filter(Boolean).join(' ');

  const jack = (p: Port, side: Position) => (
    <div className="port" key={p.id}>
      <Jack device={d.id} port={p.id} position={side} color={KIND_TINT[p.kind]} title={`${p.name}: ${KIND_NAMES[p.kind]} ${dirWord[p.dir]}${p.connector ? `, ${p.connector}` : ''}`} />
      <span>{p.name}</span>
    </div>
  );

  return (
    <div className="block device">
      <div className="block-head">
        <span className="dot" style={{ background: CATEGORY_TINT[d.category] }} />
        <span className="block-name">{d.name}</span>
        {update && <span className="fw-dot" title={`Firmware ${d.firmware.latest} is available`} />}
        {sub && sub !== d.name && <span className="block-sub">{sub}</span>}
      </div>
      {d.ports.length === 0 && <div className="device-empty">No jacks yet. Add them in the panel.</div>}
      {PORT_KINDS.map((kind) => {
        const ports = d.ports.filter((p) => p.kind === kind);
        if (!ports.length) return null;
        const ins = ports.filter((p) => p.dir === 'in' || p.dir === 'both');
        const outs = ports.filter((p) => p.dir === 'out' || p.dir === 'thru');
        const chans = kind === 'midi' ? [d.midi.rx.length ? `rx ${d.midi.rx.join(', ')}` : '', d.midi.tx.length ? `tx ${d.midi.tx.join(', ')}` : ''].filter(Boolean).join(' · ') : '';
        return (
          <div className="port-section" key={kind}>
            <div className="port-section-head">
              {KIND_NAMES[kind]}
              {chans && <span className="chips num">{chans}</span>}
            </div>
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
