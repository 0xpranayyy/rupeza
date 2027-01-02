#!/bin/sh
# Cuts the site's fonts to what its pages use. Needs fonttools and brotli. Run from the repository root.
set -e
from=brand/fonts
to=apps/website/fonts
pages="apps/website/index.html apps/website/play.js"
letters=$(cat $pages | grep -oP '[\x{0900}-\x{097F}\x{200C}\x{200D}]' | sort -u | tr -d '\n')
cp $from/host-grotesk-latin-wght-normal.woff2 $to/host-grotesk.woff2
pyftsubset $from/host-grotesk-latin-ext-wght-normal.woff2 --text="₹" --flavor=woff2 --output-file=$to/rupee.woff2
pyftsubset $from/anek-devanagari-devanagari-wght-normal.woff2 --text="$letters" --flavor=woff2 --output-file=$to/anek-devanagari.woff2
fonttools varLib.instancer $to/anek-devanagari.woff2 wght=400 -o $to/anek-devanagari.woff2
