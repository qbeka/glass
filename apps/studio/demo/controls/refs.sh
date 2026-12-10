#!/bin/sh
# Crops the reference frames used by /demo/controls/ into public/ref/ (gitignored, never shipped).
# Usage: sh apps/studio/demo/controls/refs.sh <folder with ref-1.png ... ref-13.png>
set -e
SRC="$1"
OUT="$(dirname "$0")/../../public/ref"
mkdir -p "$OUT"
ffmpeg -v error -y -i "$SRC/ref-11.png" -vf "crop=858:400:536:342" "$OUT/toggle.png"
ffmpeg -v error -y -i "$SRC/ref-13.png" -vf "crop=1720:300:100:400" "$OUT/slider.png"
ffmpeg -v error -y -i "$SRC/ref-7.png" -vf "crop=1920:1000:0:0" "$OUT/media.png"
ffmpeg -v error -y -i "$SRC/ref-1.png" -vf "crop=1120:920:380:80" "$OUT/clock.png"
echo "wrote $OUT"
