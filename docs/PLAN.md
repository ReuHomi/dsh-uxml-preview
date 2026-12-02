# UXML Preview for DeepSeek Harness

Development plan and system design · Draft 0.2 · 2026-12-02

**Status:** Design only. This document does not install a plugin or publish a package.

**Language:** This draft follows ASD-STE100 writing principles. It uses short sentences, active voice, and one instruction per step. It does not claim full dictionary compliance. See [S1].

## 1. Purpose and release scope

Open a Unity UI Toolkit screen in DeepSeek Harness (DSH). Select an element and add a change request to the chat draft. After the agent saves a file, check the result in the same preview.

| Include in version 0.1.0 | Defer |
| --- | --- |
| A read-only tab in the DSH right sidebar | A full editor, a separate OS window, or a Unity simulation |
| UXML markup and direct USS references with workspace checks | Nested imports, templates, package caches, and project-wide scans |
| **Runtime** and **Editor** themes, a checkerboard, and an isolated canvas | Project fonts, full asset support, SVG fidelity, and animation |
| Three viewport presets, **Fit**, and manual zoom | Custom size editor and plugin controls for the DSH sidebar width |
| Hover highlight, click selection, and **Add request to chat** | Automatic submission, plugin writes, and plugin telemetry |
| A single-warning chat action for source defects with a known location | Bulk fixes and direct `uxml-author` integration |
| Refresh after UXML or approved USS changes | A Rust runtime dependency or a default Host rendering service |

Use an original sample. Put a named `Button` in `Assets/UI/SettingsMenu.uxml`. Link `../Styles/Common.uss` from that file. Do not claim full Unity UI Toolkit support or pixel-identical results. See [U1].

## 2. User procedure

1. Open the Unity project in a DSH session.
2. Open the file context menu for `SettingsMenu.uxml`.
3. Select **Open UXML preview**.
4. Point at the **Save** button to see its outline.
5. Select the **Save** button.
6. Select **Add request to chat**.
7. Enter the change in the chat draft.
8. Send the request.
9. Check the preview after the agent saves the change.

Element selection is on when the preview opens. Do not add a **Pick element** step. Keep the logo in the toolbar as the plugin mark and an optional menu for secondary actions. Put the chat action in the toolbar or selection bar. Do not hide it behind the logo. Provide a keyboard-accessible element list that uses the same selection state.

Better Sidebar adds the same open action to its file tree when it is available. A normal file click still opens its editor. The new action is not part of the **Open with** submenu. Both entry points open the same DSH tab.

Example chat draft:

```text
Target: Assets/UI/SettingsMenu.uxml:24 — Button#save-button
USS classes: .primary-action, .footer-action
Linked USS: Assets/Styles/Common.uss
Preview: 1920 × 1080, Unity Runtime
Change: Align this button to the right. Keep its existing UXML name.
```

The draft lists the USS files that the preview loaded. It does not claim that each file defines the selected element's style. Show a specific USS source location only when the engine provides reliable rule provenance.

## 3. Architecture and DSH version adapters

See [Architecture diagrams](ARCHITECTURE.md) for the system boundaries, user sequence, port contracts, diagnostic decisions, and DSH version builds.

| Boundary | Responsibility | Reason |
| --- | --- | --- |
| Preview controller | Own selection, viewport settings, file revisions, diagnostics, and request text. Use plugin-defined types. | DSH version changes do not change the controller or the engine adapter. |
| DSH Client adapter | Register menus and slots. Convert DSH resource addresses to session and file values. Open the tab and insert drafts. Dispose registrations on unload. | Package exports, slot inputs, and services can change at a DSH upgrade. |
| DSH Host adapter | Authorize referenced USS reads. Map Host results and file invalidations to the session file port. Keep checks in the Host. | The renderer does not have filesystem authority. The UI does not enforce the workspace boundary. |
| Better Sidebar adapter | Use `ctx.inject(['betterSidebar'], ...)` only for the optional integration. Check the required capability and register `registerFileAction`. Return the disposer from an effect. | An absent or incompatible Better Sidebar does not stop the main plugin. No runtime module import is necessary. |
| Engine adapter | Own the engine import, render lifecycle, element map, and conversion of engine warnings to plugin data. | A new engine version does not change DSH registration or chat submission. |
| Canvas and toolbar | Keep the toolbar in a React slot. Put only the preview canvas in an open Shadow DOM. | DSH controls retain the host style. The Unity preview has a separate style scope. |

