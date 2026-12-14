# Roadmap: 0.1.x hardening → uxml-preview 0.9.0

Written 2026-12-05. Inputs: the four-axis review of 2026-12-05 (core seam, DSH seam, performance, release readiness) and a read of DSH `dsh-v0.2.3-alpha.3` (2026-11-28). [PLAN.md](PLAN.md) stays the design document; this file is the schedule.

**Status 12-14 (0.2.0):** DSH 0.3.0-rc.1 shipped on the stable desktop feed, skipping a stable 0.2.3, and uxml-preview 0.9.0 shipped without keyframes. Done: B5 (images: `loadAssets` in `sources.js`, `io.bytes` in `dsh.js`, `toAsset` in `client.js`), B9 without a new screenshot, C1/C6 (guides read for 0.2.2-rc.5 → 0.3.0-rc.1: no service, slot or Remote change; `engines.dsh` widened to `|| >=0.3.0-rc.1 <0.4.0-0`), D (`private` removed, `prepack`, metadata, CHANGELOG). Open: C3 live run on 0.3.0, C4 progress bar, B2/B3/B4 (not in 0.9.0), B6 (no keyframes in 0.9.0), the screenshot, the npm publish itself.

## Fixed points

| Date | Event | Effect on this plugin |
| --- | --- | --- |
| now – 12-25 | Semester. Little time. | Only small, self-contained items (Phase A). |
| mid-December (expected) | Unity 6.7 LTS | Target version for the 0.9.0 work. |
| 12-26 | Work starts | Phase B: uxml-preview 0.9.0 (SVG, keyframes). |
| unknown | DSH stable after 0.2.3-alpha | Phase C: DSH migration. Wait for it; do not ship against an alpha. |
| later | npm publication | Phase D. Not scheduled. |

## DSH 0.2.3 findings (alpha.3)

Installed: 0.2.2-rc.5 (desktop stable feed, 2026-11-18). Newest: 0.2.3-alpha.3. `master` equals alpha.3.

**Unchanged contracts that this plugin uses.** `window.__ModuleLoader__.load({id, factory})`; `react` from the Host seed; service names `slots`, `sidebarRight`, `sidebarRightTabs`, `contextMenus`, `remote.workspaceFiles`, `resources`; `readBytes/search/stat/list` result fields; `resources.source().getSnapshot/subscribe`; `cordis.patch.yml` root `insert` shape.

**Changes that need a check or an edit.**

| 0.2.3 change | Plugin impact | Action (Phase C) |
| --- | --- | --- |
| React 18 → 19 in the Host | No removed API found in `src/` | Smoke test the same `lib/client.js` on both versions. |
| Cordis 4.0.0-rc.12, Loader validation | `ctx.effect`, `ctx.plugin`, patch row keep their shape | Test optional `betterSidebar` absent, present, unloaded. |
| `fileAddressFor` returns absolute addresses; session cwd follows worktrees | `dsh.js` open paths can be relative | Make the path absolute at open time (`stat`), then check that the session and tab still match. |
| Client bundle CSS metadata; per-package JS/style isolation (experimental) | Plugin CSS is self-owned (`pane.js`, `picker.js`, shadow root). Not affected by metadata. | Test with isolation on. Keep self-owned CSS so one build works on both versions. |
| Document toolbar slots still pass only `{absolutePath}` | The cross-session shortcut at `dsh.js:115` stays | Keep it. Do not guess a session from Host internals. |
| Plugin practice: progress bar for operations a user waits for | `picker.js` search and the first Yoga load show text only | Add an indeterminate progress bar. |
| Native "Add to chat" in the file menu | Adds a file reference only | No overlap with element requests. Keep ours. |
| `engines.dsh` `<0.2.3-0` | Blocks every 0.2.3 build | After the stable test: `>=0.2.2-rc.5 <0.2.3-0 \|\| >=0.2.3 <0.2.4-0`. |

**Direction of DSH.** The shipped `dsh-doc` skill (`references/ui-plugin.md`, `references/practices.md`) asks for React in slots, `slots.inject → slots.register`, effect disposers, locale and theme tokens (`--dsw-alias-*`), no imports of other client packages, and no Host DOM queries. This plugin already follows these rules. In the monorepo, CSS Modules and the injected `useResource` are preferred. Neither is required of an external plugin.

## Phase A — semester (now to 12-25)

Optional. Each item is under one hour, and no item depends on another.

**Status 12-05:** A1–A7 done on branch `chore/phase-a` (not merged). B1, B7 and B8 were done early, because they do not need 0.9.0. `npm test`: 21/21 pass. The test script now runs `npm run build` first (`pretest`). The real-render tests use `happy-dom@21.0.4` (dev only).

