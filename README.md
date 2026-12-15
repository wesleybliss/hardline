# Hardline

A minimal Matrix desktop client built with [Native Shell (NSH)](https://nsh.dev/) in TypeScript/TSX.

## Features

- **Matrix Client-Server API v3**: `.well-known` homeserver discovery, password & access-token sign-in, long-polling `/sync` with reconnect backoff, Matrix Spaces, DMs (`m.direct`), rooms, invites, edits (`m.replace`), reactions (`m.annotation`), replies, redactions, and history pagination.
- **Image & file support**: attach via file picker (`+`), drag-and-drop onto the chat pane, or paste images directly from the clipboard; thumbnail previews before sending; inline image previews with full-screen lightbox and authenticated `mxc://` media downloads (`/client/v1/media` with `/media/v3` fallback) cached on disk under `~/.cache/hardline/images`.
- **Text formatting & codeblocks**: `**bold**`, `*italic*`, `~~strike~~`, `` `inline code` ``, `> quotes`, bulleted/numbered lists, links, and fenced triple-backtick codeblocks rendered in monospace with a Copy button. Sends `org.matrix.custom.html` alongside plain text and renders incoming Matrix HTML.
- **Search current & all chats**: filter conversations in the sidebar or search message history scoped to either the **Current chat** or **All chats** (combining instant local search with Matrix `/search`).
- **Status, read & typing indicators**: live presence dots (online/away/offline) + self status menu, live typing indicators in the timeline and sidebar, delivery/read receipt checkmarks (`✓` / `✓✓` with reader tooltip), unread counts, and room encryption badges.
- **Demo workspace**: click **Preview demo workspace** on the sign-in screen to explore the interface offline.

## Run & Test

```sh
nsh run          # Launch native desktop app with hot reload
nsh check        # Type-check with TypeScript 7
nsh test         # Run headless UI and unit tests
nsh build        # Bundle to QuickJS bytecode
```

## Install

Grab a Linux build from the
[Releases](https://github.com/wesleybliss/hardline/releases) page:

| Format | Use |
| --- | --- |
| `.rpm` | Fedora / RHEL: `sudo dnf install ./hardline-*.rpm` |
| `.deb` | Debian / Ubuntu: `sudo apt install ./hardline_*.deb` |
| `.AppImage` | `chmod +x Hardline-*-linux-*.AppImage && ./Hardline-*-linux-*.AppImage` |
| `.tar.gz` | Extract and run `./Hardline` (portable; in-app updates use this archive) |
| `.zip` | Same layout as the tarball, zipped |

rpm / deb / AppImage installs self-update from the matching release asset
(download to `/tmp`, polkit/`dnf` or `apt-get`, then restart).

## Release

```sh
./release.sh            # bump patch in nsh.json, commit, tag, push
./release.sh --minor    # bump minor
./release.sh --major    # bump major
./release.sh -n         # dry-run
```

Pushing the `vX.Y.Z` tag runs `.github/workflows/release.yml`, which builds Linux
packages (tar.gz, zip, deb, rpm, AppImage), writes the `nsh/updater` manifest, and
publishes a GitHub Release. Packaged installs check for updates on launch (and
every 30 minutes) and show a refresh icon above the avatar when a newer release
is available. An rpm install downloads the new `.rpm` and installs it with
`pkexec dnf` rather than opening the tarball in a browser.

Local package build (after `nsh package --target linux -o dist`):

```sh
packaging/package.sh zip deb rpm appimage
```
