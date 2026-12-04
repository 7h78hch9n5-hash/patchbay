import { Handle, Position } from '@xyflow/react';
import { useStudio } from '../model/store';

interface Props {
  device: string;
  port: string;
  title: string;
  position: Position;
  className?: string;
  color?: string;
}

/** One jack. Every jack can start or end a cable; what may join what is decided by the model. */
export function Jack({ device, port, title, position, className = '', color }: Props) {
  const k = `${device}:${port}`;
  const lit = useStudio((s) => !!s.trace?.ports.has(k));
  const plugged = useStudio((s) => s.cables.some((c) => (c.from.device === device && c.from.port === port) || (c.to.device === device && c.to.port === port)));
  const setHover = useStudio((s) => s.setHover);
  return (
    <Handle
      type="source"
      id={port}
      position={position}
      title={title}
      className={`jack ${className} ${lit ? 'lit' : ''} ${plugged ? '' : 'unplugged'}`}
      style={color ? ({ '--jack': color } as React.CSSProperties) : undefined}
      onMouseEnter={() => setHover({ device, port })}
      onMouseLeave={() => setHover(null)}
    />
  );
}
