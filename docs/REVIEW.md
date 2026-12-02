# Step 0 프로토타입 전방위 리뷰와 개선 계획

2026-12-02 · 대상 커밋 `1a305b4` · 분석: lead(Claude) + sol-code·sol-dsh(GPT-6.2 SOL) + luna-ux(GPT-6 LUNA)

## 0. 요약

- **현재 상태:** 내장 샘플 하나를 Yoga로 그리고, 요소를 고르고, 채팅 초안에 넣는 Step 0가 동작한다. `npm ci → build → test` 통과(2/2). 번들 263 KB / gzip 92 KB, Yoga WASM 인라인 확인.
- **DSH 호환:** 설치된 DSH는 `0.2.2-rc.5`이고 `engines.dsh: ">=0.2.2-rc.5 <0.2.3-0"`가 이를 받는다. 모듈 로더 래퍼, 빈 Host `apply`, `immediately`, React external 모두 설치본의 공식 템플릿 패턴과 같다.
- **가장 큰 약점 세 가지:**
  1. 엔진 호출·노드 인덱싱·DOM 오버레이·초안 생성이 `MountedPreview` 한 컴포넌트에 엉켜 있다. 엔진이나 DSH가 바뀌면 이 파일 전체가 흔들린다.
  2. 경고를 `message` 문자열로만 다룬다. 엔진 문서가 "문구는 API가 아니다"라고 명시한다. 종류·위치·노드를 잃는다.
  3. UX상 **"무엇을 바꿀지"가 패널에 없다.** 초안에 대상 정보만 들어가고 사용자는 채팅에서 다시 쓴다. 툴바 메뉴는 아래 drawer와 중복이다.

## 1. 코드 리뷰 (정확성)

| # | 위치 | 문제 | 조치 |
| --- | --- | --- | --- |
| C1 | `client.js:126-129` | `setHover(prev => pick(event))` — React 상태 업데이터 안에서 `composedPath()`를 부른다. 업데이터는 이벤트 디스패치 뒤에 실행되거나 재실행될 수 있어 경로가 비어 hover가 사라질 수 있다. | `pick`을 먼저 동기 계산한 뒤 값만 넘긴다. |
| C2 | `client.js:116` | 경고를 `message`로 중복 제거. 서로 다른 위치의 같은 문구가 합쳐지고, 문구가 바뀌면 분류가 깨진다. | `Warning` 객체(`kind`, `at`, `node`, `reason`)를 그대로 보관하고 줄 번호는 `at.span`에서 계산한다. |
| C3 | `client.js:35` | 노드마다 `uxml.slice(0,start).split('\n')` — O(N·L) 시간과 임시 문자열. 실제 파일에서는 수천 노드 × 수십 KB. | 줄 시작 오프셋을 한 번 만들고 이진 탐색. |
| C4 | `client.js:229-232` | 클립보드 쓰기가 늦게 끝나면 새 선택의 `copyText`/피드백을 지운다. | 완료 시점에 같은 텍스트인지 확인. |
| C5 | `client.js:215` vs `:68` | Fit 하한은 0.01, 수동 줌 하한은 0.05. Fit이 0.05 미만일 때 **축소(−)를 누르면 오히려 확대**된다. | 하한을 `min(0.05, fit)`으로 맞춘다. |
| C6 | `client.js:144,158` | `release()`에서 `result.dispose()`가 던지면 `stage.remove()`가 건너뛰어진다. | `try/finally`. |
| C7 | `client.js:186` | 오버레이 클리핑에 요청 크기(`width/height`)를 쓴다. 렌더가 실패해 이전 크기 그림이 남아 있으면 어긋난다. | 커밋된 크기(`drawnSize`) 사용. |
| C8 | `client.js:166` | WASM/CSP 판별이 에러 문구 정규식. | 초기화 단계(`readyEngine`)에서 난 오류인지로 판별. |

