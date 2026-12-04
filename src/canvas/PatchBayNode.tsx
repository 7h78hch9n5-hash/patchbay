import { memo } from 'react';
import { Position, type NodeProps } from '@xyflow/react';
import { useStudio } from '../model/store';
import { useIndex } from '../model/hooks';
import { bayPortId, NORMAL_NAMES } from '../model/patchbay';
import { normalHolds, pointLabel } from '../model/trace';
import { Jack } from './Jack';

export const PatchBayNode = memo(function PatchBayNode({ id }: NodeProps) {
  const d = useStudio((s) => s.devices.find((x) => x.id === id));
  const cycleNormal = useStudio((s) => s.cycleNormal);
  const ix = useIndex();
  if (!d?.bay) return null;
  const ns = Array.from({ length: d.bay.channels }, (_, i) => i + 1);
  // A little air every eight points, as on a real bay.
  const cell = (n: number) => `bay-cell${n > 1 && (n - 1) % 8 === 0 ? ' gap' : ''}`;
  const modes = new Set(d.bay.normals);
  const rot = !!d.bay.rotated;
  const sub = `${d.bay.channels} points · ${modes.size === 1 ? NORMAL_NAMES[d.bay.normals[0]].toLowerCase() : 'mixed'}`;

  const jacks = (row: 't' | 'b', side: 'f' | 'r') => (
    <div className={`bay-row ${side === 'f' ? 'bay-jacks' : `bay-rear ${row === 't' ? 'top' : 'bottom'}`}`}>
      {ns.map((n) => (
        <div className={cell(n)} key={n}>
          <Jack
            device={d.id}
            port={bayPortId(row, side, n)}
            position={side === 'f' ? Position.Bottom : rot ? (row === 't' ? Position.Left : Position.Right) : row === 't' ? Position.Top : Position.Bottom}
            className={side === 'f' ? 'front' : 'rear'}
            title={`${n} ${row === 't' ? 'top' : 'bottom'}, ${side === 'f' ? 'front: patch cables' : 'rear: wiring to gear'}`}
          />
        </div>
      ))}
    </div>
  );
  const labels = (row: 't' | 'b') => (
    <div className={`bay-row bay-labels ${row === 't' ? 'top' : 'bottom'}`}>
      {ns.map((n) => {
        const text = pointLabel(ix, d, row, n);
        return (
          <div className={cell(n)} key={n} title={text || undefined}>
            <span className="bay-label">{text}</span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className={`block bay ${rot ? 'rot' : ''}`}>
      <div className="block-head">
        <div className="eyebrow">
          <span>Patch bay</span>
        </div>
        <div className="block-title">
          <span className="block-name">{d.name}</span>
        </div>
        <div className="bay-sub">{sub}</div>
      </div>
      <div className="bay-rows">
        {jacks('t', 'r')}
        {labels('t')}
        <div className="bay-row bay-nums num">
          {ns.map((n) => (
            <div className={cell(n)} key={n}>
              {n}
            </div>
          ))}
        </div>
        {jacks('t', 'f')}
        <div className="bay-row bay-normals">
          {ns.map((n) => {
            const mode = d.bay!.normals[n - 1] ?? 'thru';
            const broken = mode !== 'thru' && !normalHolds(ix, d, n);
            return (
              <div className={cell(n)} key={n}>
                <button
                  className={`normal nodrag ${mode} ${broken ? 'broken' : ''}`}
                  title={`${n}: ${NORMAL_NAMES[mode]}${broken ? ', broken by a patch' : ''}. Click to change.`}
                  aria-label={`Point ${n}: ${NORMAL_NAMES[mode]}`}
                  onClick={() => cycleNormal(d.id, n)}
                />
              </div>
            );
          })}
        </div>
        {jacks('b', 'f')}
        {labels('b')}
        {jacks('b', 'r')}
      </div>
    </div>
  );
});
