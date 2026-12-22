# pi-daybreak

[한국어 README](README.ko.md)

Choose an OpenAI Daybreak mode for each [Pi](https://pi.dev/) session. You can
request Blue in one session and standard safeguards in another, even in the same
project. The extension saves your choice in Pi's session history. It never reads
or writes `~/.pi/agent/daybreak.json`.

## Installation

If you use [pi-daybreak-param](https://github.com/MercuriusDream/pi-daybreak-param),
disable it in `pi config` first. Both extensions use the same command and request
field.

Install the extension from [npm](https://www.npmjs.com/package/pi-daybreak)
in your terminal:

```bash
pi install npm:pi-daybreak
```

Run `/reload` in any Pi session that's already open. Enter `/daybreak on` to
select Blue for the current session. Run `/daybreak status` to confirm that the
selection is `daybreak_blue`. Use `/new` to start a separate session in
`default` mode.

### Pin a release

To pin an npm release, append the version to the package name:

```bash
pi install npm:pi-daybreak@0.1.1
```

### Try it without installing

Use `-e` to load the extension for one run without adding it to your Pi settings.

```bash
pi -e npm:pi-daybreak
```

### Install from GitHub instead

With Git installed, run this command to use the default branch:

```bash
pi install git:github.com/nonetype/pi-daybreak
```

To pin a [GitHub release](https://github.com/nonetype/pi-daybreak/releases),
append its tag to the repository URL:

```bash
pi install git:github.com/nonetype/pi-daybreak@v0.1.1
```

## Choose a mode for the current session

Enter `/daybreak` to open the menu, or use a command below. Press Esc to close
the menu without changing your selection.

| Command | Action |
| --- | --- |
| `/daybreak on` or `/daybreak daybreak_blue` | Request `daybreak_blue`. |
| `/daybreak daybreak_red` | Request `daybreak_red`. |
| `/daybreak off` or `/daybreak standard` | Request standard safeguards with `standard`. |
| `/daybreak default` | Leave the request unchanged. |
| `/daybreak status` | Show the current selection without sending a request. |

`off` explicitly requests `standard`. `default` preserves any value set by the
model or another extension. If neither sets a value, the service applies its
default.

*   `/resume` and `/reload` restore the last mode saved on the active branch.
*   `/tree` follows the selection on the branch you switch to. A session created
    with `/fork` or `/clone` inherits the selection in the copied history.
    Changes in the new session don't affect the original.
*   Pi creates a session file when you send the first message. Until then, or
    when you use `--no-session`, the selection stays in memory only.

To start Pi with a temporary mode without changing your saved selection, run:

```bash
pi --daybreak-cyber daybreak_blue
```

The flag accepts `default`, `standard`, `daybreak_blue`, and `daybreak_red`.
The override ends when you select a mode with `/daybreak`, reload the extension,
or switch sessions.

## Supported requests

The extension sets `access_programs.cyber` only for Pi's `openai` provider
using the `openai-responses` API at `https://api.openai.com/v1`. The selection
is inactive for `openai-codex`, proxies, and other providers.

The status bar shows the mode you requested. OpenAI determines account access
and model compatibility as described in the
[Daybreak guide](https://developers.openai.com/api/docs/guides/daybreak).
If OpenAI rejects a request, the extension doesn't retry it in another mode.

## Update or remove the extension

Use the commands that match how you installed the extension. If you pinned
an npm version or a Git tag, Pi keeps that version when you update.

| Source | Update | Remove |
| --- | --- | --- |
| npm | `pi update npm:pi-daybreak` | `pi remove npm:pi-daybreak` |
| GitHub | `pi update git:github.com/nonetype/pi-daybreak` | `pi remove git:github.com/nonetype/pi-daybreak` |

After updating or removing the extension, run `/reload` in open Pi sessions.

## Development and testing

If you've cloned the repository, run the extension from the repository root:

```bash
pi -e ./src/index.ts
```

To use your local changes across sessions, install the package from the same
directory:

```bash
pi install "${PWD}"
```

The extension was tested with Pi 1.11.0 and Node.js 26. To install development
dependencies, check types, and run the integration tests, run:

```bash
npm ci
npm run typecheck
npm test
```

The [integration tests](tests/daybreak.test.ts) create sessions with the Pi SDK
and mock HTTP requests to check request bodies and session restoration. You
don't need a real API key.
