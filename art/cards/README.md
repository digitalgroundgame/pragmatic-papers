# Card art

The pictures on the special reader cards (`/account`), and the scripts that make them. The site
serves the finished files from `public/cards/`; nothing here is part of its build.

| Script      | Makes                                                                              |
| ----------- | ---------------------------------------------------------------------------------- |
| `masks.mjs` | `masks/*.png`: the seal and postmark from `cardMarks.tsx`, as plain black shapes   |
| `render.py` | `public/cards/*.webp`: paper, foil and embossing in Blender, and the worn postmark |

```bash
pnpm exec tsx art/cards/masks.mjs        # only after changing a mark's drawing
uv run art/cards/render.py               # everything, about 2 minutes
uv run art/cards/render.py gilt          # one of: gilt, embossed, kraft, postmark
```

`uv` installs Blender as a Python package (`bpy`), so there's no app to open and no `.blend` file:
the scene is built in `render.py`. Machines `bpy` doesn't support, such as older Macs, can run it in
a cloud session. A render is random but seeded, so running it again gives the same picture.

## How a card is put together

A card's height depends on what's on it, so a card is never one picture:

- **Paper** repeats every 380 CSS pixels, and its edges match.
- **Frame** (Gilt) is a `border-image` cut into corners and repeating sides.
- **Mark** (seal, postmark) has a transparent background and sits on the paper.

Every picture is drawn at twice its CSS size. To add a card, render its pieces, then list them under
`art` in `src/components/Account/cardBackgrounds.ts`. The picker's small swatches use the drawn
versions, so opening Settings doesn't download every paper.
