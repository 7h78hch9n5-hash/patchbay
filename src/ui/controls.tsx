import type { ReactNode } from 'react';
import { TINTS } from '../model/colors';
import { KIND_NAMES, PORT_KINDS, uid, type Port, type PortDir, type PortKind } from '../model/types';

export function Group({ name, tint, count, children }: { name: string; tint?: string; count?: ReactNode; children: ReactNode }) {
  return (
    <section className="group" style={tint ? ({ '--tint': tint } as React.CSSProperties) : undefined}>
      <div className="group-head">
        <span className="dot" />
        {name}
        {count !== undefined && <span className="count num">{count}</span>}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row">
      <span className="label">{label}</span>
      {children}
    </div>
  );
}

export function Choices<T extends string>({ value, options, onChange, stack, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; stack?: boolean; label: string }) {
  return (
    <div className={`choices ${stack ? 'stack' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} role="radio" aria-checked={v === value} className={`choice ${v === value ? 'on' : ''}`} onClick={() => onChange(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** MIDI channels as sixteen squares. */
export function Channels({ value, onChange, label }: { value: number[]; onChange: (v: number[]) => void; label: string }) {
  return (
    <div className="squares num" role="group" aria-label={label}>
      {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => {
        const on = value.includes(n);
        return (
          <button key={n} className={on ? 'on' : ''} aria-pressed={on} aria-label={`Channel ${n}`} onClick={() => onChange(on ? value.filter((x) => x !== n) : [...value, n].sort((a, b) => a - b))}>
            {n}
          </button>
        );
      })}
    </div>
  );
}

export function Swatches({ value, fallback, onChange }: { value?: string; fallback: string; onChange: (v: string | undefined) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Colour">
      {TINTS.map((c) => (
        <button key={c} role="radio" aria-checked={(value ?? fallback) === c} aria-label={c} className={(value ?? fallback) === c ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c === fallback ? undefined : c)} />
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, step = 1, onChange, format = String }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <span className="stepper">
      <button aria-label="Less" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span className="num">{format(value)}</span>
      <button aria-label="More" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </span>
  );
}

const DIRS: [PortDir, string][] = [
  ['in', 'In'],
  ['out', 'Out'],
  ['thru', 'Thru'],
  ['both', 'Both'],
];

/** The jacks of a device, one line each: name, kind, direction. */
export function PortsEditor({ ports, onChange }: { ports: Port[]; onChange: (p: Port[]) => void }) {
  const set = (id: string, patch: Partial<Port>) => onChange(ports.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <div>
      <div className="chips-row above">
        {(['audio', 'midi', 'usb', 'cv'] as PortKind[]).map((k) => (
          <button key={k} className="chip" onClick={() => onChange([...ports, { id: uid(), name: `${KIND_NAMES[k]} ${ports.filter((p) => p.kind === k).length + 1}`, kind: k, dir: k === 'usb' ? 'both' : 'in' }])}>
            + {KIND_NAMES[k]}
          </button>
        ))}
        {!ports.some((p) => p.kind === 'midi') && (
          <button
            className="chip"
            title="Add a MIDI In and a MIDI Out in one go"
            onClick={() =>
              onChange([
                ...ports,
                { id: uid(), name: 'MIDI In', kind: 'midi', dir: 'in', connector: 'DIN-5' },
                { id: uid(), name: 'MIDI Out', kind: 'midi', dir: 'out', connector: 'DIN-5' },
              ])
            }
          >
            + MIDI in / out
          </button>
        )}
      </div>
      {ports.map((p) => (
        <div className="ports-edit" key={p.id}>
          <input className="field small" value={p.name} aria-label="Jack name" title={p.connector} onChange={(e) => set(p.id, { name: e.target.value })} />
          <select className="field small" value={p.kind} aria-label="Kind" onChange={(e) => set(p.id, { kind: e.target.value as PortKind })}>
            {PORT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_NAMES[k]}
              </option>
            ))}
          </select>
          <select className="field small" value={p.dir} aria-label="Direction" onChange={(e) => set(p.id, { dir: e.target.value as PortDir })}>
            {DIRS.map(([d, n]) => (
              <option key={d} value={d}>
                {n}
              </option>
            ))}
          </select>
          <button className="x" aria-label={`Remove ${p.name}`} title="Remove this jack" onClick={() => onChange(ports.filter((x) => x.id !== p.id))}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function Sources({ urls }: { urls?: string[] }) {
  const safe = (urls ?? []).filter((u) => u.startsWith('https://'));
  if (!safe.length) return null;
  return (
    <div className="sources">
      {safe.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer noopener">
          {u.replace(/^https:\/\/(www\.)?/, '')}
        </a>
      ))}
    </div>
  );
}
