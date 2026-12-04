import { useState } from 'react';
import { useStudio } from '../model/store';
import { useIndex } from '../model/hooks';
import { CATEGORY_TINT } from '../model/colors';
import { bayPortId, NORMAL_NAMES } from '../model/patchbay';
import { describe, normalHolds, otherEnd, pointLabel } from '../model/trace';
import { Group } from './controls';

/** Every bay point: what is wired behind it and what is patched in front. */
export function PatchList() {
  const bays = useStudio((s) => s.devices).filter((d) => d.bay);
  const ix = useIndex();
  const [q, setQ] = useState('');
  const [used, setUsed] = useState(true);
  const { setHover } = useStudio.getState();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);

  if (!bays.length) return <p className="note">No patch bays yet. Add one from Add gear.</p>;
  return (
    <>
      <div className="row">
        <input className="field" value={q} placeholder="Find a point or a piece of gear" onChange={(e) => setQ(e.target.value)} />
        <button className={`chip ${used ? 'chosen' : ''}`} aria-pressed={used} onClick={() => setUsed(!used)} title="Leave out points with nothing on them">
          In use
        </button>
      </div>
      {bays.map((bay) => {
        const rows: React.ReactNode[] = [];
        for (let n = 1; n <= bay.bay!.channels; n++)
          for (const row of ['t', 'b'] as const) {
            const wired = pointLabel(ix, bay, row, n);
            const front = otherEnd(ix, { device: bay.id, port: bayPortId(row, 'f', n) });
            const patched = front ? describe(ix, front) : '';
            if (used && !wired && !patched) continue;
            const hay = `${n} ${row === 't' ? 'top' : 'bottom'} ${wired} ${patched}`.toLowerCase();
            if (!words.every((w) => hay.includes(w))) continue;
            const mode = bay.bay!.normals[n - 1];
            const holds = normalHolds(ix, bay, n);
            rows.push(
              <div className="patch-row" key={`${row}${n}`} onMouseEnter={() => setHover({ device: bay.id, port: bayPortId(row, 'f', n) })} onMouseLeave={() => setHover(null)}>
                <div className="pt num" title={`${NORMAL_NAMES[mode]}${mode !== 'thru' && !holds ? ', broken by a patch' : ''}`}>
                  {n} {row === 't' ? 'top' : 'bot'}
                </div>
                <div title={wired}>{wired || <span className="none">–</span>}</div>
                <div title={patched}>{patched || <span className="none">{mode !== 'thru' && holds ? 'normal' : '–'}</span>}</div>
              </div>,
            );
          }
        return (
          <Group key={bay.id} name={bay.name} tint={CATEGORY_TINT.patchbay} count={`${rows.length} shown`}>
            {rows.length ? (
              <div className="patch-table">
                <div className="h">Point</div>
                <div className="h">Wired to</div>
                <div className="h">Patched to</div>
                {rows}
              </div>
            ) : (
              <p className="note">{q ? 'Nothing matches.' : 'Nothing is wired to this bay yet.'}</p>
            )}
          </Group>
        );
      })}
    </>
  );
}
