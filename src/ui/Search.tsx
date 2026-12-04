import { useEffect, useRef, useState } from 'react';
import { useStudio } from '../model/store';
import { useIndex } from '../model/hooks';
import { CATEGORIES } from '../model/types';
import { describe } from '../model/trace';
import { Group } from './controls';
import { DeviceRow } from './GearList';

export function Search() {
  const devices = useStudio((s) => s.devices);
  const cables = useStudio((s) => s.cables);
  const ix = useIndex();
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const cat = (id: string) => CATEGORIES.find((c) => c.id === id)!.name;

  const gear = words.length ? devices.filter((d) => has(`${d.name} ${d.maker} ${d.model} ${cat(d.category)} ${d.notes ?? ''}`)) : [];
  const jacks = words.length ? devices.flatMap((d) => d.ports.filter((p) => has(`${d.name} ${p.name} ${p.kind}`) && !gear.includes(d)).map((p) => ({ d, p }))).slice(0, 40) : [];
  const found = words.length ? cables.filter((c) => has(`${c.label ?? ''} ${describe(ix, c.from)} ${describe(ix, c.to)}`)).slice(0, 40) : [];
  const total = gear.length + jacks.length + found.length;

  return (
    <>
      <div className="row">
        <input ref={input} className="field" value={q} placeholder="Gear, jacks, cable labels" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
        <span className="value num">{words.length ? (total ? `${total} found` : 'Nothing matches') : ''}</span>
      </div>
      {!words.length && <p className="note">Search everything in the studio. Press / anywhere to come here.</p>}
      {gear.length > 0 && (
        <Group name="Gear" count={gear.length}>
          {gear.map((d) => (
            <DeviceRow key={d.id} d={d} />
          ))}
        </Group>
      )}
      {jacks.length > 0 && (
        <Group name="Jacks" count={jacks.length}>
          {jacks.map(({ d, p }) => (
            <DeviceRow key={`${d.id}:${p.id}`} d={d} meta={p.name} />
          ))}
        </Group>
      )}
      {found.length > 0 && (
        <Group name="Cables" count={found.length}>
          {found.map((c) => (
            <div className="list-row hoverable" key={c.id} onMouseEnter={() => useStudio.getState().setHover(c.from)} onMouseLeave={() => useStudio.getState().setHover(null)}>
              <span className="name">
                {describe(ix, c.from)} → {describe(ix, c.to)}
              </span>
              {c.label && <span className="meta">{c.label}</span>}
            </div>
          ))}
        </Group>
      )}
    </>
  );
}
