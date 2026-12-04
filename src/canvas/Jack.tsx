import { Handle, Position } from '@xyflow/react';
import { useStudio } from '../model/store';
import { cableColor } from '../model/colors';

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
  // A plugged jack shows its cable's colour.
  const plug = useStudio((s) => {
    const c = s.cables.find((c) => (c.from.device === device && c.from.port === port) || (c.to.device === device && c.to.port === port));
    return c ? cableColor(c) : '';
  });
  const setHover = useStudio((s) => s.setHover);
  return (
    <Handle
      type="source"
      id={port}
      position={position}
      title={title}
      className={`jack ${className} ${lit ? 'lit' : ''} ${plug ? '' : 'unplugged'}`}
      style={{ ...(color ? { '--jack': color } : {}), ...(plug ? { '--plug': plug } : {}) } as React.CSSProperties}
      onMouseEnter={() => setHover({ device, port })}
      onMouseLeave={() => setHover(null)}
    />
  );
}