### 3.1 DSH 0.2.2 client and menu

Register one tab with `ctx.sidebarRightTabs.register()`. Register its body in `sidebar.right.pane.tab` with the same definition ID. Do not register a file claim pattern. Verify that the captured session is still mounted. Then call `ctx.sidebarRight.openResource(address, { kind: 'uxml-preview', destination: 'sidebar' })`. Check the decoded session address and `.uxml` suffix in `canOpen`. The explicit `kind` does not use pattern rank. See [D1].

Register the native action with `ctx.contextMenus.register()` and `target: 'file'`. Declare the Client activation dependency for `ui-context-menu` and inject `contextMenus`. Use the captured `sessionId` and `path` to make the resource address. Dispose the registration on unload. See [D2].

**Contextual declaration check:** Verify the Client dependency, the provider's `file` target declaration, and the real menu item. If a target version adds another contextual declaration, verify it in that version's contract. The installed rc.5 contract does not have a separate field named `contextual`. A registered provider is not proof that a file-tree row displays its action. Check both right-click and Shift+F10.

Use an explicit action, not an automatic viewer claim. The default document tab can reuse its toolbar and watches, but an open text tab can retain another renderer. Better Sidebar can also claim the default click before the text tab opens. A dedicated tab guarantees the requested preview without replacing the editor. Check for duplicate menu rows when Better Sidebar is active. See [B1].

### 3.2 Stable contracts and upgrade procedure

Use small ports called `TabPort`, `FilePort`, and `DraftPort`. Use a separate `EnginePort`. Pass a plain session ID and path, source version, diagnostic location, and result code across these ports. Keep Cordis contexts, DSH slot props, React runtime bindings, resource addresses, and remote error envelopes in the version adapter. Keep DSH imports out of the preview controller. Do not use private DSH DOM or state to supply a missing service.

The first build targets `dsh-0.2.2`. Use this source layout. These paths are proposals, not installed files.

```text
src/core/                       # preview state, selection, and request data
src/ui/                         # panel and canvas controls
src/adapters/dsh/v0_2_2/        # Client entry, Host bindings, and build settings
src/adapters/better-sidebar/    # optional file action
src/adapters/engine/            # npm renderer and warning conversion
```

| Port | Contract to keep during an upgrade |
| --- | --- |
| `TabPort` | Open a validated file in the current session. Report refusal if the session changed. Return a disposer for each registration. |
| `FilePort` | Read the authorized source. Return file revisions and approved dependencies. Cancel reads and watches on close. |
| `DraftPort` | Insert into a current draft without submitting it. Return `inserted`, `stale`, or `unavailable`. |
| `EnginePort` | Render one source revision. Return element hits, locations, and diagnostics. Release the render on disposal. |

Select the DSH adapter at build time. Do not load incompatible modules before choosing an adapter. Compile each adapter against its own pinned DSH types. Use fakes for the shared controller tests. Reuse the same contract cases for each adapter. Add real GUI checks because fakes cannot show that a provider appears in a menu or that CSP permits rendering.

If a required API is absent in a supported profile, give a clear error or withhold the entry. If draft insertion alone is unavailable, keep the preview and offer **Copy request**. If file authority is unavailable, do not read references.

For a new DSH line:

1. Read the upgrade guides for the supported and target versions.
2. Add or update the version adapter and its build settings.
3. Compile against the target Client types and Host contracts.
4. Run the same tab, menu, file, watch, draft, and cleanup contract tests.
5. Install the packed build in a clean profile on the target version.
6. Change the compatibility range only after the tests pass.

