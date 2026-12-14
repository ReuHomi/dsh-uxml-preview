# dsh-uxml-preview

*[English](README.md) · 한국어 · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)*

**Unity 에디터를 열지 않고 DeepSeek Harness(DSH) 사이드바에서 Unity UI Toolkit
`.uxml` 파일을 미리 봅니다.**

이 플러그인은 [uxml-preview](https://github.com/ReuHomi/uxml-preview)를 통해
UI Toolkit이 쓰는 레이아웃 엔진인 Yoga로 파일과 USS를 배치합니다. 파일을
저장하면 미리보기가 새로 고쳐집니다. 요소를 골라 그 요소에 대한 변경 요청을
채팅 초안에 넣을 수 있습니다.

> **상태:** 0.2.0. uxml-preview 0.9.0(기준 Unity 6.7) 위에서 동작합니다. [변경 내역](CHANGELOG.md)을 참고하세요.

![미리보기가 그린 Loadout 지휘 콘솔 화면](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/preview-loadout.png)

이 이미지는 `examples/loadout/Loadout.uxml`을 미리보기가 그린 모습입니다. SVG 그림, 색을 입힌 아이콘, 사용자 폰트가 들어간 1920×1080 게임 화면입니다.

## 요구 사항

- DSH 0.2.2(`0.2.2-rc.5`부터) 또는 0.3.x(`0.3.0-rc.1`부터), 데스크톱 또는 웹 클라이언트.
  DSH 0.2.3 사전 출시판은 지원하지 않습니다.
- 세션 작업 공간 안의 Unity 프로젝트. `/Assets/...`와 `project://database/...`
  경로는 프로젝트에 `ProjectSettings/ProjectVersion.txt`가 있을 때만 해석합니다.

## 설치

```sh
dsh plugin --profile <프로필> add dsh-uxml-preview
```

그다음 DSH 창을 다시 불러옵니다. `<프로필>`은 설치할 DSH 프로필입니다(예: `desktop`).

### 소스에서 설치

```sh
npm ci
npm test
npm run build
npm pack
```

만들어진 `dsh-uxml-preview-<버전>.tgz`를 DSH 플러그인 관리자로 설치한 뒤
DSH 창을 새로 고치세요.

## 사용법

![왼쪽은 채팅, 오른쪽은 UXML 미리보기 탭인 DSH 화면](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/usage-chat.png)

실제 사용 장면입니다. 왼쪽은 채팅, 오른쪽은 미리보기 탭입니다. 마우스를 올린 요소에 테두리와 이름(`Image#pilot · L30`)이 표시되고, 아래 막대에 요소 수와 진단 수가 나옵니다.

다음 중 한 가지 방법으로 미리보기를 엽니다.

- 파일 트리에서 `.uxml` 파일을 우클릭하거나, 파일을 선택하고 **Shift+F10**을
  누른 뒤 **UXML 미리보기 열기**를 고릅니다.
- DSH 편집기에서 파일을 열고 도구 모음의 **UXML 미리보기**를 누릅니다.
- Better Sidebar를 설치했다면 파일 동작 **UXML 미리보기 열기**나 탭 동작
  **UXML 미리보기**를 씁니다.

미리보기 패널에서 할 수 있는 일:

- 화면 크기(1920×1080, 1280×720, 1080×1920)와 Unity 테마(Runtime, Editor)를
  바꾸고 확대·축소합니다.
- 요소에 마우스를 올리거나 클릭하고, **요소** 목록에서 고를 수도 있습니다.
- 바꿀 내용을 적고(생략 가능) **채팅 초안에 요청 추가**를 누릅니다. 플러그인은
  요소, 소스 줄, USS 클래스, 연결된 USS 파일, 미리보기 크기를 채팅 초안에
  넣습니다. 직접 보내기 전에는 아무것도 전송되지 않습니다. 초안에 넣지 못하면
  대신 **요청 복사**를 보여 줍니다.
- **진단**에서 해석하지 못한 참조와 Unity가 다르게 그리는 기능을 확인합니다.

파일 없이 미리보기 탭을 열면 작업 공간의 `.uxml` 파일 목록을 보여 줍니다.
파일을 골라 미리 보거나 내장 샘플을 열 수 있습니다. 게임 화면 전체를 보려면
이 저장소의 `examples/loadout/Loadout.uxml`을 여세요.

## 읽는 파일

- 사용자가 연 `.uxml` 파일과, 그 파일이 `<Style src>`와 `@import`로 연결한 `.uss` 파일.
- 상대 경로, `/Assets/...`, `project://database/...` 참조. 다른 스킴, 절대
  경로, `.uss`가 아닌 파일은 거부합니다.
- USS 파일은 세션 작업 공간 안에 있을 때만 읽습니다. 밖에 있는 시트는
  적용하지도 감시하지도 않습니다.
- 한 번 불러올 때 USS 읽기는 최대 8번, 파일 하나는 최대 512 KiB입니다.
- `<ui:Image source>`, `--unity-image`, `background-image: url()`이 가리키는 이미지:
  PNG, JPEG, WebP, GIF, SVG를 세션 작업 공간 안에서만 읽습니다. 한 번 그릴 때 최대 64번(폰트 포함),
  파일 하나는 최대 2 MiB입니다. SVG는 `uxml-preview/svg`가 다시 만들며, 스크립트와 외부
  참조는 거부합니다. 상대 경로 `url()`은 UXML 파일 옆에서 먼저 찾고, 다음으로 연결된 각 USS
  파일 옆에서 찾습니다. `resource()` 참조는 자리 표시 이미지로 그립니다.
- `-unity-font`, `-unity-font-definition`이 `.ttf`/`.otf` 파일을 가리키면 같은 방식으로 읽어
  그 폰트로 그립니다. Text Core 폰트 에셋(`.asset`)은 읽지 않고 브라우저 기본 폰트를 씁니다.

## 한계

- 결과는 Unity가 아니라 Yoga와 uxml-preview 엔진에서 나옵니다. Unity와
  가깝지만 픽셀 단위로 같지는 않습니다.
  [uxml-preview 정확도 문서](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)를
  참고하세요.
- DSH 0.2.2와 0.3.0에서 편집기 도구 모음 버튼은 사이드바의 세션으로 파일을 엽니다.
  다른 세션에 속한 파일은 열리지 않을 수 있습니다. 그럴 때는 파일 트리를
  쓰세요.
- 두 단계 이상 중첩된 `@import`는 해석되지 않을 수 있습니다
  ([uxml-preview#24](https://github.com/ReuHomi/uxml-preview/issues/24)).

## 라이선스

[Apache-2.0](LICENSE). 번들에는 `uxml-preview`(Apache-2.0)와
`yoga-layout`(MIT)이 들어 있습니다. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)를
참고하세요.

Unity와 UI Toolkit은 Unity Technologies의 상표입니다. 이 프로젝트는 Unity
Technologies나 DeepSeek과 관계가 없으며 그들의 보증을 받지 않았습니다. DeepSeek이라는 이름과 고래 로고는
해당 소유자의 상표이며, 예제는 고래를 샘플 그림으로만 씁니다. `examples/loadout`의 폰트와 그림은 별도 조건을 따릅니다.
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)를 참고하세요.
