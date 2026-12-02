# UXML Preview for DSH: Architecture diagrams

Design review · 2026-12-02 · Target release: 0.1.0

Use this document with [PLAN.md](PLAN.md). The diagrams describe the proposed plugin. They do not show an installed or tested implementation. The Mermaid code in each block is the diagram source.

## 1. System components and trust boundaries

```mermaid
flowchart TB
    User["User"]
    Agent["DSH agent in the same session"]
    subgraph Client["DSH Client: browser inside Desktop or Web"]
        NativeMenu["Native file context menu"]
        Better["Optional Better Sidebar file action"]
        DshClient["DSH 0.2.2 Client adapter"]
        Tab["One docked UXML preview tab"]
        Core["Preview controller: revision, selection, and requests"]
        TabPort["TabPort"]
        FilePort["FilePort"]
        DraftPort["DraftPort"]
        EnginePort["EnginePort"]
        Engine["Engine adapter: uxml-preview 0.8.0 and Yoga WASM"]
        Check["Diagnostic policy: pure TypeScript"]
        Canvas["Shadow DOM canvas"]
        Chat["DSH editable chat draft"]
        NativeMenu --> DshClient
        Better --> DshClient
        DshClient -->|implements| TabPort
        TabPort -->|opens named kind| Tab
        Tab --> Core
        Core --> FilePort
        Core --> DraftPort
        Core --> EnginePort
        Core --> Check
        EnginePort --> Engine
        Engine -->|draws into| Canvas
        Canvas -->|selection| Tab
        FilePort -->|implemented by| DshClient
        DraftPort -->|implemented by| DshClient
        DshClient -->|guarded insert| Chat
    end
    subgraph Host["DSH Host: file authority"]
        HostAdapter["DSH 0.2.2 Host adapter"]
        Boundary["Session identity and canonical workspace checks"]
        Workspace["Session workspace: UXML and USS"]
        HostAdapter --> Boundary
        Boundary -->|read and watch| Workspace
    end
    User --> NativeMenu
    User --> Better
    DshClient -->|session-bound read and watch| HostAdapter
    User -->|reviews and sends| Chat
    Chat -->|normal DSH submission| Agent
    Agent -->|saves under DSH permissions| Workspace
```

Use the same `openPreview` operation for both file actions. Verify the captured session before opening. Do not register an automatic file claim. Better Sidebar is not a required dependency. The plugin tab does not call the agent or write files. The diagram shows the Host boundary needed for automatic USS reads. Use the public DSH interfaces where they meet the boundary checks. If they do not, add a small session-bound Host operation.

## 2. Open, select, request, and check again

```mermaid
sequenceDiagram
    actor U as User
    participant D as DSH Client adapter
    participant C as Preview controller
    participant F as FilePort and DSH Host
    participant W as Session workspace
    participant E as EnginePort and canvas
    participant Q as Diagnostic policy
    participant A as DSH chat and agent
    U->>D: Open UXML preview from a file menu
    D->>D: Confirm captured session and explicit tab kind
    D->>C: Start tab with session and source path
    C->>F: Load source and direct authorized USS files
    F-->>C: Return revision, sources, and dependency notices
    C->>E: Render revision at selected size and theme
    E-->>C: Return node map and structured warnings
    C->>Q: Check the same render revision
    Q-->>C: Return verdict and diagnostics
    U->>C: Select an element or a fixable warning
    U->>C: Add request to chat
    C->>D: Insert draft for current session and revision
    alt Draft accepted
        D->>A: Insert editable draft without submission
    else Draft stale or unavailable
        D-->>C: Return refusal
        C-->>U: Show reason and offer Copy request
    end
    opt User reviews and sends
        U->>A: Send through normal DSH chat
        A->>W: Save an edit under DSH permissions
        W-->>F: Report a watched file change
        F-->>C: Notify an approved file change
        C->>F: Load a new revision and cancel older reads
        F-->>C: Return new snapshot or a failure
        alt Current render succeeds
            C->>E: Render at the same size and theme
            E-->>C: Return current node map and warnings
            C->>Q: Check the saved revision
            Q-->>C: Return the current verdict
        else Read or render fails
            C-->>U: Show Not checked and mark last good view stale
        end
    end
```

