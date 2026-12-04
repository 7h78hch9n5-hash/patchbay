import { useStudio } from '../model/store';
import { FIRMWARE_WORDS, firmwareState } from '../model/firmware';
import type { Device } from '../model/types';
import { NO_LOOKUPS, checkAllFirmware, checkFirmware, useChecks } from '../api';
import { Group, Row } from './controls';

const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** A device's firmware: what is installed (typed by hand), what was found, and a button to look. */
export function FirmwareBlock({ d }: { d: Device }) {
  const busy = useChecks((s) => !!s.busy[d.id]);
  const error = useChecks((s) => s.error);
  const { updateDevice } = useStudio.getState();
  const offline = useStudio((s) => s.storage === 'browser');
  const state = firmwareState(d.firmware);
  const f = d.firmware;
  return (
    <>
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
        <button className="chip" disabled={busy || offline || !(d.model || d.maker)} title={offline ? NO_LOOKUPS : undefined} onClick={() => checkFirmware(d.id)}>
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
  const { select, fly } = useStudio.getState();
  const offline = useStudio((s) => s.storage === 'browser');
  const updates = devices.filter((d) => firmwareState(d.firmware) === 'update');
  return (
    <>
      <p className="note">Checks read each maker's download page. Type the version you have installed on each device; a warm dot marks the ones with something newer.</p>
      <div className="chips-row">
        <button className="chip" disabled={anyBusy || offline || !devices.length} onClick={checkAllFirmware}>
          {anyBusy ? 'Checking…' : 'Check all'}
        </button>
      </div>
      {offline && <p className="note">{NO_LOOKUPS}</p>}
      {error && !anyBusy && <p className="note warn">{error}</p>}
      <Group name="Gear" tint="var(--ctl-lfo)" count={updates.length ? `${updates.length} to update` : devices.length}>
        {!devices.length && <p className="note">No gear yet.</p>}
        {devices.map((d) => {
          const state = firmwareState(d.firmware);
          const f = d.firmware;
          return (
            <button
              className="list-row"
              key={d.id}
              onClick={() => {
                select({ type: 'device', id: d.id });
                fly(d.id);
              }}
            >
              {state === 'update' && <span className="here" />}
              <span className="name">{d.name}</span>
              <span className="meta num" style={state === 'update' ? { color: 'var(--ctl-lfo)' } : undefined}>
                {busy[d.id] ? 'Checking…' : f.latest ? `${f.installed ?? '?'} → ${f.latest} · ${FIRMWARE_WORDS[state]}` : f.checkedAt ? 'None found' : 'Not checked'}
              </span>
            </button>
          );
        })}
      </Group>
    </>
  );
}
