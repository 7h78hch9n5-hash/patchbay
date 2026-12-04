import { useStudio } from '../model/store';
import { FIRMWARE_WORDS, firmwareState, needsUpdate, watched } from '../model/firmware';
import type { Device } from '../model/types';
import { NO_LOOKUPS, checkAllFirmware, checkFirmware, hasWeekly, setWeekly, useChecks, useFirmwareRoute, usePage } from '../api';
import { Choices, Group, Row } from './controls';

const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** A device's firmware: what is installed (typed by hand), what was found, and a button to look. */
export function FirmwareBlock({ d }: { d: Device }) {
  const busy = useChecks((s) => !!s.busy[d.id]);
  const error = useChecks((s) => s.error);
  const { updateDevice } = useStudio.getState();
  const offline = useFirmwareRoute() === 'none';
  const f = d.firmware;
  const state = firmwareState(f);
  return (
    <>
      <Row label="Check for updates">
        <Choices label="Check for updates" value={watched(d) ? 'on' : 'off'} options={[['on', 'Yes'], ['off', 'No']]} onChange={(v) => updateDevice(d.id, { firmware: { ...f, watch: v === 'on' } })} />
      </Row>
      <Row label="Installed">
        <input className="field" value={f.installed ?? ''} placeholder="e.g. 1.32" onChange={(e) => updateDevice(d.id, { firmware: { ...f, installed: e.target.value || undefined } }, 'fw')} />
      </Row>
      <Row label="Latest found">
        <span className="value num" style={state === 'update' ? { color: 'var(--ctl-lfo)' } : undefined}>
          {f.latest ? `${f.latest} · ${FIRMWARE_WORDS[state]}` : f.checkedAt ? 'None found' : 'Not checked'}
        </span>
      </Row>
      {f.note && <p className="note">{f.note}</p>}
      {state === 'check' && <p className="note">{f.installed ? 'These two versions cannot be compared automatically.' : 'Type the installed version above to compare.'}</p>}
      <div className="chips-row">
        <button className="chip" disabled={busy || offline || !(d.model || d.maker || d.name)} title={offline ? NO_LOOKUPS : undefined} onClick={() => checkFirmware(d.id)}>
          {busy ? 'Checking…' : 'Check firmware'}
        </button>
        {f.url?.startsWith('https://') && (
          <a className="tag" href={f.url} target="_blank" rel="noreferrer noopener">
            Download page
          </a>
        )}
        {f.checkedAt && <span className="tag">Checked {when(f.checkedAt)}</span>}
      </div>
      {error && !busy && <p className="note warn">{error}</p>}
    </>
  );
}

export function FirmwareView() {
  const devices = useStudio((s) => s.devices).filter((d) => d.category !== 'patchbay');
  const busy = useChecks((s) => s.busy);
  const error = useChecks((s) => s.error);
  const anyBusy = Object.values(busy).some(Boolean);
  const { select, fly, updateDevice } = useStudio.getState();
  const route = useFirmwareRoute();
  const offline = route === 'none';
  const weekly = usePage((s) => s.weekly);
  const weeklyBusy = usePage((s) => s.weeklyBusy);
  const updates = devices.filter(needsUpdate);
  const picked = devices.filter(watched);
  return (
    <>
      <p className="note">Tick the gear to keep an eye on. Checks read each maker's download page. Type the version you have installed on each device; a warm dot marks the ones with something newer.</p>
      <div className="chips-row">
        <button className="chip" disabled={anyBusy || offline || !picked.length} onClick={checkAllFirmware}>
          {anyBusy ? 'Checking…' : `Check selected (${picked.length})`}
        </button>
      </div>
      {offline && <p className="note">{NO_LOOKUPS}</p>}
      {route === 'cloud' && <p className="note">A check here runs as a Claude session in the cloud, which searches the web and sends back what it finds. It takes a minute or two and counts against your Claude usage.</p>}
      {route === 'memory' && <p className="note warn">Checks here come from Claude's memory, which may be out of date. Confirm on the maker's site before updating.</p>}
      {route === 'cloud' && hasWeekly() && (
        <Row label="Check every week">
          <Choices label="Check every week" value={weekly ? 'on' : 'off'} options={[['on', weeklyBusy && !weekly ? '…' : 'Yes'], ['off', weeklyBusy && weekly ? '…' : 'No']]} onChange={(v) => setWeekly(v === 'on')} />
        </Row>
      )}
      {error && !anyBusy && <p className="note warn">{error}</p>}
      <Group name="Gear" tint="var(--ctl-lfo)" count={updates.length ? `${updates.length} to update` : devices.length}>
        {!devices.length && <p className="note">No gear yet.</p>}
        {devices.map((d) => {
          const state = firmwareState(d.firmware);
          const f = d.firmware;
          const on = watched(d);
          return (
            <div className={`list-row hoverable ${on ? '' : 'off'}`} key={d.id}>
              <button
                className={`tick ${on ? 'on' : ''}`}
                role="checkbox"
                aria-checked={on}
                aria-label={`Check ${d.name} for updates`}
                title={on ? 'Included in checks. Click to leave out.' : 'Left out of checks. Click to include.'}
                onClick={() => updateDevice(d.id, { firmware: { ...f, watch: !on } })}
              />
              <button
                className="row-main"
                onClick={() => {
                  select({ type: 'device', id: d.id });
                  fly(d.id);
                }}
              >
                <span className="name">{d.name}</span>
                {on && state === 'update' && <span className="here" />}
                <span className="meta num" style={on && state === 'update' ? { color: 'var(--ctl-lfo)' } : undefined}>
                  {!on ? 'Not watched' : busy[d.id] ? 'Checking…' : f.latest ? `${f.installed ?? '?'} → ${f.latest} · ${FIRMWARE_WORDS[state]}` : f.checkedAt ? 'None found' : 'Not checked'}
                </span>
              </button>
            </div>
          );
        })}
      </Group>
    </>
  );
}
