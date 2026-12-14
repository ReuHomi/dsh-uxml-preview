# dsh-uxml-preview

*English · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)*

**Preview Unity UI Toolkit `.uxml` files in the DeepSeek Harness (DSH) sidebar,
without opening the Unity Editor.**

The plug-in lays out the file and its USS with Yoga, the layout engine that UI
Toolkit uses, through [uxml-preview](https://github.com/ReuHomi/uxml-preview).
The preview refreshes when you save a file. You can select an element and add a
change request for it to the chat draft.

> **Status:** 0.2.0, built on uxml-preview 0.9.0 (Unity 6.7 reference). See the [changelog](CHANGELOG.md).

![Loadout command-console screen drawn by the preview](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/preview-loadout.png)

The image shows `examples/loadout/Loadout.uxml` as the preview draws it: a 1920×1080 game screen with SVG art, tinted icons and a custom font.

## Requirements

- DSH 0.2.2 (from `0.2.2-rc.5`) or 0.3.x (from `0.3.0-rc.1`), desktop or web client.
  DSH 0.2.3 prereleases are not supported.
- A Unity project in the session workspace. `/Assets/...` and
  `project://database/...` paths are resolved only when the project has
  `ProjectSettings/ProjectVersion.txt`.

## Install

```sh
dsh plugin --profile <profile> add dsh-uxml-preview
```

Then reload the DSH window. `<profile>` is the DSH profile to install into, for
example `desktop`.

### From source

```sh
npm ci
npm test
npm run build
npm pack
```

Install the resulting `dsh-uxml-preview-<version>.tgz` with the DSH plug-in
manager, then reload the DSH window.

## Use

![DSH with the chat on the left and the UXML preview tab on the right](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/usage-chat.png)

In use: the chat on the left, the preview tab on the right. The hovered element is outlined and named (`Image#pilot · L30`), and the bottom bar counts elements and diagnostics.

Open the preview in any of these ways:

- Right-click a `.uxml` file in the file tree (or select it and press
  **Shift+F10**) and choose **Open UXML preview**.
- Open the file in the DSH editor and press **UXML preview** in its toolbar.
- With Better Sidebar installed, use its **Open UXML preview** file action or
  its **UXML preview** tab action.

The preview panel lets you:

- Switch the viewport size (1920×1080, 1280×720, 1080×1920) and the Unity theme
  (Runtime or Editor), and zoom.
- Hover over or click an element, or pick it from the **Elements** list.
- Type an optional change and press **Add request to chat**. The plug-in adds
  the element, its source line, its USS classes, the linked USS files and the
  preview size to the chat draft. Nothing is sent until you send it. If it
  cannot insert into the draft, it shows **Copy request** instead.
- Read **Diagnostics** for references the preview could not resolve and for
  features that Unity draws differently.

If you open the preview tab without a file, it lists the `.uxml` files in the
workspace. Choose one to preview it, or open the built-in sample. To try a
full game screen, open `examples/loadout/Loadout.uxml` from this repository.

## What it reads

- The `.uxml` file you open, and the `.uss` files it links with `<Style src>`
  and `@import`.
- Relative paths, `/Assets/...` and `project://database/...` references.
  Other schemes, absolute paths and non-`.uss` files are refused.
- USS files are read only inside the session workspace. A sheet outside it is
  neither applied nor watched.
- At most 8 USS reads per load, and at most 512 KiB per file.
- Images named by `<ui:Image source>`, `--unity-image` and
  `background-image: url()`: PNG, JPEG, WebP, GIF and SVG, read only inside the
  session workspace, at most 64 reads per render (fonts included) and 2 MiB per file. SVG files are
  rebuilt by `uxml-preview/svg`, which refuses scripts and external references.
  A relative `url()` is looked up next to the UXML file, then next to each linked
  USS file. `resource()` references show a placeholder.
- Fonts named by `-unity-font` and `-unity-font-definition` when they point at a
  `.ttf` or `.otf` file, read the same way. A Text Core font asset (`.asset`) is
  not loaded; text uses the browser default.

## Limits

- Results come from Yoga and the uxml-preview engine, not from Unity. They are
  close to Unity, but not pixel-identical. See the
  [uxml-preview accuracy notes](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md).
- In DSH 0.2.2 and 0.3.0, the editor toolbar button opens the file with the sidebar's
  session. A file that belongs to another session may fail to open there. Use
  the file tree in that case.
- Nested `@import` chains two or more levels deep can fail to resolve
  ([uxml-preview#24](https://github.com/ReuHomi/uxml-preview/issues/24)).

## License

[Apache-2.0](LICENSE). The bundle includes `uxml-preview` (Apache-2.0) and
`yoga-layout` (MIT). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Unity and UI Toolkit are trademarks of Unity Technologies. This project is not
affiliated with or endorsed by Unity Technologies or DeepSeek. The DeepSeek name and whale logo
are trademarks of their owner; the example uses the whale only as sample artwork. Fonts and art in
`examples/loadout` have their own terms; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