경쟁 상태 점검 결과: `await readyEngine()` 뒤의 취소 확인(`:99`)은 현재 파싱·렌더가 동기이므로 충분하다(sol-code 확인). stage 리스너는 stage 제거와 함께 수거되므로 누수는 아니다.

## 2. 효율

- **줄 계산(C3)** 이 실제 파일에서 유일한 비선형 비용이다.
- **오버레이**는 hover 변화마다 `getBoundingClientRect` 2~3회 + `offsetWidth` 강제 리플로 1회. 지금 규모에선 문제없다. 큰 화면에서 느려지면 `requestAnimationFrame`으로 묶는다(지금은 보류).
- **번들:** 92 KB gzip 대부분이 Yoga WASM(base64)과 엔진이다. 줄일 여지는 작다. `immediately: true`는 "첫 단계 prefetch"일 뿐 마운트가 아니므로(설치본 `dsh-client-modules/src/client/manifest.ts:44-67`) 측정용이 아니라면 `false`로 돌려 시작 비용을 없앨 수 있다. Step 1에서 탭을 열 때만 필요하므로 **끄는 것을 권장**.
- 테마 변경 = 전체 재렌더는 정상(테마가 레이아웃 입력). 줌은 재렌더하지 않음 — PLAN 요구대로 맞다.

## 3. 엔진(`uxml-preview`) 업데이트 수용성

사용 API: `loadLayoutEngine`, `parse(…, {resolveImport})`, `render(doc, el, {theme,size})`, `result.elements`, `result.warnings`, `result.dispose`, `NODE_ATTRIBUTE`, `PART_OWNER_ATTRIBUTE`, `node.spans.openTag`, `node.attributes`. 모두 공개 API다. 사적 파일 의존 없음.

| 예상 엔진 변화 | 현재 코드 영향 | 필요한 것 |
| --- | --- | --- |
| 컨트롤·레이아웃 개선(같은 API) | 없음 | 핀 올리고 테스트 |
| 경고 문구 변경 | **깨짐(C2)** | 구조화 경고 |
| 템플릿/`Instance` 확장 | `nodesOf`가 원본 트리만 순회 → 생성된 인스턴스 미포함 | 엔진이 돌려주는 확장 트리 기반 인덱스 |
| 규칙 출처(provenance) | 받을 자리 없음 | 노드 정보에 선택 필드 하나 |
| `classifyVisibility()` | 미사용 | 나중에 진단 drawer에 힌트로 |
| 스크롤 지원(현재 0.8.0은 `overflow:auto` 경고) | stage 자체 스크롤과 혼동 가능 | 별도 상호작용 모드(PLAN §4.4 그대로) |

**결론:** API 표면은 건강하다. 문제는 **이음매가 없다**는 것. `parse/render/nodesOf/경고 정규화`를 `src/engine.js` 하나로 빼면 엔진 업데이트가 그 파일과 테스트에서 끝난다. PLAN의 `EnginePort`를 인터페이스로 만들 필요는 없고, **함수 하나와 평범한 반환값**이면 충분하다.

## 4. DSH 업데이트 수용성

- 설치본 `0.2.2-rc.5` 확인(`app.asar/dsh/package.json`). 프로필 `package.json`은 런타임 버전 근거가 아니다.
- 로더 래퍼 `window.__ModuleLoader__.load({id,factory(require)})`, React external, 빈 Host `apply` 모두 설치된 `dsh-agent-preset` 템플릿과 같은 패턴(sol-dsh 확인).
- **0.2.3 계열:** 상한 `-0`으로 전부 거부되는 것은 의도대로. 공개 업그레이드 가이드 기준으로
  - slots/primitives/dockkit 동적 패키지화: 브라우저 bare alias는 유지 → **현 코드 자동 파손 아님**.
  - React 19: React를 external로 쓰고 제거된 API(`findDOMNode`, string ref 등)를 안 쓰므로 **자동 파손 아님**. `useId`, `useRef`, `useState`만 사용.
  - `responsive/theme-standard-prop`: 슬롯 props를 직접 만들지 않으므로 영향 없음. 단 `useTabInfo`, `inputActions`, `tab.actions.bindCommands`, `tab.signal/visible`은 대상 버전에서 재확인 필요.
