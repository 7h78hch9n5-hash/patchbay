import { useStudio } from '../model/store';
import { CATEGORY_TINT } from '../model/colors';
import { CATEGORIES, type Device } from '../model/types';
import { needsUpdate } from '../model/firmware';
import { Group } from './controls';
import { FindAll } from './FindJacks';

export function DeviceRow({ d, meta }: { d: Device; meta?: string }) {
  const { select, fly } = useStudio.getState();
  return (
    <button
      className="list-row"
      onClick={() => {
        select({ type: 'device', id: d.id });
        fly(d.id);
      }}
    >
      <span className="name">{d.name}</span>
      {needsUpdate(d) && <span className="here" title="Firmware update available" />}
      <span className="meta">{meta ?? (d.bay ? `${d.bay.channels} points` : [d.maker, d.model].filter(Boolean).join(' '))}</span>
    </button>
  );
}

export function GearList() {
  const devices = useStudio((s) => s.devices);
  const setSection = useStudio((s) => s.setSection);
  if (!devices.length)
    return (
      <>
        <p className="note">Your studio is empty.</p>
        <div className="chips-row">
          <button className="chip chosen" onClick={() => setSection('add')}>
            Add gear
          </button>
        </div>
      </>
    );
  return (
    <>
      <FindAll />
      {CATEGORIES.map((c) => {
        const list = devices.filter((d) => d.category === c.id);
        if (!list.length) return null;
        return (
          <Group key={c.id} name={c.plural} tint={CATEGORY_TINT[c.id]} count={list.length}>
            {list.map((d) => (
              <DeviceRow key={d.id} d={d} />
            ))}
          </Group>
        );
      })}
    </>
  );
}
