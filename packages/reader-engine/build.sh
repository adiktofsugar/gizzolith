#!/bin/sh
# Builds the reflow and book modules into dist/. Needs the Emscripten SDK: https://emscripten.org/docs/getting_started
set -eu

emsdk="${EMSDK:-$HOME/emsdk}"
toolchain="$emsdk/upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake"

cmake -S . -B build -DCMAKE_TOOLCHAIN_FILE="$toolchain"
cmake --build build --target reflow book --parallel 16