DSH `0.2.3-alpha.3` makes `ui-slots`, `ui-primitives`, and `ui-dockkit` dynamic Client packages. Use their documented `/client` specifiers when necessary on that line. The Node package roots no longer provide browser values. Existing browser module aliases and root type imports remain compatible under the published guide. Do not infer that all package-root imports fail. The same release moves DSH Client code to React 19. Test the new Client types and use the host React instance. Do not bundle React. The first release does not support this DSH line. See [D7].

## 4. Build, render, and display

Use TypeScript for adapters and data types. Use React with TSX for the toolbar, tab, and element list. Use DSH theme tokens for the controls. Use CSS for the plugin and JSON and YAML for package settings. Use a lockfile and a frozen CI install.

Set `devDependencies.uxml-preview` to `0.8.0`. Import the public package root. Do not use private engine files or the Node-only `./unity-project` entry in the Client. Build the engine and `yoga-layout/load` into the Client artifact. Do not declare them as external DSH modules. Do not load them from a CDN. Yoga 3.2.1 includes the WASM payload in JavaScript. The standard DSH plugin asset route does not serve a standalone `.wasm` file. See [D3], [U2], and [U3].

Start with one browser artifact. On rc.5, emit `window.__ModuleLoader__.load({ id, factory })` with the npm package name as `id`. Use DSH React from the module table. Keep the exact engine version and transitive dependencies in the lockfile. Do not require the end user to run a build.

### 4.1 Step 0: WASM and CSP decision

**This is the highest release risk.** Verify the built engine in an authenticated DSH Desktop tab. Test the real page Content Security Policy (CSP), not the public playground or an unauthenticated page. Distinguish policy rejection from a bundle or engine error. Use one shared engine initialization promise. Show a localized error and **Reload** when initialization fails.

| Result | Decision |
| --- | --- |
| Yoga loads and draws the sample under the normal CSP | Continue with the browser renderer. Do not add a DOM shim to the runtime. |
| CSP blocks inline Yoga on a deployment outside the supported matrix | Show a clear unsupported-preview message. Keep the source available through DSH. Do not change the security policy. |
| A repeatable CSP rule blocks Yoga on a supported authenticated Desktop build | Stop the visual release. First check for an approved Client delivery method. If none exists, evaluate a Host-render proof of concept or defer the release. An error screen alone does not pass Step 0. |

A Host proof of concept can run the same engine in Node with `happy-dom` or `jsdom`. These libraries provide DOM APIs. They do not guarantee Chromium layout, canvas text metrics, or fonts. The engine can estimate widths without a canvas. That is not enough to claim parity. Use an isolated, bounded process, approved files, and no network or script execution. Return validated layout data with stable source IDs. Do not insert arbitrary Host HTML into DSH.

Promote this option only if it preserves selection, source locations, diagnostics, refresh, and the sample layout checks. Compare line breaks and boxes with the browser renderer on the same fonts and fixtures. Set an acceptance budget for delay and memory after measuring the browser baseline. If the fallback cannot meet these checks without more scope, keep the clear error and defer affected support. Do not weaken CSP. See [U2], [U3], [U5], and [U6].

### 4.2 Canvas style and selection

Use **Runtime** as the Unity theme default. Its transparent background shows a light neutral checkerboard under the canvas. Keep the checkerboard out of the source and out of the layout tree. It must not replace an authored background. Add an **Editor** option. Use a neutral dark backing for that theme. Keep the Unity theme independent of the DSH theme.

Mount an open Shadow Root on a plugin-owned element. Put the renderer's dedicated container inside it. Set explicit base font, line height, color, and text direction at the canvas boundary. Shadow DOM does not stop inherited properties. Do not apply a global reset to the rendered descendants. Preserve the styles that the engine assigns. Use the same font policy for canvas text measurement and painting. The current engine uses a browser `sans-serif` fallback. Do not replace only the painted font. If a future project font is available, wait for it before measuring and painting. Keep a fallback notice when required. See [U2] and [U5].

