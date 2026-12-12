#!/bin/bash
set -euo pipefail
case "$RUNNER_OS" in
  Windows) bin=pkg/Skyra/skyra-figure.exe ;;
  macOS) bin=build/app/skyra.app/Contents/MacOS/skyra-figure ;;
  *) bin=build/app/skyra-figure ;;
esac
echo "SKYRA_FIGURE=$PWD/$bin" >> "$GITHUB_ENV"
work=figure-check
rm -rf "$work"
mkdir -p "$work/jpg" "$work/png"
bun lab/book.ts "$work/book.pdf"
magic() { od -An -tx1 -N4 "$1" | tr -d ' \n'; }

count=$("$bin" --count "$work/book.pdf" | tr -d '\r')
[ "$count" = 2 ] || { echo "::error::skyra-figure counted '$count' pages, not 2"; exit 1; }

text=$("$bin" --text --page 1 --last 2 "$work/book.pdf")
[[ "$text" == *ONE* && "$text" == *TWO* ]] || { echo "::error::skyra-figure read no text: $text"; exit 1; }

"$bin" --pages "$work/jpg" --page 1 --last 2 --side 1100 --quality 80 "$work/book.pdf"
for page in 1 2; do
  [[ $(magic "$work/jpg/$page.jpg") == ffd8* ]] || { echo "::error::page $page is not a jpeg"; exit 1; }
done
size=$("$bin" --view "$work/grid.png" "$work/jpg/1.jpg" | tr -d '\r')
[ "$size" = "850 1100" ] || { echo "::error::page 1 is $size, not 850 1100"; exit 1; }

"$bin" --pages "$work/png" --page 2 "$work/book.pdf"
[ "$(magic "$work/png/2.png")" = 89504e47 ] || { echo "::error::page 2 is not a png"; exit 1; }

echo "- skyra-figure: 2 pages, text, jpeg $size, png" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
