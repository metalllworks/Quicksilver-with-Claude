# Quicksilver with Claude

Lets [Claude Code](https://claude.com/claude-code) use your Quicksilver browser: open tabs, read pages, click, type, press keys, scroll, take screenshots and run JavaScript. Part of the [Mercury Project](https://mercprojects.github.io).

Two pieces:

| Piece | What it does |
|---|---|
| `extension/` | A Quicksilver extension. It connects to the bridge on your computer and carries out Claude's actions in your tabs. |
| `bridge/quicksilver-claude` | A small Python program (no dependencies) that Claude Code runs as an MCP server. |

Works with Quicksilver 2.3 and newer on Windows, macOS, Linux and Mercury.

## Install

1. Download this repository (or the release .zip) and unzip it somewhere it can stay.
2. In Quicksilver, click the puzzle-piece button next to the address bar (or press Ctrl+Shift+E), choose **Load unpacked extension**, and pick the folder you unzipped.
3. Add the bridge to Claude Code:

   ```
   claude mcp add quicksilver -- python3 /full/path/to/bridge/quicksilver-claude
   ```

   On Windows, use `py` instead of `python3` (it needs [Python](https://www.python.org/downloads/) 3.8 or newer).

4. Start Claude Code. The extension's button shows **ON** once Claude is connected.

## Tools

`tabs_list`, `tab_open`, `tab_select`, `tab_close`, `navigate` (a URL, or back / forward / reload), `get_page_text`, `read_page` (headings and interactive elements tagged `[ref_N]`), `find`, `click` (a ref or an x,y point), `type`, `key`, `scroll`, `screenshot`, `javascript`.

## Privacy and safety

- Everything stays on your computer. The bridge listens on 127.0.0.1 only, and it accepts a connection only from this extension's own origin, so web pages can't talk to it.
- Tabs in private windows are never shown to Claude.
- The extension's button turns Claude off and on. While it's off, Claude can't do anything in the browser.
- Claude acts in your signed-in tabs. Watch what it does, and don't ask it to enter passwords or payment details.
- Only one Claude Code session can use Quicksilver at a time.

## Check it

```
python3 bridge/quicksilver-claude --selftest
```