- **이음매 제안:** DSH 접점은 `apply()`(등록 3개)와 슬롯 props 5개(`inputActions.captureInsertion/insertText`, `useTabInfo().tab.{actions.bindCommands, signal, visible}`)뿐이다. Step 1에서 `contextMenus`, `sidebarRight.openResource`, 파일 읽기/감시가 추가되면 이들을 `src/dsh.js` 한 파일에 모은다. 버전별 디렉터리(`adapters/dsh/v0_2_2/`)는 **두 번째 버전을 실제로 지원할 때** 만든다.
- **호환 점검 절차(최소):** ① 대상 버전 업그레이드 가이드 읽기 → ② `src/dsh.js`만 수정 → ③ 깨끗한 프로필에 tarball 설치 → ④ 메뉴·탭·초안·언로드 수동 확인 → ⑤ 그 다음에 `engines` 범위 변경.

## 5. UX/UI (사용자 관점)

### 5.1 지금 불편한 것

1. **변경 의도를 패널에서 못 쓴다.** 요소 선택 → 초안 추가 → 채팅창으로 가서 다시 작성. 초안에는 PLAN §2의 `Change:` 줄이 없다.
2. **툴바 로고 메뉴가 숨은 중복.** 메뉴 3개 중 2개(요소·진단)는 하단 drawer 토글과 같다. 남는 건 Reload 하나뿐인데 클릭 두 번이 필요하다.
3. **상태가 점 하나.** ✓/…/! 아이콘만 있고 글자가 없다. 줌 배율은 `title` 툴팁에만 있다.
4. **요소 목록이 평면.** `Tag#name · L12`가 계층 없이 나열돼 부모·자식을 알 수 없다.
5. **진단이 원문 문자열.** 종류·위치·대상 요소가 없고, 눌러도 아무 일이 없다.
6. ~~키보드: Esc로 선택 해제~~ — 하지 않기로 결정(2026-12-02). 패널 작업은 클릭 중심이고, 다른 요소를 클릭하면 선택이 바뀌며, 보낸 요청은 채팅 초안에서 지운다.

### 5.2 300 px 툴바 제안

```text
┌──────────────────────────────────┐
│ [↻] [1920×1080 ▾] [Runtime ▾] [⤢][−]42%[+] │
│ ┌──────────────── canvas ───────────────┐ │
│ └───────────────────────────────────────┘ │
│ ▸ 요소 7   ▸ 진단 0              ● 준비됨 │
│ Button#save-button · L8                  │
│ [ 무엇을 바꿀까요?                     ] │
│                        [채팅 초안에 추가] │
└──────────────────────────────────┘
```

- 로고 메뉴 제거, Reload는 아이콘 버튼으로 직접 노출. 1:1은 빼고 배율 숫자를 상시 표시(클릭하면 100%).
- 상태는 drawer 줄 오른쪽에 점+글자.
- 선택 시에만 "무엇을 바꿀까요?" 입력란이 나타난다. Enter = 초안 추가.

### 5.3 초안 형식

```text
Target: Button#save-button · sample.uxml:8
USS classes: .primary-action
Linked USS: sample.uss
Preview: 1920 × 1080, runtime
Change: 오른쪽 정렬로 바꿔줘
```

변경 의도가 비어 있으면 지금처럼 대상만 넣고 사용자가 채팅에서 이어 쓴다(버튼을 막지 않는다).

## 6. 실행 계획

### Phase A — 지금 바로 (이번 작업)

