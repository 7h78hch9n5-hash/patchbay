import { memo } from 'react';
import { EdgeLabelRenderer, Position, type ConnectionLineComponentProps, type EdgeProps } from '@xyflow/react';
import { useStudio } from '../model/store';
import { cableColor } from '../model/colors';
import { isFixed } from '../model/validate';

/**
 * A cable hangs: it leaves each jack the way the jack faces, then its belly sags, more the further it runs.
 * Jacks on a block's sides and a bay's front let it drop; a bay's top rear jacks are reached from above.
 */
export function cablePath(sx: number, sy: number, tx: number, ty: number, sp: Position = Position.Bottom, tp: Position = Position.Bottom) {
  const dist = Math.hypot(tx - sx, ty - sy);
  const sag = Math.min(220, 28 + dist * 0.22);
  const pull = (pos: Position): [number, number] => {
    if (pos === Position.Top) return [0, -Math.min(120, 24 + dist * 0.2)];
    if (pos === Position.Left) return [-Math.min(60, 12 + dist * 0.08), sag];
    if (pos === Position.Right) return [Math.min(60, 12 + dist * 0.08), sag];
    return [0, sag];
  };
  const [ax, ay] = pull(sp);
  const [bx, by] = pull(tp);
  const d = `M ${sx} ${sy} C ${sx + ax} ${sy + ay}, ${tx + bx} ${ty + by}, ${tx} ${ty}`;
  // The curve's midpoint (t = 0.5 of the cubic).
  return { d, midX: (sx + tx) / 2 + (ax + bx) * 0.375, midY: (sy + ty) / 2 + (ay + by) * 0.375 };
}

export const CableEdge = memo(function CableEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected }: EdgeProps) {
  const c = useStudio((s) => s.cables.find((x) => x.id === id));
  const lit = useStudio((s) => !!s.trace?.cables.has(id));
  if (!c) return null;
  const { d, midX, midY } = cablePath(sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition);
  const fixed = isFixed(c);
  return (
    <>
      {selected && <path className="cable-halo" d={d} />}
      <path className={`cable ${fixed ? 'fixed' : ''} ${lit ? 'lit' : ''}`} d={d} stroke={cableColor(c)} />
      <path className="cable-hit react-flow__edge-interaction" d={d} />
      {c.label && (
        <EdgeLabelRenderer>
          <div className={`cable-label ${lit ? 'lit' : ''}`} style={{ transform: `translate(-50%, -50%) translate(${midX}px, ${midY}px)` }}>
            {c.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

/** The cable in hand while it is being dragged to a jack. */
export function CableInHand({ fromX, fromY, toX, toY, fromPosition, connectionStatus }: ConnectionLineComponentProps) {
  const { d } = cablePath(fromX, fromY, toX, toY, fromPosition);
  return <path className="cable" d={d} stroke={connectionStatus === 'invalid' ? '#6b6b6b' : '#ffffff'} strokeDasharray={connectionStatus === 'invalid' ? '2 7' : undefined} />;
}
