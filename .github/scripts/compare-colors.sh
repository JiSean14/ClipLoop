#!/usr/bin/env bash
# After use-full-app.py: compares the colors and data of the recorded clips with those of the reel saved to the Gallery.
set -uo pipefail
app=com.clipterval.preview
command -v ffmpeg >/dev/null || sudo apt-get install -y -q ffmpeg >/dev/null
adb root >/dev/null && sleep 2 && adb wait-for-device
adb pull "/data/data/$app/files/clips" pulled >/dev/null
for reel in $(adb shell "find /sdcard/DCIM /sdcard/Movies /sdcard/Pictures -name '*.mp4' | tr ' ' '?'" | tr -d '\r'); do
  adb pull "$(adb shell "ls $reel" | tr -d '\r')" "pulled/reel-$RANDOM.mp4" >/dev/null
done
for file in pulled/*.mp4; do
  echo "== $file"
  ffprobe -v error -show_entries stream=codec_name,profile,width,height,bit_rate,color_range,color_space,color_transfer,color_primaries,nb_frames:stream_tags=rotate:stream_side_data=rotation -of compact "$file"
  # Average color of a patch of the green house, of the brown roof and of the white sky, at 1 second and at 20.
  for at in 1 20; do
    ffmpeg -v error -ss $at -i "$file" -frames:v 1 -vf scale=36:-2 -f rawvideo -pix_fmt rgb24 - |
      python3 -c "
import sys, collections
d = sys.stdin.buffer.read()
c = collections.Counter(tuple(v // 6 * 6 for v in d[i:i + 3]) for i in range(0, len(d) - 2, 3))
print('  at $at s:', ' '.join('%d,%d,%d(%d)' % (*k, n) for k, n in c.most_common(7)))"
  done
done
