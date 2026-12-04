import { useStudio } from '../model/store';
import { useIndex } from '../model/hooks';
import { pointParts } from '../model/trace';
import { DEFAULT_PRINT, type LabelPrint } from '../model/types';
import { Choices, Row, Stepper } from './controls';

/** Printable width of a landscape sheet, in mm, inside 10mm margins. */
const PAPER = { a4: { name: 'A4', w: 297, h: 210 }, letter: { name: 'Letter', w: 279.4, h: 215.9 } } as const;
const MARGIN = 10;

/**
 * Label strips for one patch bay, drawn at true size: one cell per point, as wide as the jacks are apart.
 * A row longer than the paper is cut into equal pieces to tape end to end.
 */
export function Labels() {
  const id = useStudio((s) => s.printing);
  const d = useStudio((s) => s.devices.find((x) => x.id === id));
  const ix = useIndex();
  if (!d?.bay) return null;
  const bay = d.bay;
  const p: LabelPrint = { ...DEFAULT_PRINT, ...bay.print };
  const set = (patch: Partial<LabelPrint>) => useStudio.getState().updateDevice(d.id, { bay: { ...bay, print: { ...p, ...patch } } }, 'print');
  const close = () => useStudio.getState().setPrinting(null);

  const pitch = p.span / Math.max(1, bay.channels - 1);
  const paper = PAPER[p.paper];
  const fit = Math.max(1, Math.floor((paper.w - MARGIN * 2) / pitch));
  const pieces = Math.ceil(bay.channels / fit);
  const per = Math.ceil(bay.channels / pieces);
  const chunks = Array.from({ length: pieces }, (_, i) => Array.from({ length: Math.min(per, bay.channels - i * per) }, (_, j) => i * per + j + 1));

  const strip = (row: 't' | 'b', ns: number[]) => (
    <div className="strip" key={`${row}${ns[0]}`} style={{ height: `${p.height}mm`, fontSize: `${p.text}pt` }}>
      {ns.map((n) => {
        const parts = pointParts(ix, d, row, n);
        return (
          <div className="strip-cell" key={n} style={{ width: `${pitch}mm` }}>
            {parts ? (
              <>
                <b>{parts.device}</b>
                <span>{parts.port}</span>
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="labels" role="dialog" aria-label={`Labels for ${d.name}`}>
      <style>{`@page { size: ${paper.w}mm ${paper.h}mm; margin: ${MARGIN}mm; }`}</style>
      <div className="labels-tools">
        <div className="labels-title">
          Labels for {d.name}
          <span>Measure your bay from the centre of jack 1 to the centre of jack {bay.channels}, and set it below. Print at 100%, not "fit to page", then check the ruler on the sheet.</span>
        </div>
        <Row label={`Jack 1 to ${bay.channels}`}>
          <Stepper value={p.span} min={100} max={600} step={0.5} format={(v) => `${v}mm`} onChange={(span) => set({ span })} />
        </Row>
        <Row label="Strip height">
          <Stepper value={p.height} min={4} max={20} step={0.5} format={(v) => `${v}mm`} onChange={(height) => set({ height })} />
        </Row>
        <Row label="Text size">
          <Stepper value={p.text} min={4} max={12} step={0.5} format={(v) => `${v}pt`} onChange={(text) => set({ text })} />
        </Row>
        <Row label="Paper">
          <Choices label="Paper" value={p.paper} options={[['a4', 'A4'], ['letter', 'Letter']]} onChange={(paper) => set({ paper })} />
        </Row>
        <div className="chips-row">
          <button className="chip" onClick={() => window.print()}>
            Print
          </button>
          <button className="chip" onClick={close}>
            Close
          </button>
        </div>
        <p className="note">If Print does nothing, this page is not allowed to print from where it is hosted: open Patchbay on your computer and print from there.</p>
      </div>
      <div className="labels-scroll">
        <div className="sheet-paper" style={{ width: `${paper.w}mm`, minHeight: `${paper.h}mm`, padding: `${MARGIN}mm` }}>
          <div className="sheet-head">
            {d.name} · {bay.channels} points · {pitch.toFixed(2)}mm apart
          </div>
          {(['t', 'b'] as const).map((row) => (
            <div className="strip-group" key={row}>
              <div className="strip-name">{row === 't' ? 'Top row' : 'Bottom row'}</div>
              {chunks.map((ns) => (
                <div className="strip-line" key={ns[0]}>
                  <span className="strip-range">
                    {ns[0]}–{ns[ns.length - 1]}
                  </span>
                  {strip(row, ns)}
                </div>
              ))}
            </div>
          ))}
          <div className="ruler">
            <div className="ruler-bar" />
            <span>This line is 100mm long. If it measures differently, the printer scaled the page.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
