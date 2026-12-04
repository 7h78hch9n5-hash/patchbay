import { useStudio, type Section } from '../model/store';
import { needsUpdate } from '../model/firmware';
import { Inspector } from './Inspector';
import { AddGear } from './AddGear';
import { GearList } from './GearList';
import { MidiView } from './MidiView';
import { PatchList } from './PatchList';
import { FirmwareView } from './FirmwareView';
import { Search } from './Search';
import { CardStyle } from './CardStyle';

const SECTIONS: { id: Section; name: string; icon: React.ReactNode }[] = [
  { id: 'search', name: 'Search', icon: <><circle cx="8" cy="8" r="4.5" /><path d="M11.5 11.5 15 15" /></> },
  { id: 'inspector', name: 'Selected', icon: <><path d="M3 5h5M12 5h3M3 13h2M9 13h6" /><circle cx="10" cy="5" r="1.8" /><circle cx="7" cy="13" r="1.8" /></> },
  { id: 'add', name: 'Add gear', icon: <path d="M9 3.5v11M3.5 9h11" /> },
  { id: 'gear', name: 'Gear', icon: <><rect x="3" y="3" width="5" height="5" rx="1.2" /><rect x="10" y="3" width="5" height="5" rx="1.2" /><rect x="3" y="10" width="5" height="5" rx="1.2" /><rect x="10" y="10" width="5" height="5" rx="1.2" /></> },
  { id: 'midi', name: 'MIDI', icon: <><circle cx="9" cy="9" r="6" /><circle cx="6" cy="9.5" r=".6" /><circle cx="7.2" cy="11.8" r=".6" /><circle cx="9" cy="12.6" r=".6" /><circle cx="10.8" cy="11.8" r=".6" /><circle cx="12" cy="9.5" r=".6" /></> },
  { id: 'patch', name: 'Patch list', icon: <><path d="M3 5h12M3 9h12M3 13h12" /><circle cx="6" cy="5" r="1.2" /><circle cx="11" cy="9" r="1.2" /><circle cx="8" cy="13" r="1.2" /></> },
  { id: 'firmware', name: 'Firmware', icon: <><rect x="5" y="5" width="8" height="8" rx="1.5" /><path d="M7.5 3v2M10.5 3v2M7.5 13v2M10.5 13v2M3 7.5h2M3 10.5h2M13 7.5h2M13 10.5h2" /></> },
  { id: 'style', name: 'Card style', icon: <><rect x="3" y="4" width="12" height="10" rx="2.5" /><path d="M5.5 7h4M5.5 10.5h7" /></> },
];

export function Sheet() {
  const section = useStudio((s) => s.section);
  const open = useStudio((s) => s.sheetOpen);
  const updates = useStudio((s) => s.devices.some(needsUpdate));
  const { setSection, setSheetOpen } = useStudio.getState();
  const current = SECTIONS.find((x) => x.id === section)!;

  return (
    <aside className={`sheet ${open ? '' : 'closed'}`} aria-label="Studio panel">
      <nav className="rail" aria-label="Sections">
        {SECTIONS.map((x) => (
          <button key={x.id} className={open && x.id === section ? 'on' : ''} title={x.name} aria-label={x.name} aria-current={open && x.id === section} onClick={() => (open && x.id === section ? setSheetOpen(false) : setSection(x.id))}>
            <svg viewBox="0 0 18 18">{x.icon}</svg>
            {x.id === 'firmware' && updates && <span className="badge" />}
          </button>
        ))}
        <span className="spacer" />
        <button title={open ? 'Hide the panel' : 'Show the panel'} aria-label={open ? 'Hide the panel' : 'Show the panel'} onClick={() => setSheetOpen(!open)}>
          <svg viewBox="0 0 18 18">{open ? <path d="M7 4.5 11.5 9 7 13.5" /> : <path d="M11 4.5 6.5 9 11 13.5" />}</svg>
        </button>
      </nav>
      {open && (
        <div className="col">
          <div className="col-head">
            <div className="col-title">
              Patchbay
              <span>{current.name}</span>
            </div>
          </div>
          <div className="col-body">
            {section === 'inspector' && <Inspector />}
            {section === 'add' && <AddGear />}
            {section === 'gear' && <GearList />}
            {section === 'midi' && <MidiView />}
            {section === 'patch' && <PatchList />}
            {section === 'firmware' && <FirmwareView />}
            {section === 'search' && <Search />}
            {section === 'style' && <CardStyle />}
          </div>
        </div>
      )}
    </aside>
  );
}
