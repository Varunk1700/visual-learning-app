# Contact sheet of stills for checking: bash scripts/sheet.sh 1,2,3
F=$(node -p "require('ffmpeg-static')")
rm -f out/at-*.png
node scripts/render.mjs --at "$1" || exit 1
n=$(ls out/at-*.png | wc -l)
cat out/at-*.png | "$F" -y -loglevel error -f image2pipe -c:v png -i - -vf "scale=800:-1,tile=2x$(( (n + 1) / 2 ))" -frames:v 1 out/sheet.png
rm -f out/at-*.png
