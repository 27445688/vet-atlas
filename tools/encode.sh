#!/bin/sh
# Turn the recorder's output into web-ready H.264 MP4 + poster JPG under public/video/.
# Input is either media-raw/<name>/NNNN.jpg frame sequences (preferred) or media-raw/<name>.webm recordings.
set -e
cd "$(dirname "$0")/.."
mkdir -p public/video
enc() { # $1 = name, rest = ffmpeg input args
  n=$1; shift
  crf=24; [ "$n" = "hero" ] && crf=25
  ffmpeg -hide_banner -loglevel error -y "$@" -an -c:v libx264 -profile:v high -pix_fmt yuv420p -crf "$crf" -preset slow -r 30 -movflags +faststart "public/video/$n.mp4"
  ffmpeg -hide_banner -loglevel error -y -ss 0.6 -i "public/video/$n.mp4" -frames:v 1 -q:v 3 "public/video/$n.jpg"
  echo "$n: $(du -h "public/video/$n.mp4" | cut -f1)"
}
for d in media-raw/*/; do
  [ -d "$d" ] || continue
  enc "$(basename "$d")" -framerate 30 -i "$d%04d.jpg"
done
for f in media-raw/*.webm; do
  [ -f "$f" ] || continue
  n=$(basename "$f" .webm)
  [ -d "media-raw/$n" ] && continue # a frame sequence supersedes the realtime recording
  enc "$n" -i "$f"
done
