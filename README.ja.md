# dsh-uxml-preview

*[English](README.md) · [한국어](README.ko.md) · 日本語 · [简体中文](README.zh-CN.md)*

**Unity エディターを開かずに、DeepSeek Harness（DSH）のサイドバーで Unity UI
Toolkit の `.uxml` ファイルをプレビューします。**

このプラグインは [uxml-preview](https://github.com/ReuHomi/uxml-preview) を通じて、
UI Toolkit が使うレイアウトエンジン Yoga でファイルと USS をレイアウトします。
ファイルを保存するとプレビューが更新されます。要素を選び、その要素への変更
リクエストをチャットの下書きに追加できます。

> **ステータス:** 0.2.0。uxml-preview 0.9.0（基準 Unity 6.7）で動作します。[変更履歴](CHANGELOG.md)を参照してください。

![プレビューが描いた Loadout の司令コンソール画面](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/preview-loadout.png)

この画像は、プレビューが描いた `examples/loadout/Loadout.uxml` です。SVG のイラスト、色を付けたアイコン、独自フォントを使った 1920×1080 のゲーム画面です。

## 必要なもの

- DSH 0.2.2（`0.2.2-rc.5` 以降）または 0.3.x（`0.3.0-rc.1` 以降）、デスクトップ版または Web クライアント。
  DSH 0.2.3 のプレリリース版には対応していません。
- セッションのワークスペース内にある Unity プロジェクト。`/Assets/...` と
  `project://database/...` のパスは、プロジェクトに
  `ProjectSettings/ProjectVersion.txt` がある場合にだけ解決します。

## インストール

```sh
dsh plugin --profile <プロファイル> add dsh-uxml-preview
```

その後、DSH のウィンドウを再読み込みします。`<プロファイル>` はインストール先の DSH プロファイルです（例: `desktop`）。

### ソースからインストール

```sh
npm ci
npm test
npm run build
npm pack
```

できた `dsh-uxml-preview-<version>.tgz` を DSH のプラグインマネージャーで
インストールし、DSH のウィンドウを再読み込みしてください。

## 使い方

![左にチャット、右に UXML プレビュータブを表示した DSH](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/usage-chat.png)

実際の使用場面です。左がチャット、右がプレビュータブです。ポインターを重ねた要素は枠と名前（`Image#pilot · L30`）で示され、下のバーに要素数と診断数が出ます。

次のいずれかの方法でプレビューを開きます。

- ファイルツリーで `.uxml` ファイルを右クリックするか、ファイルを選んで
  **Shift+F10** を押し、**UXML プレビューを開く** を選びます。
- DSH のエディターでファイルを開き、ツールバーの **UXML プレビュー** を押します。
- Better Sidebar を入れている場合は、ファイルアクション **UXML プレビューを開く**
  またはタブアクション **UXML プレビュー** を使います。

プレビューパネルでできること:

- 表示サイズ（1920×1080、1280×720、1080×1920）と Unity テーマ（Runtime、
  Editor）を切り替え、拡大・縮小します。
- 要素にポインターを重ねるかクリックします。**要素** の一覧から選ぶこともできます。
- 変更内容を入力し（省略可）、**リクエストを追加** を押します。
  プラグインは要素、ソースの行、USS クラス、リンクされた USS ファイル、
  プレビューのサイズを下書きに追加します。送信するまで何も送られません。
  下書きに追加できない場合は、代わりに **リクエストをコピー** を表示します。
- **診断** で、解決できなかった参照と、Unity では描画が異なる機能を確認します。

ファイルを指定せずにプレビュータブを開くと、ワークスペース内の `.uxml`
ファイルの一覧を表示します。ファイルを選んでプレビューするか、内蔵のサンプルを
開くことができます。ゲーム画面全体を試すには、このリポジトリの
`examples/loadout/Loadout.uxml` を開いてください。

## 読み込むファイル

- 開いた `.uxml` ファイルと、そのファイルが `<Style src>` と `@import` で
  リンクしている `.uss` ファイル。
- 相対パス、`/Assets/...`、`project://database/...` の参照。そのほかのスキーム、
  絶対パス、`.uss` 以外のファイルは拒否します。
- USS ファイルはセッションのワークスペース内にある場合にだけ読み込みます。
  外にあるシートは適用も監視もしません。
- 1 回の読み込みで USS の読み取りは最大 8 回、1 ファイルは最大 512 KiB です。
- `<ui:Image source>`、`--unity-image`、`background-image: url()` が指す画像: PNG、JPEG、
  WebP、GIF、SVG をセッションのワークスペース内でだけ読み込みます。1 回の描画で最大 64 回（フォントを含む）、
  1 ファイルは最大 2 MiB です。SVG は `uxml-preview/svg` が組み立て直し、スクリプトと外部参照は
  拒否します。相対パスの `url()` は UXML ファイルの隣、次にリンクされた各 USS ファイルの隣で
  探します。`resource()` 参照はプレースホルダーで描きます。
- `-unity-font` と `-unity-font-definition` が `.ttf` / `.otf` を指す場合も同じ方法で読み込み、
  そのフォントで描きます。Text Core のフォントアセット（`.asset`）は読み込まず、ブラウザーの既定フォントを使います。

## 制限

- 結果は Unity ではなく、Yoga と uxml-preview エンジンによるものです。Unity に
  近い結果になりますが、ピクセル単位では一致しません。
  [uxml-preview の精度に関するドキュメント](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)を
  参照してください。
- DSH 0.2.2 と 0.3.0 では、エディターのツールバーボタンはサイドバーのセッションで
  ファイルを開きます。別のセッションに属するファイルは開けない場合があります。
  その場合はファイルツリーを使ってください。
- 2 段階以上ネストした `@import` は解決できない場合があります
  （[uxml-preview#24](https://github.com/ReuHomi/uxml-preview/issues/24)）。

## ライセンス

[Apache-2.0](LICENSE)。バンドルには `uxml-preview`（Apache-2.0）と
`yoga-layout`（MIT）が含まれます。[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
を参照してください。

Unity と UI Toolkit は Unity Technologies の商標です。このプロジェクトは Unity
Technologies および DeepSeek とは無関係であり、両社の承認を受けたものでは
ありません。DeepSeek の名称とクジラのロゴはその所有者の商標であり、例ではクジラをサンプル画像としてのみ
使っています。`examples/loadout` のフォントと画像には個別の条件があります。[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) を参照してください。