| 항목 | 근거 |
| --- | --- |
| C1~C7 수정 | §1 |
| `src/engine.js` 분리: 엔진 초기화, 파싱·렌더, 노드 인덱스(줄 오프셋+깊이), 구조화 경고 | §2, §3 |
| 엔진 순수 로직 테스트(줄 계산, 노드 인덱스, 경고 정규화) | 회귀 방지 |
| 툴바 단순화: 로고 메뉴 → Reload 버튼, 배율 상시 표시, 상태 글자 | §5.1-2,3 |
| 요소 목록 들여쓰기(깊이), 진단에 종류·줄 표시, 대상 노드 있으면 클릭 시 선택 | §5.1-4,5 |
| 변경 의도 입력란 + Enter, 초안에 `Change:` 줄 | §5.1-1 |

### Phase B — Step 1 (실제 파일)

- `contextMenus.register({target:'file'})` + `sidebarRight.openResource` + `.uxml` 판별.
- Host 측 경로 검증(PLAN §5.1의 7단계)과 USS 사전 읽기, `watch-roster.js` 연결.
- DSH 접점을 `src/dsh.js`로 모으기. `immediately: false` 전환 검토.
- 실제 GUI에서 CSP·메뉴 노출·Shift+F10 확인.

### Phase C — 이후

- 진단의 단일 경고 "수정 요청 추가"(PLAN §5.3), `classifyVisibility` 힌트.
- 요소 검색(요소 수가 많을 때), 오버레이 rAF 묶음.
- 0.2.3 어댑터는 실제 지원 결정 시.

## 7. 검증하지 못한 것

- 인증된 DSH Desktop 탭에서의 실제 렌더/CSP(PLAN §7의 미검증 항목 그대로).
- 설치본 asar 내부 `contextMenus`/`readBytes` 소스는 셸에서 열 수 없어 PLAN의 rc.5 unpkg 근거에 의존.
- UX 제안은 코드와 문서 기반 평가이며 실제 사용자 테스트가 아니다.

## 8. Phase A 완료 기록 (2026-12-02)

- 구현: §6 Phase A 전 항목. 엔진 접점은 `src/engine.js` 하나(`readyEngine`, `renderSource`, `indexNodes`, `normalizeWarnings`, `hit`).
- SOL 2차 리뷰에서 나온 추가 수정: 클립보드 요청은 객체 식별 + ref 동기 갱신, 축소 하한은 현재 배율 기준, 이전 렌더 정리 실패는 로그만 남기고 새 렌더 커밋, 경고 키에 전체 위치 포함, 렌더 경고는 `result.document` 기준, 외부 UXML 경고는 줄 대신 파일명만.
- 테스트 5개(줄 계산, 노드 인덱스·깊이, 경고 정규화·같은 줄 두 경고·외부 UXML). `npm test` 통과, 번들 265 KB / gzip 93 KB.
- 시각 확인: Edge headless(CDP)로 300 px·500 px에서 초기, 요소 drawer, 선택+라벨, 초안 실패 → 복사 경로를 확인. DSH 실제 탭이 아닌 가짜 props 하네스이므로 DSH 테마 토큰과 CSP는 미확인.
- 남은 작은 것: 300 px에서 프리셋이 `1920×10…`로 조금 잘림(툴팁으로 전체 확인 가능).

## 9. Phase B 기록 (2026-12-02)

### 구현

| 조각 | DSH 0.2.2-rc.5 API | 파일 |
| --- | --- | --- |
| 파일 우클릭 → **UXML 미리보기 열기** (`.uxml`만) | `contextMenus.register({ target: 'file' })` → `sidebarRight.openResource(addr, { kind: 'uxml-preview', destination: 'sidebar' })` | `src/dsh.js` |
| 탭이 자기 파일을 앎 | `useTabInfo().tab.contentId` = `dsh-resource://file/session/<id>/<path>` | `src/client.js`, `src/address.js` |
| UXML·USS 읽기 | `remote.workspaceFiles.readBytes(sessionId, path, { baseFile })` | `src/dsh.js`, `src/sources.js` |
| 저장 시 자동 갱신 | `resources.source(addr)` 버전 구독 + `pin` → `watch-roster.js` | `src/dsh.js`, `src/client.js` |

