import { useEffect } from 'react';
import { Canvas } from './canvas/Canvas';
import { Bar } from './ui/Bar';
import { Sheet } from './ui/Sheet';
import { Labels } from './ui/Labels';
import { useStudio } from './model/store';

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

export function App() {
  const toast = useStudio((s) => s.toast);
  const sheetOpen = useStudio((s) => s.sheetOpen);
  const printing = useStudio((s) => !!s.printing);
  const empty = useStudio((s) => s.loaded && s.devices.length === 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'k') {
        e.preventDefault();
        return s.setSection('search');
      }
      if (typing(e)) return;
      if (mod && k === 'z') {
        e.preventDefault();
        e.shiftKey ? s.redo() : s.undo();
      } else if (mod && k === 'y') {
        e.preventDefault();
        s.redo();
      } else if (mod && k === 'd' && s.selection?.type === 'device') {
        e.preventDefault();
        s.duplicateDevice(s.selection.id);
      } else if (k === '/' && !mod) {
        e.preventDefault();
        s.setSection('search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`app ${sheetOpen ? 'sheet-open' : ''} ${printing ? 'printing' : ''}`}>
      <Canvas />
      {empty && (
        <div className="empty">
          <div>
            Nothing here yet.
            <br />
            Add gear from the bar to start your studio.
          </div>
        </div>
      )}
      <Bar />
      <Sheet />
      <div className="hint">Drag from jack to jack to run a cable · Alt places off the grid · Middle or right drag pans</div>
      {printing && <Labels />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