Listen for hover and click inside the Shadow Root. Use `composedPath()` and accept nodes only from the current canvas. Do not depend on an external `event.target`, which can point to the shadow host. Map a `data-uxml-node` hit to the current `RenderResult.elements`. For a generated control part, use `data-uxml-part-owner` to select its source owner. Prefer a real source descendant if one is closer to the hit. Do not edit a generated part. Use an overlay or outline that does not change Yoga boxes. Clear stale hits on a new render. Keep the effect responsible for listeners, temporary URLs, and `dispose()`. See [U5].

### 4.3 Viewport and zoom

Include **1920 × 1080**, **1280 × 720**, and **1080 × 1920** presets in 0.1.0. Default to **1920 × 1080** and **Fit**. The viewport preset changes the width and height passed to Yoga. Zoom changes only the display scale. Do not rerun Yoga to zoom. Provide **Fit**, **−**, **+**, and **100%**. Use a scroll container when the scaled canvas is larger than the pane. Use the scaled result for the hover outline.

Test a 300 px docked pane. A 1920 px canvas in a 300 px pane scales to no more than 15.6% before padding. Fit alone is not sufficient. Do not set the DSH sidebar width from the plugin. Keep the toolbar usable at narrow widths. Let the user move the tab to DSH's floating panel for more space. This is not a new OS window. Use the public DSH tab controls, not Better Sidebar private layout APIs. See [D1].

### 4.4 Engine updates

| Engine change | Action |
| --- | --- |
| More controls or better layout with the same API | Update the npm pin. Build and run the shared fixtures. |
| SVG or other image support | Verify the public asset hook. Use an approved image URL. Do not insert untrusted SVG markup into the page. |
| Scrolling, transitions, or other interaction | Add a separate interaction mode. Keep selection mode. Stop playback on tab close. |
| A feature exists only in internal files | Ask the upstream project for a public API or npm entry. Do not copy the renderer. |
| An API changes | Modify the engine adapter. Keep the known-good release until the new one passes its checks. |

## 5. File access, drafts, and diagnostics

### 5.1 USS paths and refresh

Use the session from the file address. Resolve paths in the Host in the same filesystem namespace as the source file. Determine the trusted, active workspace root for that session. Do not use a Client-supplied root or confuse the resource address base with the active worktree root. Do not use a Better Sidebar filesystem route as an authority. See [D4] and [D8].

1. Decode each file reference once. Reject invalid encoding and null characters.
2. Classify `/Assets/...` as a Unity path. Reject other absolute paths, drive paths, UNC paths, and external schemes.
3. Resolve a relative reference against the UXML file's directory.
4. Normalize the resulting path. Allow `..` when the final path stays inside the workspace.
5. Compare canonical paths by path component, not by string prefix. Use the Host filesystem's case and separator rules.
6. Reject symlink or junction escapes before reading or watching. Keep the check bound to the read, or reject indirections the Host cannot safely verify.
7. Read only a regular `.uss` file. Apply the same check before a new read after a change.

**Unity project paths:** Support `/Assets/...` as a Unity project-relative form in 0.1.0 only when a verified Unity root is known. Find it by checking ancestors of the entry file inside the workspace for `Assets/` and `ProjectSettings/`, or use a root the user explicitly selects and the Host verifies. Resolve `/Assets/...` under that root. Apply the same canonical workspace check. If no root is known, show an unresolved reference. Never interpret `/Assets/...` as an OS path. Defer `project://database/...`, GUID lookup, and `Packages/` handling. See [U3].

DSH `readBytes({ baseFile })` resolves relative paths but does not enforce workspace containment. Use a narrow, session-authorized Host operation if the current DSH interface cannot authorize the checked path and read it safely. Do not ship automatic dependency reads without this check. Use an explicit USS picker for the prototype if necessary. Scope the operation to reference reads and watches. Do not expose a general filesystem API.

