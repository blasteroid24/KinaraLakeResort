#!/bin/sh
# Rebuilds the lightweight asset variants served to phones and low-tier devices.
#   public/textures/**   (768 px, desktop)  ->  public/textures-sm/**  (512 px colour/normal, 256 px roughness)
#   public/images/**/*.jpg                  ->  *.webp
# Needs `cwebp` (brew install webp). Run after changing any source texture or photo.
set -e
cd "$(dirname "$0")/../public"

find textures -name '*.webp' | while read -r f; do
  out="textures-sm/${f#textures/}"
  mkdir -p "$(dirname "$out")"
  case "$f" in
    */rough.webp) size=256; q=70 ;;
    *foliage/*)   size=512; q=80 ;;
    *_ao.webp)    size=256; q=75 ;;
    *water/*)     size=256; q=85 ;;
    *)            size=512; q=70 ;;
  esac
  cwebp -quiet -m 6 -q $q -alpha_q 85 -resize $size $size "$f" -o "$out"
  # Never ship a "small" file that is larger than its source.
  if [ "$(wc -c <"$out")" -gt "$(wc -c <"$f")" ]; then cp "$f" "$out"; fi
done

find images -name '*.jpg' | while read -r f; do
  cwebp -quiet -m 6 -q 76 "$f" -o "${f%.jpg}.webp"
done
du -sh textures textures-sm images
