# Packaging

Release packages wrap the directory `nsh package --target linux` already built
(`dist/Hardline/`: the runner plus its `nsh/` bundle). GitHub Actions runs that
first, then this script.

| OS | Formats | How |
| --- | --- | --- |
| Linux (x86_64, aarch64) | tar.gz (updater), zip, deb, rpm, AppImage | `nsh package` then `packaging/package.sh zip deb rpm appimage` |

Output goes to `dist/`. Tools: [nfpm](https://nfpm.goreleaser.com) (deb, rpm),
`appimagetool` (downloaded on demand).

```sh
nsh package --target linux -o dist
packaging/package.sh zip deb rpm appimage
```

## Layout

- `icon/`: source PNGs used in deb/rpm/AppImage.
- `linux/`: desktop entry, AppStream metainfo, `nfpm.yaml`. App id:
  `com.gammagamma.hardline`.

deb/rpm install the runner under `/usr/lib/hardline/` with `nsh/` beside it
(required by the host) and a `/usr/bin/hardline` symlink. AppImage keeps the
same side-by-side layout under `usr/bin/`.

## Self-update

Packaged installs detect how they were installed and update in place:

- **rpm / deb**: download the matching `.rpm` / `.deb` to `/tmp`, verify
  `SHA256SUMS`, then `pkexec dnf install` / `pkexec apt-get install` (polkit
  password dialog), and restart.
- **AppImage**: replace the running `.AppImage` file, then restart.
- **tar.gz / zip** (writable extract): `nsh/updater` consumes
  `Hardline-<ver>-linux-<arch>.tar.gz` plus `latest.json` / `SHA256SUMS`.

`HARDLINE_NO_UPDATE=1` turns the in-app checker off.