Start with UTF-8 source, 512 KiB per file, 8 USS files, and 2 MiB per request. Pre-read the approved files. Fill a map with `(url, from)` keys for the synchronous `resolveImport` hook. Do not merge style sheets into one string. Keep a watch on the UXML and on each approved USS. Cancel older reads and do not apply late results. Keep the last valid drawing with a stale notice if an update fails. Do not use a stale selection in a new chat draft.

### 5.2 Selection and draft content

Use the direct source node's tag, name, opening tag span, and declared `class` values. Count lines in the original text. Scope engine IDs to one render. Do not identify an element by a duplicated name alone. Include workspace-relative paths for the UXML and the linked USS that passed the file checks. Use rule locations only when the engine can map them to a loaded file. Do not guess a template location or report an unresolved path as a loaded file.

Keep all source text untrusted. Include only the selected context and the user's intended change. Take the draft revision with `captureInsertion()` before an async action. Use the session's `inputActions.insertText()` for the final insertion. Refuse an expired selection or another session. If DSH refuses the insertion, keep the text and offer **Copy request**. Do not include a full file or screenshot. Do not submit the draft or start an agent turn. See [D5].

### 5.3 Diagnostics and `uxml-author`

In 0.1.0, show one **Add fix request to chat** action for a selected `not-uss` or `invalid-value` warning with an approved source location and current file version. Insert the warning kind, file path, line, and property or value if known. Use the same draft adapter as element selection. Let the user review and send the request.

Show preview limits, font fallback, and `matches-unity` warnings without an automatic fix action. A valid property that the preview does not draw is not a defect. Do not guess a file location. Use the VS Code extension's warning grouping as a reference. See [U7].

### 5.4 Design from `uxml-author`

Use the skill's **write → check → fix → check again** procedure. The plugin does not write files. It checks the saved revision again and shows the result. Show when a selected warning clears. If the read or render fails, identify the last good drawing as stale. Do not show a failed check as a clean result. See [U6].

| Check result | Meaning in DSH |
| --- | --- |
| **Not checked** | A load, engine, or policy error stopped the check. The old drawing, if present, is stale. |
| **Source issue** | The engine found a source defect. Offer a draft only if the location and current revision are known. |
| **Preview differs** | The preview has a known limit. Ask for a Unity check when necessary. Do not offer a source fix for this alone. |
| **No issues detected** | The supported checks ran on this revision. This does not prove that Unity looks the same. |

The skill uses distinct exit codes for these results. Use plugin result values, not process exit codes, in DSH. Keep all diagnostic details when several conditions apply. If one summary is necessary, use this order: **Not checked**, **Source issue**, then **Preview differs**. Add tests for a failed run with a last good preview and for a source issue that occurs with a preview limit.

Borrow the skill's panel-size policy. Include the active preset and Unity theme in the request. If an agent uses the skill for a second check, give it the same settings. Defer automatic `PanelSettings` reads. The plugin does not treat a current preset as the project's reference size.

Borrow one rule from the skill's C# name contract: do not rename an existing named element during a style-only change. A Unity `Q<T>(name)` lookup can fail at runtime after a rename. Keep C# generation, rewrites, and binding reconciliation out of the plugin.

