import { useStudio } from '../model/store';
import { KIND_NAMES, type Device } from '../model/types';
import { FROM_MEMORY, NO_LOOKUPS, acceptAllFinds, acceptFind, dismissFind, findJacks, findJacksForAll, lacksMidi, toggleFound, useFinds, useLookups } from '../api';
import { Group } from './controls';

const DIR = { in: 'in', out: 'out', thru: 'thru', both: 'in and out' } as const;

/** What a lookup found for a device already on the canvas, to accept or not. Only missing jacks are offered. */
export function Found({ d }: { d: Device }) {
  const f = useFinds((s) => s.finds[d.id]);
  if (!f || f.state === 'busy') return null;
  if (f.state === 'error') return <p className="note warn">{f.error}</p>;
  if (f.state === 'none')
    return (
      <p className="note">
        Nothing sure was found for {d.model || d.name}. {f.result?.note} Fill in its maker and model and try again, or add jacks by hand.
      </p>
    );
  const r = f.result!;
  const picked = f.add.filter((_, i) => !f.skip[i]).length;
  const channels = !d.midi.rx.length && !d.midi.tx.length && (r.midi.rx.length || r.midi.tx.length);
  return (
    <div className="found">
      <p className="note">
        Read as {[r.maker, r.model].filter(Boolean).join(' ')}. {f.add.length ? 'Untick anything that is wrong. Jacks already on the card stay as they are.' : 'Every jack found is already on the card.'}
      </p>
      {r.via === 'memory' && <p className="note warn">{FROM_MEMORY}</p>}
      {r.note && <p className="note">{r.note}</p>}
      {f.add.map((p, i) => (
        <div className={`list-row ${f.skip[i] ? 'off' : ''}`} key={i}>
          <button className={`tick ${f.skip[i] ? '' : 'on'}`} role="checkbox" aria-checked={!f.skip[i]} aria-label={`Add ${p.name}`} onClick={() => toggleFound(d.id, i)} />
          <span className="name">{p.name}</span>
          <span className="meta">
            {KIND_NAMES[p.kind]} {DIR[p.dir]}
          </span>
        </div>
      ))}
      {channels ? (
        <p className="note">
          MIDI channels: listens on {r.midi.rx.join(', ') || 'none'}, sends on {r.midi.tx.join(', ') || 'none'}.
        </p>
      ) : null}
      <div className="chips-row">
        <button className="chip chosen" onClick={() => acceptFind(d.id)}>
          {picked ? `Add ${picked} ${picked === 1 ? 'jack' : 'jacks'}` : 'Keep the name'}
        </button>
        <button className="chip quiet" onClick={() => dismissFind(d.id)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** In the inspector: look this one device up. */
export function FindJacks({ d }: { d: Device }) {
  const lookups = useLookups();
  const busy = useFinds((s) => s.finds[d.id]?.state === 'busy');
  return (
    <>
      <div className="chips-row above">
        <button className="chip" disabled={busy || lookups === 'none' || !(d.model || d.name).trim()} title={lookups === 'none' ? NO_LOOKUPS : 'Look this device up and offer the jacks it is missing'} onClick={() => findJacks(d.id)}>
          {busy ? 'Looking…' : 'Find its jacks'}
        </button>
      </div>
      <Found d={d} />
    </>
  );
}

/** In the gear list: every card that has no MIDI or USB jack yet. */
export function FindAll() {
  const devices = useStudio((s) => s.devices);
  const finds = useFinds((s) => s.finds);
  const all = useFinds((s) => s.all);
  const lookups = useLookups();
  const todo = devices.filter(lacksMidi);
  const open = devices.filter((d) => finds[d.id] && finds[d.id].state !== 'busy');
  const ready = open.filter((d) => finds[d.id].state === 'ready').length;
  if (!todo.length && !open.length) return null;
  return (
    <Group name="Missing jacks" count={todo.length || undefined}>
      {todo.length > 0 && (
        <p className="note">
          {todo.length} {todo.length === 1 ? 'card has' : 'cards have'} no MIDI or USB jack. Look them up to add what is missing: MIDI, USB, CV and any audio jacks not on the card.
        </p>
      )}
      <div className="chips-row">
        {todo.length > 0 && (
          <button className="chip" disabled={all || lookups === 'none'} title={lookups === 'none' ? NO_LOOKUPS : undefined} onClick={findJacksForAll}>
            {all ? 'Looking…' : `Find jacks for all (${todo.length})`}
          </button>
        )}
        {ready > 1 && (
          <button className="chip chosen" onClick={acceptAllFinds}>
            Accept all ({ready})
          </button>
        )}
      </div>
      {lookups === 'none' && <p className="note">{NO_LOOKUPS}</p>}
      {open.map((d) => (
        <div key={d.id}>
          <div className="sub">{d.name}</div>
          <Found d={d} />
        </div>
      ))}
    </Group>
  );
}
