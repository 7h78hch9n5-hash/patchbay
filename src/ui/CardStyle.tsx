import { useStudio } from '../model/store';
import { DEFAULT_CARD, type CardStyle as Style } from '../model/types';
import { Choices, Group, Row, Stepper } from './controls';

const SIZES: { key: Exclude<keyof Style, 'caps'>; label: string; min: number; max: number; step?: number }[] = [
  { key: 'name', label: 'Name size', min: 12, max: 24 },
  { key: 'text', label: 'Text size', min: 9, max: 14 },
  { key: 'width', label: 'Width', min: 192, max: 352, step: 16 },
  { key: 'radius', label: 'Corner radius', min: 0, max: 24, step: 2 },
  { key: 'row', label: 'Row height', min: 16, max: 28 },
  { key: 'jack', label: 'Jack size', min: 8, max: 14 },
];

/** How every card on the canvas is drawn. Saved with the studio. */
export function CardStyle() {
  const card = useStudio((s) => s.card);
  const setCard = useStudio((s) => s.setCard);
  const changed = (Object.keys(DEFAULT_CARD) as (keyof Style)[]).some((k) => card[k] !== DEFAULT_CARD[k]);
  return (
    <>
      <p className="note">These apply to every card on the canvas. The patch bay takes the name, text and corner settings; its width follows its number of points.</p>
      <Group name="Card" tint="var(--ctl-tint-3)">
        {SIZES.map((x) => (
          <Row label={x.label} key={x.key}>
            <Stepper value={card[x.key]} min={x.min} max={x.max} step={x.step} format={(v) => `${v}px`} onChange={(v) => setCard({ [x.key]: v })} />
          </Row>
        ))}
        <Row label="Name">
          <Choices label="Name case" value={card.caps ? 'caps' : 'typed'} options={[['caps', 'Capitals'], ['typed', 'As typed']]} onChange={(v) => setCard({ caps: v === 'caps' })} />
        </Row>
        <div className="chips-row">
          <button className="chip" disabled={!changed} onClick={() => setCard(null)}>
            Reset
          </button>
        </div>
      </Group>
    </>
  );
}
