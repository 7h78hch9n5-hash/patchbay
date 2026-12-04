import { Fragment } from 'react';
import { useStudio } from '../model/store';
import { KIND_TINT } from '../model/colors';
import { channelTable, midiChains, midiLinks } from '../model/midi';
import { Group } from './controls';

export function MidiView() {
  const devices = useStudio((s) => s.devices);
  const cables = useStudio((s) => s.cables);
  const table = channelTable(devices);
  const chains = midiChains({ devices, cables });
  const links = midiLinks({ devices, cables });
  const shared = table.filter((r) => r.shared).length;
  const hover = (id: string) => {
    const c = cables.find((x) => x.id === id);
    if (c) useStudio.getState().setHover(c.from);
  };
  const names = (list: { name: string }[]) => (list.length ? list.map((d) => d.name).join(', ') : <span className="none">–</span>);
  return (
    <>
      <Group name="Channels" tint={KIND_TINT.midi} count={shared ? `${shared} shared` : undefined}>
        <div className="midi-table">
          <span className="h">Ch</span>
          <span className="h">Listens</span>
          <span className="h">Sends</span>
          {table.map((r) => (
            <Fragment key={r.channel}>
              <span className="ch num">{r.channel}</span>
              <span className={r.shared ? 'shared' : ''} title={r.shared ? 'More than one device listens on this channel' : undefined}>
                {names(r.rx)}
              </span>
              <span>{names(r.tx)}</span>
            </Fragment>
          ))}
        </div>
        <p className="note" style={{ marginTop: 10 }}>
          Set a device's channels by selecting it. A channel in orange has more than one listener.
        </p>
      </Group>
      <Group name="Chain" tint={KIND_TINT.midi} count={links.length ? `${links.length} ${links.length === 1 ? 'cable' : 'cables'}` : undefined}>
        {!chains.length && <p className="note">No MIDI cables yet. Run one from a MIDI out to a MIDI in.</p>}
        {chains.map((c, i) => (
          <div className="list-row" key={i}>
            <span className="name">{c.map((d) => d.name).join(' → ')}</span>
          </div>
        ))}
        {links.length > 0 && <div className="sub">Cables</div>}
        {links.map((l) => (
          <div className="list-row hoverable" key={l.cable} onMouseEnter={() => hover(l.cable)} onMouseLeave={() => useStudio.getState().setHover(null)}>
            <span className="name">
              {l.from.device.name} <span className="dim">{l.from.port}</span> → {l.to.device.name} <span className="dim">{l.to.port}</span>
            </span>
          </div>
        ))}
      </Group>
    </>
  );
}
