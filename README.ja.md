# dsh-uxml-preview

*[English](README.md) · [한국어](README.ko.md) · 日本語 · [简体中文](README.zh-CN.md)*

**Unity エディターを開かずに、DeepSeek Harness（DSH）のサイドバーで Unity UI
Toolkit の `.uxml` ファイルをプレビューします。**

このプラグインは [uxml-preview](https://github.com/ReuHomi/uxml-preview) を通じて、
UI Toolkit が使うレイアウトエンジン Yoga でファイルと USS をレイアウトします。
ファイルを保存するとプレビューが更新されます。要素を選び、その要素への変更
リクエストをチャットの下書きに追加できます。

> **ステータス:** 正式リリース前（`0.1.0-step.x`）です。まだ npm には公開していません。

![要素を選択したロードアウトのプレビュー](docs/images/preview-loadout.png)

この画像は、プレビューパネルで要素を選択した状態の `examples/loadout/Loadout.uxml`（1920×1080 のゲーム用ロードアウト画面）を示します。

## 必要なもの

- DSH `>=0.2.2-rc.5 <0.2.3-0`（デスクトップ版または Web クライアント）
- セッションのワークスペース内にある Unity プロジェクト。`/Assets/...` と
  `project://database/...` のパスは、プロジェクトに
  `ProjectSettings/ProjectVersion.txt` がある場合にだけ解決します。

## ソースからインストール

```sh
npm ci
npm test
npm run build
npm pack
```

できた `dsh-uxml-preview-<version>.tgz` を DSH のプラグインマネージャーで
インストールし、DSH のウィンドウを再読み込みしてください。

## 使い方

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

## 制限

- 結果は Unity ではなく、Yoga と uxml-preview エンジンによるものです。Unity に
  近い結果になりますが、ピクセル単位では一致しません。
  [uxml-preview の精度に関するドキュメント](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)を
  参照してください。
- DSH 0.2.2 では、エディターのツールバーボタンはサイドバーのセッションで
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
ありません。