The file load returns partial dependency notices for references it cannot resolve. It does not mark those references as loaded. A failure to load the root is not a partial success. The controller discards late results after a new load or a tab close. To keep a last good view during a risky render, draw into a separate staging container. Adopt the new container only after success for the current revision. Dispose the rejected render or the previous render in its own container. Do not reuse a container while its previous `dispose()` can still clear it.

Use `captureInsertion()` before asynchronous draft work. Before insertion, check the session, render revision, selection, and draft revision. If a new check succeeds, compare a selected warning with its new structured location and subject. Claim the warning cleared only when its identity is reliable and the relevant source was checked. Otherwise, say that the old warning could not be matched.

## 3. Data contracts

```mermaid
classDiagram
    class PreviewController
    class TabPort {
        <<interface>>
        +openPreview(request)
    }
    class FilePort {
        <<interface>>
        +loadSnapshot(request, signal)
        +watch(snapshot, signal)
    }
    class EnginePort {
        <<interface>>
        +render(snapshot, options, surface)
    }
    class DraftPort {
        <<interface>>
        +capture(session)
        +insert(ticket, text)
    }
    class SourceSnapshot {
        sessionId
        revision
        entrySource
        approvedStyleSheets
        dependencyNotices
    }
    class RenderHandle {
        revision
        sizeAndTheme
        elements
        warnings
        +dispose()
    }
    class DiagnosticPolicy {
        +classify(facts)
    }
    class Diagnostic {
        category
        reason
        subject
        approvedLocation
        revision
    }
    PreviewController ..> TabPort
    PreviewController ..> FilePort
    PreviewController ..> EnginePort
    PreviewController ..> DraftPort
    PreviewController ..> DiagnosticPolicy
    FilePort ..> SourceSnapshot : returns
    EnginePort ..> SourceSnapshot : reads
    EnginePort ..> RenderHandle : returns
    RenderHandle ..> DiagnosticPolicy : normalized facts
    DiagnosticPolicy ..> Diagnostic : returns
```

The interfaces above are illustrative, not final TypeScript signatures. The DSH adapter owns Cordis contexts, resource addresses, slot props, and remote errors. The engine adapter owns engine ASTs, numeric engine IDs, and DOM elements. Expose only view handles, normalized element hits, and plain diagnostic data to the controller. The diagnostic policy does not open files, query the DOM, or call DSH. Revisions must identify the active inputs, including the source and the selected render options. Zoom changes display scale only. It does not create a new layout revision.

## 4. Diagnostic decision: reuse the rules, not the old runtime

```mermaid
flowchart TD
    Snapshot["Load authorized sources and render the active revision"]
    Completed{"Did the current check complete?"}
    Facts["Normalize parser and render warnings"]
    Classify["Classify by reason and subject, not message text"]
    Incomplete["Not checked; mark any previous render stale"]
    Defect["Source issue: not-uss or invalid-value"]
    Limit["Preview differs or informational result"]
    Unknown["Show an unclassified warning without a fix action"]
    Location{"Verified location and current revision?"}
    Draft["Offer Add fix request to chat"]
    NoDraft["Show diagnostic without fix action"]
    Summary["Show all findings and a summary for this revision"]
    Snapshot --> Completed
    Completed -->|No| Incomplete
    Completed -->|Yes| Facts
    Facts --> Classify
    Classify -->|Known source defect| Defect
    Classify -->|Preview limit or informational| Limit
    Classify -->|Unknown reason or subject| Unknown
    Defect --> Location
    Location -->|Yes| Draft
    Location -->|No| NoDraft
    Draft --> Summary
    NoDraft --> Summary
    Limit --> Summary
    Unknown --> Summary
```

