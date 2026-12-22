# Codex Highlighter for macOS

[简体中文](README.md) · English　|　[Download ZIP](https://github.com/AstoriaJiang/codex-highlighter/archive/refs/heads/main.zip) · [Install](#install) · [Quick reference](#quick-reference) · [FAQ](#faq)

**Highlight a passage in Codex and find it again by conversation.**

Select a command you want to remember and pick a color. Reopen the conversation to see the mark in context. When you're ready to write up a discussion, export its highlights as a Markdown file.

![Illustration of git status highlighted in orange, git diff underlined in blue and a floating palette with the orange accent first](docs/preview.svg)

- **Two styles.** Highlight a conclusion or underline a command. Recolor either at any time.
- **Your accent first.** The first swatch follows your Codex accent, including custom colors. Existing marks keep their original colors.
- **A library organized by conversation.** Press <kbd>Control</kbd> + <kbd>Option</kbd> + <kbd>H</kbd> and choose a title to read its excerpts.
- **Local storage.** The package makes no network requests. Export Markdown for notes or JSON for backups.

## Install

You'll need macOS, the Codex desktop app and an API v3 compatible version of [Codex Tweaks](https://github.com/codex-tweaks/codex-tweaks/releases). Connect Tweaks to the desktop app first.

1. **Download and extract** the [package ZIP](https://github.com/AstoriaJiang/codex-highlighter/archive/refs/heads/main.zip).
2. **Install the folder.** In Codex Tweaks, choose **Packages → Install local package**. Select the extracted folder containing `package.json` and `src/`.
3. **Enable** `ct-highlighter` once compilation finishes.

Select a few words in a single assistant reply. The palette should appear when you release the mouse.

## Quick reference

| Action | How |
| --- | --- |
| Highlight | Select text and pick a color |
| Underline | Select text and click <kbd>U</kbd> |
| Switch styles | Right-click a mark and click <kbd>U</kbd> |
| Recolor or remove | Right-click a mark and choose another color or <kbd>×</kbd> |
| Open the library | Press <kbd>⌃</kbd> + <kbd>⌥</kbd> + <kbd>H</kbd> or click <kbd>⇅</kbd> on the palette |
| Review excerpts | Choose a conversation title to see its excerpts, colors and styles |

## Export and transfer

**Making notes?** Open the library, choose a conversation and click **Export Markdown**. The file includes the conversation title, excerpts, colors and mark types.

**Moving to another Mac?** Signing in to the same account does not sync marks.

1. On the old device, choose **Export all** or open one conversation and choose **Export conversation JSON**.
2. Transfer the JSON file to the new device. Install the package, open the library and choose **Import JSON**. Duplicates are skipped.
3. Open the original conversation. Marks reappear in place when the message identifiers and text match.

> [!TIP]
> If the client blocks downloads, use **Copy all JSON** and **Paste import**. Keep JSON for recovery and Markdown for reading.

## FAQ

<details>
<summary><strong>Why are some marks unassigned?</strong></summary>

Older records may lack conversation IDs. Open the original conversation and scroll to the marked reply. Version 1.1.3 attempts to match the message key and text, then saves the conversation ID. Unmatched marks remain in the library. If only the title is missing, the library shows the ID.

</details>

<details>
<summary><strong>What if Highlighter is missing from Settings?</strong></summary>

Try <kbd>⌃</kbd> + <kbd>⌥</kbd> + <kbd>H</kbd> or click <kbd>⇅</kbd> on the palette. If neither works, check compilation, activation and logs in Tweaks.

</details>

<details>
<summary><strong>What can I mark? Why might a mark disappear?</strong></summary>

Select text within one supported assistant reply. Cross-message selections, input fields and some embedded components are unsupported. Regenerated replies, repeated passages and desktop UI changes can prevent matching. Conversation detection still needs testing across client versions.

</details>

<details>
<summary><strong>What gets saved? How do I upgrade?</strong></summary>

Local IndexedDB stores the selected text, up to 48 UTF-16 code units on each side, position, style and conversation metadata. The library reports JSON backup size. Accounts sharing a client profile may see the same marks.

Export all JSON and verify your backup before upgrading. If Tweaks reports a duplicate package, remove the old package and follow the installation steps above. Clearing app data can erase marks. Backups contain plaintext excerpts, so keep them private.

</details>

## Development and feedback

Use a recent Node.js and npm. No third-party dependencies are required.

```bash
npm test
# Optional browser test. Set CHROME to override the local Chrome path.
bash tests/run-browser.sh
```

[Text anchors](src/anchors.js) · [Conversation detection](src/conversations.js) · [Storage](src/storage.js) · [Toolbar and rendering](src/index.js)

When [reporting a problem](https://github.com/AstoriaJiang/codex-highlighter/issues), include your macOS, Codex, Tweaks and package versions. Use fictional sample text and remove conversation IDs and account details.

Community project under the [MIT License](LICENSE).