- 참조 형식: 상대 경로, `/Assets/...`, UI Builder의 `project://database/Assets/...?fileID=…`. 중첩 `@import` 포함. Unity 루트는 `Assets/` 상위 후보 중 `ProjectSettings/ProjectVersion.txt`가 있는 곳.
- 한도: USS 8개, 파일당 512 KiB, UTF-8(fatal). 거부되거나 못 읽은 참조는 엔진의 `import-unresolved` 진단으로 보인다.
- 일반 클릭은 여전히 텍스트 편집기를 연다(`patterns` 없음, kind로만 열림). 가이드 카드는 내장 샘플을 연다.
- DSH 접점은 `src/dsh.js`(등록·Remote·리소스)와 `src/address.js`(주소 문법) 두 파일. 빌드 진입점은 `src/dsh.js`.

### PLAN과 다르게 간 결정

**Host 쪽 경로 포함 검사(PLAN §5.1 6~7단계)를 만들지 않았다.** 근거: DSH 자체 HTML 미리보기(`ui-sidebar-documentpreview/src/client/html/read-relative.ts`)가 같은 문제를 클라이언트 문자열 검사 + Host의 세션 읽기 권한으로 푼다. `workspaceFiles` README도 "파일 읽기는 작업 공간 포함 검사를 하지 않고 조합된 파일시스템의 읽기 권한을 따른다"고 명시한다. 즉 이 플러그인이 읽을 수 있는 파일은 같은 세션의 에이전트와 DSH 내장 미리보기가 이미 읽을 수 있는 파일과 같다. 추가 방어로 `.uss` 확장자, 스킴·절대 경로·드라이브·역슬래시·NUL 거부, 파일 수·크기 한도를 둔다. 읽은 내용은 미리보기 화면에만 쓰이고, 초안에는 경로만 들어간다.
더 엄격한 경계가 필요해지면(예: 공개 배포 정책) 그때 Host 플러그인을 추가한다.

### 검증

- 테스트 10개: 경로 해석·거부, Unity 루트 후보, 주소 왕복(Windows 경로 포함), 중첩 `@import`·`project://database`·한도, 기존 엔진·감시 테스트.
- 브라우저 하네스(가짜 `remote`/`resources`/`contextMenus`, Edge CDP): `.uxml`에만 메뉴, `run` → `openResource` 인자, 탭 제목 `Menu.uxml`, USS 저장 → 한 번 재읽기 + "미리보기를 갱신했습니다" + 색 변경, 진단 `Common.uss:5`, 선택 → 초안에 절대 경로·줄·연결 USS·`Change:`.
- **미검증:** 실제 DSH 탭(메뉴 노출, Shift+F10, CSP 아래 Yoga, 실제 change feed), Better Sidebar 연동(PLAN Step 4).

### SOL 리뷰 반영

- 못 읽은 USS(나중에 생기는 파일, 지워졌다 다시 생기는 파일)와 첫 읽기에 실패한 UXML도 감시한다. 버전이 없는 감시는 첫 상태를 기준선으로만 쓴다.
- 여러 파일 변경을 150 ms로 묶어 한 번만 다시 읽는다. 수동 다시 불러오기는 즉시 실행한다.
- 탭이 닫히면(`tab.signal`) 진행 중인 읽기도 취소한다. `pin`은 `subscribe`가 이미 스트림을 붙잡으므로 제거했다.
- 512 KiB 한도는 `range.length`로 전송 전에 적용한다. USS 8개 한도는 성공이 아니라 시도 횟수로 센다.

### 상류(`uxml-preview`)에 올릴 것

- 중첩 `@import`의 `from`이 부모의 **원문 URL**이라, 다른 폴더의 같은 이름 USS(`a/main.uss`, `b/main.uss`가 각자 `shared.uss`를 import)가 엔진 안에서 하나로 합쳐진다. 엔진이 해석된 origin을 받거나 넘기도록 API를 바꾸면 `src/sources.js`의 `shortcut:` 주석을 걷어낼 수 있다.
