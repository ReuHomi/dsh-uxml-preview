# Changelog

## 0.2.1 — 2026-12-15

- **Fonts.** `-unity-font` and `-unity-font-definition` pointing at a `.ttf` or `.otf` file in
  the workspace are loaded with the browser's `FontFace` and used for drawing and measuring.
  They share the image read path (confined, 2 MiB per file) and are released when the tab closes.
  Text Core font assets (`.asset`) are not loaded.
- Image and font reads per render rise from 16 to 64; an icon-heavy screen used up 16.
- `examples/loadout` is a new command-console screen: a character SVG clipped in a disc,
  generated terrain and ring art, 16 tinted line icons, the Rajdhani font (OFL, in
  `examples/loadout/fonts`) and a palette held in USS variables. It draws with no diagnostics.

## 0.2.0 — 2026-12-14

First release for npm.

### DSH

- Accepts DSH 0.3.0 (`engines.dsh`: `>=0.2.2-rc.5 <0.2.3-0 || >=0.3.0-rc.1 <0.4.0-0`).
  The 0.2.2-rc.5 → 0.3.0-rc.1 upgrade guides and package READMEs change no service, slot or
  Remote this plug-in uses, and it uses no React API that React 19 removed, so one
  `lib/client.js` serves both. Checked again on 0.3.0-rc.2 (its guides cover Computer use only). DSH 0.2.3 prereleases are not supported.

### uxml-preview 0.9.0

- The engine moves to uxml-preview 0.9.0, with Unity 6.7 as its reference version.
  `gap`, `linear-gradient()`, `radial-gradient()`, `box-shadow` and `z-index` are drawn,
  and template slots and `content-container` are placed as Unity places them.
  See the [uxml-preview changelog](https://github.com/ReuHomi/uxml-preview/blob/main/CHANGELOG.md).
- **Images.** `<ui:Image source>`, `--unity-image` and `background-image: url()` now show
  PNG, JPEG, WebP, GIF and SVG files from the workspace instead of a placeholder.
  SVG files go through `uxml-preview/svg`, which rebuilds them from permitted elements and
  refuses scripts and external references. The rendering hints design tools export
  (`shape-rendering`, `text-rendering`, `image-rendering`, `color-rendering`), which
  0.9.0 refuses, are removed first. Images are read only inside the session
  workspace, at most 16 reads per render and 2 MiB per file, and a saved image refreshes
  the preview. `resource()` references still show a placeholder.
- The new diagnostic kind `uss-differs-from-css` appears in **Diagnostics**.
- `examples/loadout` uses an SVG logo, `box-shadow` and `gap`.

### Packaging

- `private` is removed; `prepack` builds `lib/`; repository, homepage, bugs and keywords are set.
- `THIRD-PARTY-NOTICES.md` and `NOTICE` list `saxes` (ISC) and `xmlchars` (MIT),
  which the SVG check bundles.

## 0.1.0-step.1 … step.7

Pre-releases installed from `.tgz` files: the sidebar preview tab, the file tree,
toolbar and Better Sidebar entries, element requests to the chat draft, refresh on save,
the workspace file picker, and README files in four languages.
