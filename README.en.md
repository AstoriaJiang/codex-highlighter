# Codex Highlighter

[简体中文](README.md) · macOS · Codex Tweaks API v3 · [MIT](LICENSE)

Select text in a Codex desktop reply to highlight or underline it. Press **Control + Option + H** to browse excerpts by conversation or export a reading list in Markdown.

This community package runs in the renderer through [Codex Tweaks](https://github.com/codex-tweaks/codex-tweaks). It stores marks locally and makes no network requests.

## Install

1. Connect an API v3 compatible version of [Codex Tweaks](https://github.com/codex-tweaks/codex-tweaks/releases) to the desktop client.
2. Choose **Code → Download ZIP** on GitHub and extract the archive.
3. In Tweaks, open **Packages → Install local package**. Select the folder containing `package.json` and `src/`. Enable **ct-highlighter** after compilation.
4. Select a few words in an assistant response, pick a color and reopen the conversation to check that the mark returns.

Before upgrading, export all marks as JSON. If Tweaks rejects a duplicate package, verify the backup before removing the old package and installing the new one. Keep the client’s local data intact.

## Use

| Action | How |
| --- | --- |
| Highlight | Select text within one assistant message and pick a color. The first swatch follows your current accent. Existing marks keep their color. |
| Underline | Click **U** after selecting text. Click **U** on a mark to toggle its style. |
| Edit or remove | Right-click a mark or select it again, then choose a color or **×**. |
| Browse | Press **Control + Option + H**, click **⇅** on the palette or open Highlighter in Settings. Choose a conversation to see its marks. |

## Backup and privacy

Export **JSON** for recovery or **Markdown** for reading. Transfer all marks or a single conversation to another device by importing JSON. Copy and paste are available if downloads are blocked. Imports skip duplicate IDs and matching anchors. Account sign-in does not sync marks. Restoring highlights in place requires access to the original conversation and matching message identifiers and text.

The local IndexedDB database stores selected text, up to 48 UTF-16 code units on each side, offsets, color, style, a message key and available conversation metadata. The library reports serialized backup size. Clearing app data can erase marks. Accounts using the same client profile may share local records. Keep plaintext backups and real excerpts out of public issues.

## Troubleshooting

- **Unassigned marks** — Open the original conversation and scroll to the marked reply. Version 1.1.3 attempts to recover missing conversation IDs when the message key and text match. Unresolved records stay available. A missing title falls back to the conversation ID.
- **Missing settings entry** — Try the shortcut or **⇅**. Check compilation, activation and logs in Tweaks.
- **Missing highlight** — Cross-message selections, input fields and some embedded components are unsupported. Regenerated replies, repeated text and desktop UI changes can prevent matching. Conversation detection still needs testing across desktop versions.

## Development

Use a recent Node.js and npm. No npm dependencies are required.

```bash
npm test
node --check src/index.js
# Optional integration fixture. Set CHROME to override the macOS Chrome path.
bash tests/run-browser.sh
```

Issues and pull requests are welcome. Include macOS, client, Tweaks and package versions with a minimal example using fictional text. Remove account information and conversation IDs before sharing.

[MIT License](LICENSE)
