# Codex Highlighter for macOS

简体中文 · [English](README.en.md)　|　[下载 ZIP](https://github.com/AstoriaJiang/codex-highlighter/archive/refs/heads/main.zip) · [安装](#安装) · [操作速查](#操作速查) · [常见问题](#常见问题)

**在 Codex 回复里划重点，按会话找回来。**

读到一条想留着的命令，选中它，点一下色板。下次打开会话，标记会随原文一起恢复。想把一场讨论整理成笔记，打开标记库就能导出这个会话的摘录。

![操作示意图：橙色高亮 git status，蓝色下划线标出 git diff，浮动色板首位为当前橙色强调色](docs/preview.svg)

- **两种标记**　用淡色背景突出结论，用下划线标出命令。两种样式都能随时改色。
- **跟随强调色**　色板第一格取自 Codex 当前强调色，包括自定义颜色。换主题后，已有标记保留原色。
- **按会话回看**　按 <kbd>⌃ Control</kbd> + <kbd>⌥ Option</kbd> + <kbd>H</kbd> 打开标记库，点会话标题查看每条摘录。
- **本地保存**　插件不发送网络请求。用 Markdown 整理笔记，用 JSON 备份或换机。

## 安装

需要 macOS、Codex 桌面端，以及支持 API v3 的 [Codex Tweaks](https://github.com/codex-tweaks/codex-tweaks/releases)。先确认 Tweaks 已连接客户端。

1. **下载并解压** [插件 ZIP](https://github.com/AstoriaJiang/codex-highlighter/archive/refs/heads/main.zip)。
2. **安装功能包**　打开 Codex Tweaks → 功能包 → 安装本地包，选择解压后包含 `package.json` 和 `src/` 的文件夹。
3. **启用**　编译完成后，打开 `ct-highlighter` 旁的开关。

回到 Codex，在同一条助手回复中选中几个字。松开鼠标，看到上图中的色板就可以开始标记了。

## 操作速查

| 想做什么 | 怎么操作 |
| --- | --- |
| 添加高亮 | 选中文字，点击颜色 |
| 添加下划线 | 选中文字，点击 <kbd>U</kbd> |
| 切换样式 | 右键点击已有标记，再点 <kbd>U</kbd> |
| 改色或删除 | 右键点击标记，选新颜色或点 <kbd>×</kbd> |
| 打开标记库 | 按 <kbd>⌃</kbd> + <kbd>⌥</kbd> + <kbd>H</kbd>，或点色板上的 <kbd>⇅</kbd> |
| 回看摘录 | 在标记库中点击会话标题，查看原文、颜色和样式 |

## 导出与换机

**想把本次讨论整理成笔记？** 打开标记库 → 选择会话 → **导出 Markdown**。文件会保留会话标题、摘录、颜色和标记类型。

**想在另一台 Mac 上恢复标记？** 同一账号不会自动同步。按以下步骤迁移。

1. 在旧设备点 **导出全部**，或进入某个会话点 **导出本会话 JSON**。
2. 把 JSON 文件传到新设备，安装插件后打开标记库，点 **导入 JSON**。已有的重复标记会跳过。
3. 打开原会话。消息标识和原文匹配时，标记会重新显示在正文里。

> [!TIP]
> 如果客户端没有弹出下载窗口，可以用「复制全部 JSON」和「粘贴导入」。Markdown 供阅读，恢复时请使用 JSON。

## 常见问题

<details>
<summary><strong>为什么有些标记显示为「尚未归档」？</strong></summary>

旧标记可能缺少会话 ID。打开原会话，滚动到标记所在的回答。v1.1.3 会尝试匹配消息标识和原文，成功后自动归档。匹配失败时记录仍会保留。如果只缺少标题，标记库会显示会话 ID。

</details>

<details>
<summary><strong>设置里没有「荧光笔 · Highlighter」，怎么办？</strong></summary>

按 <kbd>⌃</kbd> + <kbd>⌥</kbd> + <kbd>H</kbd> 或点色板的 <kbd>⇅</kbd>。如果两个入口都没反应，检查 Tweaks 中的编译结果、启用开关和运行日志。

</details>

<details>
<summary><strong>哪些内容可以标记？为什么有时无法恢复？</strong></summary>

每次只能选择一条可识别的助手回复中的文字。用户输入框、跨消息选区和部分嵌入组件不受支持。重新生成回答、重复句子或桌面端界面变化都可能影响定位。不同客户端版本的会话识别仍需验证。

</details>

<details>
<summary><strong>会保存整段回答吗？如何升级？</strong></summary>

插件只保存选中文字、前后各最多 48 个 UTF-16 代码单元，以及定位、样式和会话信息。数据存放在本机 IndexedDB，标记库显示的是 JSON 备份大小。切换账号可能仍能看到同一客户端配置中的标记。

升级前先导出全部 JSON 并确认备份可用。若 Tweaks 提示重名，可移除旧功能包，再按上面的步骤安装。清除应用数据可能导致标记丢失。备份含明文摘录，请勿公开分享。

</details>

## 开发与反馈

使用近期版本的 Node.js 和 npm，无需安装第三方依赖。

```bash
npm test
# 可选：使用本机 Chrome 运行浏览器测试，可通过 CHROME 指定路径
bash tests/run-browser.sh
```

[文本定位](src/anchors.js) · [会话识别](src/conversations.js) · [本地存储](src/storage.js) · [工具栏与绘制](src/index.js)

[反馈问题](https://github.com/AstoriaJiang/codex-highlighter/issues)时，请附上 macOS、Codex、Tweaks 和插件版本，用虚构文本描述复现步骤，隐去会话 ID 和个人信息。

社区项目，采用 [MIT 许可证](LICENSE)。