| ID | Item | Axis | Where |
| --- | --- | --- | --- |
| A1 | ~~Game-like example screen and screenshot~~ (done 12-05) | release | `examples/loadout/`, `docs/images/preview-loadout.png` |
| A2 | Put the screenshot in the four READMEs | release | `README*.md` |
| A3 | Pass a narrow prop object from `dsh.js` to `MountedPreview`: `{file, io, signal, visible, bindRefresh, appendDraft, t}`, not `{...props}`. `client.js` then never sees `useTabInfo`, `inputActions`, or `TokenSpan`. | DSH seam | `dsh.js:97`, `client.js:28–50, 224–237` |
| A4 | Convert Remote errors in `dsh.js` to `{missingPath, refused}`. `sources.js` stops reading `error.details.path`. | DSH seam | `dsh.js:29`, `sources.js:76` |
| A5 | Cache the Unity root per entry path. Each save then makes no repeated `stat` calls. | perf | `sources.js:49–51` |
| A6 | CI: `npm ci && npm test && npm run build` on push and PR | release | `.github/workflows/ci.yml` |
| A7 | Sync `package-lock.json` (it says `step.1`); remove the stale install line in `PLAN.md:271` | release | — |

## Phase B — uxml-preview 0.9.0 (from 12-26)

You own the core. Design the 0.9.0 API so that the adapter stays one file. Each Phase B item changes `engine.js` and its test first.

| ID | Item | Why now |
| --- | --- | --- |
| B1 | **Engine contract test** before the upgrade: real `readyEngine → renderSource → hit → dispose`, plus a retry after an init failure. Render `examples/loadout` and assert 0 warnings. | The current test mocks the render map. API drift would not fail it. |
| B2 | **Resolved import origin.** Core passes the parent's resolved origin, not its raw URL. Move the `(url, from)` → path map from `sources.js` into `engine.js`; `sources.js` receives `{reference, baseFile}`. | Removes the `sources.js:54` shortcut and the largest core leak. |
| B3 | **One parse per revision.** Core reports pending imports from the parse that renders, so `pendingImports` stops re-parsing the UXML. | Perf: today one extra parse per import depth (`sources.js:63`). |
| B4 | **Render handle.** Return `{nodes, warnings, elementOf, dispose}` plus `play/pause` for animation. Map the UI mode (`runtime`/`editor`) to engine options inside `engine.js`. | Keyframes need a timeline. Do it once, not twice. |
| B5 | **SVG and image assets.** Add `resolveAsset(url, from)` to the core. In `dsh.js`, read with `readBytes`, confine to the workspace, apply the size cap, and revoke object URLs on `dispose`. | New Host reads go through the existing seam and limits. |
| B6 | **Keyframes / `-unity-animation-clip`** (Unity 6000.6+ in the property table). Animate only while `tab.visible`; pause on hidden tab or `prefers-reduced-motion`; add a play/pause control. | A hidden tab must not run animation frames. |
| B7 | Replace the build check on Yoga's internal file name (`build.mjs:8`) with a bundle smoke test (load `lib/client.js`, render the sample). | Survives a Yoga packaging change. |
| B8 | Remove the unused `nodeId` from node records; treat ids as opaque strings. | Small core leak. |
| B9 | Update `examples/loadout` to use 0.9.0 features (an SVG icon and one keyframe), retake the screenshot. | README shows the new range. |

Suggested order: B2/B3 (import API) → B4 → B5 → B6 → B9. B1, B7 and B8 are done (see the Phase A status). After each core change, the contract tests in `test/engine.test.mjs` and `test/sample.test.mjs` must still pass.

## Phase C — DSH stable after 0.2.3

1. Re-read the upgrade guides and `dsh-doc` references at the stable tag.
2. Make relative paths absolute at open time (see the table above).
3. Run the same `lib/client.js` on rc.5 and the stable version: tab, picker, context menu, toolbar button, draft insert, abort, watch, isolation on.
4. Add the progress bar (picker search, first Yoga load).
5. Measure plugin startup with the existing `performance.mark` calls before you change `immediately: true`. Keep it if the cost is small. Context menus and the sidebar tab must register at startup.
6. Widen `engines.dsh` only to the versions you tested.

## Phase D — npm (later, not scheduled)

`private: false`, final semver, `prepack: npm run build` (a clean clone has no `lib/`), `repository/homepage/bugs/keywords/author`, CHANGELOG, SECURITY, CONTRIBUTING, release tag, final README status line.

## Not planned

- Clean up the per-session IO map (`dsh.js:92`). Each entry is small.
- Cache USS between saves. Do it only if a measurement shows a cost, because a cache can show stale sheets.
- Separate builds for each DSH version. One build is expected to work on both.
