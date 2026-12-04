import { useState } from 'react';
import { newBay, newDevice, useStudio } from '../model/store';
import { CATEGORY_TINT } from '../model/colors';
import { CATEGORIES, type Category, type NormalMode, type Port } from '../model/types';
import { FROM_MEMORY, NO_LOOKUPS, lookupSpec, toPorts, useLookups, type LookupResult } from '../api';
import { Choices, Group, PortsEditor, Row, Sources, Stepper } from './controls';

type Draft = { ports: Port[]; result?: LookupResult };

export function AddGear() {
  const [category, setCategory] = useState<Category>('synth');
  const [maker, setMaker] = useState('');
  const [model, setModel] = useState('');
  const [bayName, setBayName] = useState('');
  const [channels, setChannels] = useState(24);
  const [mode, setMode] = useState<NormalMode>('half');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const { addDevice, say } = useStudio.getState();
  const lookups = useLookups();
  const offline = lookups === 'none';
  const tint = CATEGORY_TINT[category];

  const lookUp = async () => {
    setBusy(true);
    setError(null);
    setDraft(null);
    try {
      const r = await lookupSpec(maker.trim(), model.trim(), CATEGORIES.find((c) => c.id === category)!.name);
      setDraft({ ports: toPorts(r.ports), result: r });
      if (!r.found) setError('No spec was found for that model. Check the spelling, or add its jacks by hand below.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const r = draft?.result;
    addDevice({
      ...newDevice(category, (r?.found && r.maker) || maker.trim(), (r?.found && r.model) || model.trim(), draft?.ports ?? []),
      midi: r?.found ? r.midi : { rx: [], tx: [] },
      specSources: r?.sources.length ? r.sources : undefined,
    });
    say('Added. Drag it where it belongs.');
    setDraft(null);
    setModel('');
    setError(null);
  };

  return (
    <>
      <Group name="What is it" tint={tint}>
        <Choices
          label="Kind of gear"
          stack
          value={category}
          options={CATEGORIES.map((c) => [c.id, c.name] as [Category, string])}
          onChange={(c) => {
            setCategory(c);
            setDraft(null);
            setError(null);
          }}
        />
      </Group>

      {category === 'patchbay' ? (
        <Group name="Patch bay" tint={tint}>
          <Row label="Name">
            <input className="field" value={bayName} placeholder="Bay A" onChange={(e) => setBayName(e.target.value)} />
          </Row>
          <Row label="Points a row">
            <Stepper value={channels} min={4} max={48} step={4} onChange={setChannels} />
          </Row>
          <Row label="Every point">
            <Choices
              label="Normalling"
              value={mode}
              options={[
                ['normal', 'Normalled'],
                ['half', 'Half-normalled'],
                ['thru', 'Thru'],
              ]}
              onChange={setMode}
            />
          </Row>
          <p className="note">Two rows, front and rear. Each point's normal can be changed on the bay afterwards.</p>
          <div className="chips-row">
            <button
              className="chip chosen"
              onClick={() => {
                addDevice(newBay(bayName.trim(), channels, mode));
                setBayName('');
              }}
            >
              Add patch bay
            </button>
          </div>
        </Group>
      ) : (
        <Group name="Which one" tint={tint}>
          <Row label="Maker">
            <input className="field" value={maker} placeholder="Korg" onChange={(e) => setMaker(e.target.value)} />
          </Row>
          <Row label="Model">
            <input className="field" value={model} placeholder="Minilogue XD" onChange={(e) => setModel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && model.trim() && !busy && !offline && lookUp()} />
          </Row>
          <div className="chips-row">
            <button className="chip chosen" disabled={busy || offline || !model.trim()} onClick={lookUp}>
              {busy ? 'Looking up…' : 'Look up its jacks'}
            </button>
            <button className="chip" disabled={busy || !(model.trim() || maker.trim())} onClick={() => setDraft({ ports: [] })}>
              Enter by hand
            </button>
          </div>
          {offline && <p className="note">{NO_LOOKUPS}</p>}
          {busy && <p className="note">{lookups === 'memory' ? 'Asking Claude. This can take a minute.' : "Reading the maker's spec page and manual. This can take a minute."}</p>}
          {error && <p className="note warn">{error}</p>}
        </Group>
      )}

      {draft && category !== 'patchbay' && (
        <Group name="Check its jacks" tint={tint} count={draft.ports.length}>
          {draft.result?.found && (
            <p className="note">
              Found {draft.result.maker} {draft.result.model}. Correct anything that is wrong before it goes on the canvas.
            </p>
          )}
          {draft.result?.found && draft.result.via === 'memory' && <p className="note warn">{FROM_MEMORY}</p>}
          {draft.result?.note && <p className="note">{draft.result.note}</p>}
          <PortsEditor ports={draft.ports} onChange={(ports) => setDraft({ ...draft, ports })} />
          {draft.result?.sources.length ? (
            <>
              <div className="sub">Read from</div>
              <Sources urls={draft.result.sources} />
            </>
          ) : null}
          <div className="chips-row">
            <button className="chip chosen" onClick={add}>
              Add to canvas
            </button>
            <button className="chip quiet" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </Group>
      )}
    </>
  );
}
