# Charts

The code that draws charts, shared by blocks (`src/blocks/`) and interactive pages
(`src/interactives/`). It takes data as props and arguments, and never loads or saves it.

- `choropleth/` — regions shaded by a value, from an SVG: `resolveInlineSvgMap` reads the SVG,
  `InteractiveMapClient` draws it on the page and `drawInteractiveMapSVG` as a picture. The
  Interactive Map block's fields, feed converters and stored feed picture are in
  `src/blocks/InteractiveMap/`.
- `drilldown/` — the engine behind drilldown pages: an overview map whose regions open into their
  children and records. Profiles, geometry, feeds and snapshots are in `src/interactives/`.
- `whip-count/` — the whip count: its data format (`parseWhipCount`, `model.ts`), one layout
  (`layout.ts`) for the page and the picture, and `WhipCount`. Its page, link preview, loader
  and snapshot are in `src/interactives/whip-count/`.
- `picture/` — charts as standalone SVGs and PNGs: the SVG sanitizer, text and logo helpers
  (`svg.ts`), saving from the browser (`save.ts`) and the frame of the link preview cards.
- `Sources.tsx`, `Info.tsx` — the attribution strip under a chart, and its notes.

Imports go one way: blocks and interactives import charts. Charts import `@/components`,
`@/utilities`, the `use-mobile` hook and types from `@/payload-types`, and nothing else of the
site's (`__tests__/imports.test.ts`). What a chart needs from the site comes in as a prop.
