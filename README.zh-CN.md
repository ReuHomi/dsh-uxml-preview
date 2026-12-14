# dsh-uxml-preview

*[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · 简体中文*

**无需打开 Unity 编辑器，即可在 DeepSeek Harness（DSH）侧边栏中预览 Unity UI
Toolkit 的 `.uxml` 文件。**

本插件通过 [uxml-preview](https://github.com/ReuHomi/uxml-preview)，使用 UI
Toolkit 所用的布局引擎 Yoga 对文件及其 USS 进行布局。保存文件后，预览会自动
刷新。你可以选中一个元素，并把针对它的修改请求加入聊天草稿。

> **状态：** 0.2.0，基于 uxml-preview 0.9.0（以 Unity 6.7 为基准）。参见[更新日志](CHANGELOG.md)。

![预览绘制的 Loadout 指挥控制台界面](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/preview-loadout.png)

此图是预览绘制的 `examples/loadout/Loadout.uxml`：一个使用 SVG 插画、着色图标和自定义字体的 1920×1080 游戏界面。

## 环境要求

- DSH 0.2.2（自 `0.2.2-rc.5` 起）或 0.3.x（自 `0.3.0-rc.1` 起），桌面版或 Web 客户端。
  不支持 DSH 0.2.3 预发布版本。
- 会话工作区中的 Unity 项目。只有当项目中存在
  `ProjectSettings/ProjectVersion.txt` 时，才会解析 `/Assets/...` 和
  `project://database/...` 路径。

## 安装

```sh
dsh plugin --profile <配置名> add dsh-uxml-preview
```

然后重新加载 DSH 窗口。`<配置名>` 是要安装到的 DSH 配置（例如 `desktop`）。

### 从源码安装

```sh
npm ci
npm test
npm run build
npm pack
```

用 DSH 插件管理器安装生成的 `dsh-uxml-preview-<version>.tgz`，然后重新加载
DSH 窗口。

## 使用方法

![左侧为聊天、右侧为 UXML 预览标签页的 DSH](https://raw.githubusercontent.com/ReuHomi/dsh-uxml-preview/main/docs/images/usage-chat.png)

实际使用场景：左侧是聊天，右侧是预览标签页。鼠标悬停的元素会显示边框和名称（`Image#pilot · L30`），底部栏显示元素数和诊断数。

可以通过以下任一方式打开预览：

- 在文件树中右键点击 `.uxml` 文件（或选中文件后按 **Shift+F10**），然后选择
  **打开 UXML 预览**。
- 在 DSH 编辑器中打开文件，点击工具栏中的 **UXML 预览**。
- 如果安装了 Better Sidebar，可以使用其文件操作 **打开 UXML 预览** 或标签页
  操作 **UXML 预览**。

在预览面板中，你可以：

- 切换视口尺寸（1920×1080、1280×720、1080×1920）和 Unity 主题（Runtime、
  Editor），并进行缩放。
- 将指针悬停在元素上或点击元素，也可以从 **元素** 列表中选择。
- 输入修改内容（可选），然后点击 **将请求加入聊天草稿**。插件会把元素、源代码行、
  USS 类、关联的 USS 文件和预览尺寸加入聊天草稿。在你发送之前，不会发送任何
  内容。如果无法加入草稿，插件会改为显示 **复制请求**。
- 在 **诊断** 中查看无法解析的引用，以及 Unity 绘制方式不同的功能。

不指定文件直接打开预览标签页时，会列出工作区中的 `.uxml` 文件。你可以选择
一个文件进行预览，也可以打开内置示例。要试用完整的游戏界面，请打开本仓库中的
`examples/loadout/Loadout.uxml`。

## 读取哪些文件

- 你打开的 `.uxml` 文件，以及它通过 `<Style src>` 和 `@import` 引用的 `.uss`
  文件。
- 相对路径、`/Assets/...` 和 `project://database/...` 引用。其他协议、绝对
  路径和非 `.uss` 文件不会被读取。
- 只读取会话工作区内的 USS 文件。工作区以外的样式表既不会应用，也不会被监视。
- 每次加载最多读取 8 次 USS，每个文件最大 512 KiB。
- `<ui:Image source>`、`--unity-image` 和 `background-image: url()` 引用的图片：PNG、JPEG、
  WebP、GIF 和 SVG，只在会话工作区内读取；每次渲染最多读取 64 次（含字体），每个文件最大 2 MiB。SVG 由
  `uxml-preview/svg` 重建，脚本和外部引用会被拒绝。相对路径的 `url()` 先在 UXML 文件旁查找，
  再在每个链接的 USS 文件旁查找。`resource()` 引用显示为占位图。
- `-unity-font` 和 `-unity-font-definition` 指向 `.ttf` / `.otf` 文件时，也以同样方式读取并用该字体绘制。
  Text Core 字体资源（`.asset`）不会读取，文本使用浏览器默认字体。

## 限制

- 结果来自 Yoga 和 uxml-preview 引擎，而不是 Unity。结果与 Unity 接近，但并非
  逐像素一致。请参阅
  [uxml-preview 精度说明](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)。
- 在 DSH 0.2.2 和 0.3.0 中，编辑器工具栏按钮会用侧边栏所属的会话打开文件。属于其他
  会话的文件可能无法打开，此时请使用文件树。
- 嵌套两层及以上的 `@import` 可能无法解析
  （[uxml-preview#24](https://github.com/ReuHomi/uxml-preview/issues/24)）。

## 许可证

[Apache-2.0](LICENSE)。打包内容包含 `uxml-preview`（Apache-2.0）和
`yoga-layout`（MIT）。请参阅 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

Unity 和 UI Toolkit 是 Unity Technologies 的商标。本项目与 Unity Technologies
及 DeepSeek 无关，也未获得其认可。DeepSeek 名称和鲸鱼标志是其所有者的商标，示例仅将鲸鱼用作样例图片。
`examples/loadout` 中的字体和图片另有条款，见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
