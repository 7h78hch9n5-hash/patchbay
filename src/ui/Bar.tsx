import { useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useStudio, type Layers } from '../model/store';
import { KIND_TINT } from '../model/colors';
import { NO_LOOKUPS, checkAllFirmware, exportStudio, importStudio, useChecks, useFirmwareRoute } from '../api';
import { fitStudio } from '../canvas/Canvas';
import { estimateSize, tidy } from '../model/layout';

const LAYERS: { k: keyof Layers; name: string; tint: string }[] = [
  { k: 'audio', name: 'Audio', tint: KIND_TINT.audio },
  { k: 'midi', name: 'MIDI', tint: KIND_TINT.midi },
  { k: 'usb', name: 'USB', tint: KIND_TINT.usb },
  { k: 'cv', name: 'CV', tint: KIND_TINT.cv },
  { k: 'fixed', name: 'Fixed wiring', tint: '#8a8a8a' },
];

export function Bar() {
  const flow = useReactFlow();
  const file = useRef<HTMLInputElement>(null);
  const gear = useStudio((s) => s.devices.length);
  const cables = useStudio((s) => s.cables.length);
  const layers = useStudio((s) => s.layers);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const saveState = useStudio((s) => s.saveState);
  const storage = useStudio((s) => s.storage);
  const checking = useChecks((s) => Object.values(s.busy).some(Boolean));
  const route = useFirmwareRoute();
  const s = useStudio.getState;

  const status = saveState === 'error' ? 'Not saved' : saveState === 'memory' ? 'Not kept: use Export' : `${gear} gear · ${cables} ${cables === 1 ? 'cable' : 'cables'}`;
  return (
    <div className="bar" role="toolbar" aria-label="Studio actions">
      <span
        className="status num"
        style={saveState === 'error' || saveState === 'memory' ? { color: 'var(--ctl-lfo)' } : undefined}
        title={saveState === 'memory' ? 'This browser gave the page nowhere to keep the studio. Export it before closing.' : saveState === 'error' ? storage === 'cloud' ? 'The last change could not be saved. Check the connection; the next change tries again.' : 'The last change could not be saved. Is the server still running?' : storage === 'browser' ? 'Saved in this browser only' : storage === 'cloud' ? 'Kept with this page: the same studio on your phone and your computer' : 'Saved to data/studio.json'}
      >
        {status}
      </span>
      <button onClick={() => s().setSection('add')}>Add gear</button>
      <span className="divider" />
      {LAYERS.map((l) => (
        <button key={l.k} className={layers[l.k] ? 'on' : ''} aria-pressed={layers[l.k]} title={`Show or hide ${l.name.toLowerCase()} cables`} onClick={() => s().toggleLayer(l.k)}>
          <span className="kdot" style={{ background: l.tint }} />
          {l.name}
        </button>
      ))}
      <span className="divider" />
      <button onClick={() => fitStudio(flow)}>Fit</button>
      <button
        disabled={gear === 0}
        title="Arrange every card in tidy columns by type. Undo puts them back."
        onClick={() => {
          const st = s();
          const at = tidy(
            st.devices.map((d) => {
              const m = flow.getInternalNode(d.id)?.measured;
              const est = estimateSize(d, st.card.width, st.card.row);
              return { id: d.id, category: d.category, w: m?.width ?? est.w, h: m?.height ?? est.h };
            }),
          );
          st.moveDevices(st.devices.map((d) => ({ id: d.id, ...(at.get(d.id) ?? { x: d.x, y: d.y }) })));
          setTimeout(() => fitStudio(flow), 80);
        }}
      >
        Tidy
      </button>
      <button disabled={!canUndo} onClick={() => s().undo()} title="⌘Z">
        Undo
      </button>
      <button disabled={!canRedo} onClick={() => s().redo()} title="⇧⌘Z">
        Redo
      </button>
      <span className="divider" />
      <button
        disabled={checking || gear === 0 || route === 'none'}
        title={route === 'none' ? NO_LOOKUPS : undefined}
        onClick={() => {
          s().setSection('firmware');
          checkAllFirmware();
        }}
      >
        {checking ? 'Checking…' : 'Check firmware'}
      </button>
      <span className="divider" />
      <button onClick={exportStudio}>Export</button>
      <button onClick={() => file.current?.click()}>Import</button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importStudio(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
