# Patchbay

A free canvas for a home studio: gear as blocks, cables dragged from jack to jack, patch bays with real normalling, MIDI channels, and firmware checks.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. The studio is saved to `data/studio.json` as you work (the last good copy is kept beside it as `studio.json.bak`). The first run starts from `data/studio.example.json`; delete the example blocks or use Import.

For a single process without the dev tools:

```bash
npm run build
```

```bash
npm start
```

Then open http://localhost:8787.

## Without the server

The built app (`dist/`) also runs on its own, from any static host or as a hosted page: it then starts from the example, keeps the studio in that browser only, and the web lookups are off. On a phone the panel is a bottom sheet and a finger pans the canvas.

## Looking things up

"Look up its jacks" and "Check firmware" ask Claude to read the maker's pages on the web. They need Anthropic credentials on this machine, either of:

- `ant auth login`, or
- an API key in `.env` (copy `.env.example`).

Without them everything else works, and gear is entered by hand. Each lookup is a paid API call; found specs are remembered in `data/spec-cache.json`, firmware is checked only when you ask.

## Using it

- **Add gear** on the bar: pick the kind, type maker and model, look it up, correct the jacks, add.
- **Cables**: drag from any jack to another. A drop that cannot work says why. Select a cable to colour or label it; Delete unplugs it.
- **Patch bays**: square jacks on the outer edges are the rear (wire gear to them once), round jacks are the front. Point labels come from the rear wiring. The mark between a pair is its normal; click it to step through normalled, half-normalled and thru.
- **Trace**: hover a jack, or select a cable, and the whole signal path lights up, through bays and normals.
- **Grid**: blocks snap to an invisible 16px grid; hold Alt to place freely. Drag on empty canvas to select several; middle or right drag pans; scroll pans, pinch or Ctrl-scroll zooms.
- **Panel**: Search (`/` or ⌘K), the selected thing, Add gear, Gear, MIDI (channel table and chain), Patch list (every bay point), Firmware.
- ⌘Z / ⇧⌘Z undo and redo, ⌘D duplicates the selected block.

## Layout of the code

- `src/model/`: the studio's data and rules, no UI: types, patch bay jacks and normalling (`patchbay.ts`, `trace.ts`), what may connect (`validate.ts`), MIDI tables (`midi.ts`), version compare (`firmware.ts`), the store with undo (`store.ts`).
- `src/canvas/`: the canvas on `@xyflow/react`: blocks, jacks, cables.
- `src/ui/`: the floating bar and the panel.
- `src/styles/tokens.css`: the Confluence design system's tokens (quiet look).
- `server/`: saves the studio file; `lookup.ts` and `claude.ts` do the web lookups.

```bash
npm test
```
