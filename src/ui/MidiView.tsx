import { Fragment, useState } from 'react';
import { useStudio } from '../model/store';
import { KIND_TINT } from '../model/colors';
import { channelTable, midiChains, midiLinks } from '../model/midi';
import { Channels, Group, Row } from './controls';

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
  const [open, setOpen] = useState<string | null>(null);
  const gear = devices.filter((d) => !d.bay);
  const { updateDevice } = useStudio.getState();
  const short = (list: number[]) => (list.length ? list.join(' ') : '–');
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
          A channel in orange has more than one listener. Set each device's channels below.
        </p>
      </Group>
      <Group name="Devices" tint={KIND_TINT.midi} count={gear.length}>
        {!gear.length && <p className="note">No gear yet.</p>}
        {gear.map((d) => (
          <Fragment key={d.id}>
            <button className="list-row" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
              <span className="name">{d.name}</span>
              <span className="meta num">
                in {short(d.midi.rx)} · out {short(d.midi.tx)}
              </span>
            </button>
            {open === d.id && (
              <div className="midi-edit">
                <Row label="Listens on">
                  <Channels label={`${d.name} receive channels`} value={d.midi.rx} onChange={(rx) => updateDevice(d.id, { midi: { ...d.midi, rx } })} />
                </Row>
                <Row label="Sends on">
                  <Channels label={`${d.name} send channels`} value={d.midi.tx} onChange={(tx) => updateDevice(d.id, { midi: { ...d.midi, tx } })} />
                </Row>
              </div>
            )}
          </Fragment>
        ))}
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
