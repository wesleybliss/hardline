#!/usr/bin/env sh

set -eu

cd "$(dirname "$0")"

if [ -d "$HOME/.cargo/bin" ]; then
    export PATH="$HOME/.cargo/bin:$PATH"
fi

#exec nsh run "$@"

nsh package --target linux -o dist && \
    exec ./dist/Hardline/Hardline "$@"
