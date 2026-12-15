#!/usr/bin/env bash
# Builds release packages from an already packaged nsh app directory.
#
#   packaging/package.sh zip deb rpm appimage
#
# Linux formats only. The portable updater archive (Hardline-*-linux-*.tar.gz)
# is produced by `nsh package` itself; this script adds installers beside it
# (rpm/deb/AppImage self-update from those assets in-app).
#
# Environment (all optional):
#   VERSION   default: nsh.json's version
#   ARCH      x86_64 or aarch64, default: this machine's
#   APPDIR    packaged app dir, default: dist/Hardline
#   OUT       where packages go, default: dist
#   NFPM, APPIMAGETOOL  tool paths when not on PATH
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=${VERSION:-$(jq -r .version nsh.json)}
ARCH=${ARCH:-$(uname -m)}
[ "$ARCH" = arm64 ] && ARCH=aarch64
APPDIR=${APPDIR:-dist/Hardline}
OUT=${OUT:-dist}
NAME="Hardline-$VERSION-linux-$ARCH"
GOARCH=$([ "$ARCH" = aarch64 ] && echo arm64 || echo amd64)
mkdir -p "$OUT"

[ -x "$APPDIR/Hardline" ] || {
    echo "no app at $APPDIR: run \`nsh package --target linux -o dist\` first" >&2
    exit 1
}
[ -d "$APPDIR/nsh" ] || {
    echo "missing $APPDIR/nsh (nsh package layout)" >&2
    exit 1
}

metainfo() {
    local f="$OUT/com.gammagamma.hardline.metainfo.xml"
    sed -e "s/@VERSION@/$VERSION/" -e "s/@DATE@/$(date -u +%F)/" \
        packaging/linux/com.gammagamma.hardline.metainfo.xml >"$f"
    echo "$f"
}

# Portable folder: binary + nsh/ + desktop + readme
do_zip() {
    local stage="$OUT/$NAME"
    rm -rf "$stage" "$OUT/$NAME.zip"
    mkdir -p "$stage"
    install -m755 "$APPDIR/Hardline" "$stage/Hardline"
    cp -a "$APPDIR/nsh" "$stage/nsh"
    cp packaging/linux/com.gammagamma.hardline.desktop "$stage/"
    # PATH-friendly launcher name inside the zip
    ln -sf Hardline "$stage/hardline"
    [ -f README.md ] && cp README.md "$stage/"
    (cd "$OUT" && zip -qr "$NAME.zip" "$NAME")
    rm -rf "$stage"
    echo "$OUT/$NAME.zip"
}

do_nfpm() {
    local nfpm=${NFPM:-nfpm}
    command -v "$nfpm" >/dev/null || {
        echo "nfpm not found: https://nfpm.goreleaser.com/install" >&2
        exit 1
    }
    VERSION=$VERSION GOARCH=$GOARCH APPDIR=$APPDIR METAINFO=$(metainfo) \
        "$nfpm" package -f packaging/linux/nfpm.yaml -p "$1" -t "$OUT"
}

do_appimage() {
    local tool=${APPIMAGETOOL:-appimagetool}
    if ! command -v "$tool" >/dev/null; then
        tool=".cache/appimagetool-$ARCH.AppImage"
        if [ ! -x "$tool" ]; then
            mkdir -p .cache
            curl -fsSL -o "$tool" \
                "https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-$(uname -m).AppImage"
            chmod +x "$tool"
        fi
    fi
    local dir="$OUT/Hardline.AppDir"
    rm -rf "$dir"
    # Binary and nsh/ must sit next to each other (nsh resolves via current_exe).
    mkdir -p "$dir/usr/bin" "$dir/usr/share/metainfo"
    install -m755 "$APPDIR/Hardline" "$dir/usr/bin/Hardline"
    cp -a "$APPDIR/nsh" "$dir/usr/bin/nsh"
    ln -sf usr/bin/Hardline "$dir/AppRun"
    ln -sf Hardline "$dir/usr/bin/hardline"
    cp packaging/linux/com.gammagamma.hardline.desktop "$dir/"
    # AppImage desktop Exec must be the AppRun-relative binary name
    sed -i 's/^Exec=.*/Exec=Hardline/' "$dir/com.gammagamma.hardline.desktop"
    cp packaging/icon/hardline-256.png "$dir/com.gammagamma.hardline.png"
    cp packaging/icon/hardline-256.png "$dir/.DirIcon"
    cp "$(metainfo)" "$dir/usr/share/metainfo/"
    # appimagetool is Qt-based; force xcb (hosts often export QT_QPA_PLATFORM=wayland)
    env -u XDG_SESSION_TYPE QT_QPA_PLATFORM=xcb ARCH=$ARCH \
        "$tool" --appimage-extract-and-run "$dir" "$OUT/$NAME.AppImage"
    rm -rf "$dir"
    echo "$OUT/$NAME.AppImage"
}

[ $# -gt 0 ] || {
    sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
}
for fmt in "$@"; do
    case "$fmt" in
        zip) do_zip ;;
        deb | rpm) do_nfpm "$fmt" ;;
        appimage) do_appimage ;;
        *) echo "unknown format: $fmt" >&2; exit 1 ;;
    esac
done