Classify each warning separately. If there are no findings or unresolved warnings, show **No issues detected**. If a check cannot complete, show **Not checked**. For a completed check, a confirmed source issue takes precedence over a fidelity notice in the summary. Keep both details visible. Do not treat a new or unknown warning as a confirmed defect. A missing dependency is separate from a syntax defect. Do not claim a clean check when it leaves the preview incomplete.

### Reuse decision

| Upstream candidate | Decision for DSH |
| --- | --- |
| `uxml-author` check results and tests | Adopt the distinction between a failed check, a source issue, and a fidelity warning. Use its test cases as a reference for original fixtures. Use the same diagnostic result for the tab and for the draft. |
| `uxml-author` visibility rules for hidden, emptied, and collapsed elements | Use `classifyVisibility(result)` from the public `uxml-preview@0.8.0` API if this feature is needed. The engine already includes the rules from `uxml-author`. Do not copy those rules back. Treat zero size and overflow as review hints, not automatic fixes. Defer these geometry hints until after the first release. |
| Warning classifier inside `uxml-author` | Implement a small TypeScript policy for the 0.8.0 warning contract. The older CLI classifies unknown warnings as problems. The DSH policy must show them without claiming a defect or offering a fix. |
| Prebuilt core, `check.js` as a whole, resolver, or CLI | Do not vendor them. The old core is 0.7.1. The checker combines render, path lookup assumptions, verdict, and a global API. The DSH Host must own path authorization. A second renderer would make checks harder to reproduce. |
| A future, small pure function that is missing from the npm API | Copy only after a review shows a benefit over a short local implementation. Pin its source commit. Keep it in an isolated module with tests, the Apache-2.0 license, applicable notices, and a record of changes. Prefer an upstream public API if the function serves more than one consumer. |

The proposed first release does not copy upstream source. It uses the npm engine and keeps its bundled license notices. Keep C# generation and the optional authoring skill outside the plugin. For a style-only request, keep the UXML name that C# can use to find the element.

## 5. DSH version and release boundaries

```mermaid
flowchart LR
    Shared["Shared controller, UI, engine, and diagnostic tests"]
    Current["DSH 0.2.2 adapter: rc.5 types and loader"]
    Next["Future DSH 0.2.3 adapter: target types and loader"]
    Good["0.1.0 artifact: DSH 0.2.2 only"]
    Trial["Separate prerelease artifact: test profiles only"]
    Gate{"Packing and real GUI checks pass?"}
    Release["Decide release tag and list exact install versions"]
    Hold["Keep the last known working artifact"]
    Shared --> Current
    Shared --> Next
    Current --> Good
    Next --> Trial
    Trial --> Gate
    Gate -->|Yes| Release
    Gate -->|No| Hold
```

Select the DSH adapter at build time. Compile it against pinned DSH types. Keep a common set of port contract tests. Test its real file menu, tab, watch, chat draft, disposal, and authenticated Yoga initialization in a clean profile. The first artifact must use `engines.dsh: ">=0.2.2-rc.5 <0.2.3-0"`. Do not publish a new adapter under `latest` until its compatibility and install paths pass review.

If the supported DSH Client blocks Yoga under its normal policy, stop the visual release. A Host rendering trial is a separate decision. Do not put a second render engine or a DOM shim in the default package.

## References

- [`uxml-author` 0.3.0 checker](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/src/check.js), [CLI result contract](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/scripts/preview.mjs), and [tests](https://github.com/ReuHomi/uxml-author/blob/c21ad120efbaf9a40f742645222d7468e738cedc/tests/exitcodes.mjs). Use them as design references.
- [`uxml-preview` 0.8.0 visibility API](https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/docs/api.en.md#classifyvisibilityresult) and [visibility implementation](https://github.com/ReuHomi/uxml-preview/blob/v0.8.0/src/render/visibility.ts). Use the public API instead of a copied checker.
- [PLAN.md](PLAN.md) gives the DSH API references, file checks, release gates, and package policy.
