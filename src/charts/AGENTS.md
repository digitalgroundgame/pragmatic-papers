# Charts

The code that draws charts, shared by blocks (`src/blocks/`) and interactive pages
(`src/interactives/`). It takes data as props and arguments, and never loads or saves it.

- `choropleth/` — regions shaded by a value, from an SVG: `Choropleth` draws its data
  (`data.ts`) on the page and `choroplethPicture` as a picture. The Interactive Map block's
  fields, feed converters and stored feed picture are in `src/blocks/InteractiveMap/`, which
  turns its fields into that data (`toChoroplethData`).
- `drilldown/` — the engine behind drilldown pages: an overview map whose regions open into their
  children and records. Profiles, geometry, feeds and snapshots are in `src/interactives/`.
- `whip-count/` — the whip count: its data format (`parseWhipCount`, `model.ts`), one layout
  (`layout.ts`) for the page and the picture, and `WhipCount`. Its page, link preview, loader
  and snapshot are in `src/interactives/whip-count/`.
- `picture/` — charts as standalone SVGs and PNGs: the SVG sanitizer, text and logo helpers
  (`svg.ts`), saving from the browser (`save.ts`) and the frame of the link preview cards.
- `Sources.tsx`, `Info.tsx` — the attribution strip under a chart, and its notes.

## Displays

A display is one generic way to draw data, and a chart is a display plus its data. Each has a
`display.ts` in its folder, declared with `defineDisplay` (`display.ts` here says what each part
is for) and listed in `displays.ts`. To add one:

1. Write its data type, JSON Schema and a small example. The schema refuses unknown keys, and
   its descriptions tell whoever writes the data, a person or their agent, what goes where.
2. Write the component, which takes `{ data }`, and `picture`, which draws the same data as an
   SVG. What only the browser can do goes in a client component with a `.lazy.tsx` wrapper.
3. Add `display.ts`, list it in `displays.ts`, and write a story that draws the example.

`__tests__/displays.test.tsx` checks that each is listed and that its example matches its schema
and draws. Blocks import the component and picture they need directly, so a page never loads the
others; `displays.ts` is for code that works over all of them.

## Imports

Imports go one way: blocks and interactives import charts. Charts import `@/components`,
`@/utilities`, the `use-mobile` hook and types from `@/payload-types`, and nothing else of the
site's (`__tests__/imports.test.ts`). What a chart needs from the site comes in as a prop.