The reviewed `uxml-author` 0.3.0 contains a prebuilt `uxml-preview` 0.7.1 engine. The DSH plan uses npm `uxml-preview` 0.8.0. Use the public `classifyVisibility()` API for future visibility hints. It already includes the rules from `uxml-author`. Do not copy the old renderer or checker. Use its result tests as a reference for new fixtures. See the [reuse decision](ARCHITECTURE.md#reuse-decision).

For a later integration, compare both engines on the same source, panel size, theme, and fixtures. A headless result does not prove the DSH browser result. Let the user choose whether to use the separately installed skill. Do not auto-install it or run its scripts from the plugin. See [U6].

## 6. Open-source reuse and Rust

| Source | Use | Distribution action |
| --- | --- | --- |
| `uxml-preview` 0.8.0, Apache-2.0 | Use its npm engine and public types. | Ship the Apache license and all applicable notices. |
| `yoga-layout` 3.2.1, MIT | Use its bundled layout engine and WASM. | Ship the MIT permission notice and Meta copyright notice. |
| VS Code UXML Preview 0.5.0, Apache-2.0 | Use its import, refresh, diagnostic, and cleanup design as a reference. | Do not copy the webview. Keep the required attribution if code reuse becomes necessary. |
| DSH, Better Sidebar, and `uxml-author` | Use public services or optional workflows. | Do not redistribute their implementation or logos. Use original art and fixtures. |

Recommend Apache-2.0 for new plugin code. Confirm with the repository owner before release. Check the actual tarball for license texts and notices. See [U4].

Keep Rust out of the first release. Yoga already computes layout in WASM. Another WASM boundary adds build work and data transfers. If a large project shows slow `.meta` or GUID indexing, compare a separate Rust CLI with a TypeScript baseline. Compare time, memory, output accuracy, and install size. Do not make the CLI a plugin requirement.

## 7. Development and release gates

| Step | Work | Required result |
| --- | --- | --- |
| 0. Render proof | Install a minimal prebuilt bundle in an authenticated test profile. Render through the real Desktop Client under its default CSP. | Yoga draws the fixture. A forced failure shows a localized error. A blank or error-only preview does not pass. |
| 1. Open and load | Add the DSH tab and contextual file action. Validate USS paths and watches. | Right-click and Shift+F10 show the native action on UXML rows only. `../Styles/Common.uss` refreshes on save. Escapes are refused before read and watch. |
| 2. Display and select | Add the isolated canvas, themes, presets, zoom, and default selection. | At 300 px, controls remain accessible. Manual zoom and scroll make text readable in both DSH themes. All presets change layout size. Zoom does not change layout size. Nested hits select the correct source node. |
| 3. Add drafts | Add the element and single-warning actions. | Drafts contain correct UXML lines, classes, and verified USS paths or the warning location. A stale selection does not change a draft. No action sends a message. |
| 4. Check adapters | Test current DSH with and without Better Sidebar `0.33.0`. Check newer DSH rejection. | The menu action appears once. Normal clicks still open the editor. Unload removes the actions and subscriptions. Unsupported DSH versions fail admission. |
| 5. Package and release | Add English and Korean UI text, an icon, notices, a sample, and an install guide. | `npm pack --dry-run` lists the files. Install the actual tarball in a clean profile. Verify load, disable, and uninstall. Publish only after approval. |

**Path cases:** Test an in-root parent path, `/Assets/...`, a missing Unity root, encoded separators, a same-prefix sibling, a symlink or junction escape, and a linked worktree. Test Windows paths and POSIX paths before claiming support. Include a stale file and a session switch in draft tests.

**Renderer cases:** Test mixed Korean and Latin text, custom DSH font size, both Unity themes, and dock-to-float movement. Confirm that host styles do not change element boxes. Test re-render and unload with `liveNodeCount()`. Record first render and save-to-preview time before setting performance goals.

**Verified for this plan:** The installed DSH rc.5 compatibility check includes prereleases. The tested `<0.2.3-0` range rejects the next release line's prereleases. The `0.2.3-alpha.3` migration guides confirm the Client package and React changes. Upstream source confirms node markers and warning categories.

**Not verified:** Installation of this plugin, the authenticated DSH rendering path, real menu visibility, Shadow DOM rendering in the DSH tab, and saves against a real worktree. An earlier unauthenticated request returned HTTP 401. It did not check the actual GUI policy.

## 8. Bundle identity and compatibility policy

Use a separate npm package named `dsh-uxml-preview`, subject to a name check before release. DSH reads `dsh.bundle.patch` from the package manifest. The patch inserts a Host row; the browser artifact supplies the `./client` export. No tracking file is necessary.

Support the **0.2.2 line from `0.2.2-rc.5`**. Use `engines.dsh: ">=0.2.2-rc.5 <0.2.3-0"`. The policy is to stay below 0.2.3, including its prereleases. The literal upper bound `<0.2.3` is not sufficient: DSH calls `semver.satisfies()` with `includePrerelease: true`. The installed library accepts `0.2.3-alpha.3` under that bound. The `-0` bound excludes the entire 0.2.3 line. Check admission for `0.2.2-rc.4`, `0.2.2-rc.5`, `0.2.2`, `0.2.3-alpha.3`, and `0.2.3`. Do not use compatibility exemptions as a migration step. See [D6].

Proposed manifest excerpt, not a complete package:

```json
{
  "name": "dsh-uxml-preview",
  "version": "0.1.0",
  "type": "module",
  "engines": { "dsh": ">=0.2.2-rc.5 <0.2.3-0" },
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./locale/*.json": "./locale/*.json",
    "./icon": "./icon.svg"
  },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web" }
  },
  "devDependencies": { "uxml-preview": "0.8.0" }
}
```

Add the Client activation dependencies, the bundle patch, built Host and Client files, localized metadata, icon, and license notices to the package. Use no install-time build script. Document exact installation with `dsh-uxml-preview@0.1.0` in **Plugins → Add plugin**.

Do not assume a market installer selects a version for the host. Better Sidebar's guide warns that its market installer uses npm `latest`. Publish a newer-host test build with a distinct prerelease version and a non-`latest` dist-tag. Keep the 0.2.2 artifact available for rollback. If one package artifact cannot support both lines, keep each artifact's own `engines.dsh` range and list exact install versions. Move `latest` only as a release decision. Test both catalog and pinned installs. The DSH Discover index is separate and can describe exact npm versions. A compatible package is not automatically listed. See [D6], [D8], and [R2].

## 9. Public evidence for a portfolio

Measure the plugin package, not the engine or the VS Code extension. After release, save the npm total and daily JSON for the release date through day 29 in UTC. Save the query URL, retrieval date, release tag, and demo. Use a rolling README badge only as a supplement.

```text
https://api.npmjs.org/downloads/point/YYYY-MM-DD:YYYY-MM-DD/dsh-uxml-preview
https://api.npmjs.org/downloads/range/YYYY-MM-DD:YYYY-MM-DD/dsh-uxml-preview
```

Report npm package downloads, not users or successful DSH installs. Bots and CI can add downloads. A cache can prevent a download from appearing. Keep GitHub Release asset counts separate. Use a live catalog entry or merged PR as evidence of listing, not as evidence of installation. See [R1] and [R2].

## 10. Source register

DSH source links below refer to the installed `0.2.2-rc.5` line unless a different version appears in the link.

- [S1] ASD Simplified Technical English.
- [D1] DSH right sidebar: [public navigation and float](https://unpkg.com/@deepseek-ai/dsh-client-ui-sidebar-right@0.2.2-rc.5/src/client/service.ts), [tab registry](https://unpkg.com/@deepseek-ai/dsh-client-ui-sidebar-right@0.2.2-rc.5/src/client/tab-registry.ts), and [docked width rule](https://unpkg.com/@deepseek-ai/dsh-client-ui-layout@0.2.2-rc.5/src/client/columns.ts) (line 27).
- [D2] DSH context menu registration, [menu target and provider types](https://unpkg.com/@deepseek-ai/dsh-client-ui-context-menu@0.2.2-rc.5/src/client/types.ts) (lines 28–46 and 86–101), and [file-tree context targets](https://unpkg.com/@deepseek-ai/dsh-client-ui-sidebar-files@0.2.2-rc.5/README.md).
- [D3] DSH Client loader and [asset formats](https://unpkg.com/@deepseek-ai/dsh-client-modules@0.2.2-rc.5/src/assets.ts).
- [D4] DSH workspace file reads and [resource watches](https://unpkg.com/@deepseek-ai/dsh-client-resources@0.2.2-rc.5/README.md).
- [D5] DSH input contract and [draft revision checks](https://unpkg.com/@deepseek-ai/dsh-client-ui-conversation@0.2.2-rc.5/src/client/input/facade.ts).
- [D6] DSH compatibility check and [market index](https://unpkg.com/@deepseek-ai/dsh-plugin-market-index@0.2.2-rc.5/README.md).
- [D7] DSH 0.2.3-alpha.3 migration: Client module exports and [React 19](https://unpkg.com/@deepseek-ai/dsh@0.2.3-alpha.3/docs/upgrade-guide/v0.2.3-alpha.2/react-19-client-runtime/guide.md).
- [D8] Better Sidebar's version, market, and workspace guide. [B1] is the `0.33.0` source for the file action.
- [U1] Upstream control and layout support matrix.
- [U2] Upstream engine and import API.
- [U3] VS Code Client build, [CSP](https://github.com/ReuHomi/vscode-uxml-preview/blob/v0.5.0/src/preview/csp.ts), and [Unity path resolution](https://github.com/ReuHomi/vscode-uxml-preview/blob/v0.5.0/src/preview/imports.ts).
- [U4] Engine and Yoga notices.
- [U5] Upstream [DOM painter](https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/src/render/paint.ts) and [canvas text measurement](https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/src/render/measure.ts).
- [U6] `uxml-author` 0.3.0: [skill procedure](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/SKILL.md), [preview result contract](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/scripts/preview.mjs), [result tests](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/tests/exitcodes.mjs), and [C# binding rules](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/scripts/bind-csharp.mjs).
- [U7] VS Code warning groups and source data.
- [R1] npm downloads API and [count method](https://blog.npmjs.org/post/92574016600/numeric-precision-matters-how-npm-download-counts-work.html).
- [R2] Community catalog submission and [npm package inspection](https://docs.npmjs.com/cli/v11/commands/npm-pack/).

[S1]: https://www.asd-europe.org/standards-specifications/simplified-technical-english/
[D1]: https://unpkg.com/@deepseek-ai/dsh-client-ui-sidebar-right@0.2.2-rc.5/src/client/tab-registry.ts
[D2]: https://unpkg.com/@deepseek-ai/dsh-client-ui-context-menu@0.2.2-rc.5/README.md
[D3]: https://unpkg.com/@deepseek-ai/dsh-client-modules@0.2.2-rc.5/README.md
[D4]: https://unpkg.com/@deepseek-ai/dsh-api-workspace-files@0.2.2-rc.5/README.md
[D5]: https://unpkg.com/@deepseek-ai/dsh-client-ui-conversation@0.2.2-rc.5/src/client/contract/input.ts
[D6]: https://unpkg.com/@deepseek-ai/dsh-app-boot@0.2.2-rc.5/src/plugin-compatibility.ts
[D7]: https://unpkg.com/@deepseek-ai/dsh@0.2.3-alpha.3/docs/upgrade-guide/v0.2.3-alpha.2/client-packages-dynamic-plugins/guide.md
[D8]: https://github.com/omdsh-dev/DSH-better-sidebar/blob/main/docs/external-plugin-guide.md
[B1]: https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.33.0/src/client/service.ts#L576-L617
[U1]: https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/docs/supported.en.md
[U2]: https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/docs/api.en.md
[U3]: https://github.com/ReuHomi/vscode-uxml-preview/blob/v0.5.0/esbuild.mjs#L17-L29
[U4]: https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/THIRD-PARTY-NOTICES.md
[U5]: https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/src/render/paint.ts
[U6]: https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/SKILL.md
[U7]: https://github.com/ReuHomi/vscode-uxml-preview/blob/v0.5.0/webview/warnings.ts
[R1]: https://github.com/npm/registry/blob/master/docs/download-counts.md
[R2]: https://github.com/losebird/dsh-plugin-market/blob/main/docs/SUBMIT.md
