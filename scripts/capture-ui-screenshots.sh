#!/usr/bin/env bash
# Captures the .maestro/design-screens.yaml flow and compresses each PNG into a
# small WebP snapshot under docs/ui-reference/ for merge evidence.
#
# Usage: scripts/capture-ui-screenshots.sh [--platform ios|android] [--width 390] [--quality 80]
set -euo pipefail

PLATFORM="ios"
WIDTH="390"
QUALITY="80"

usage() {
  cat <<'EOF'
Capture the design-screens Maestro flow into docs/ui-reference/*.webp.

Options:
  --platform ios|android   Device platform to drive (default: ios)
  --width <px>             Output width in pixels, aspect ratio preserved (default: 390)
  --quality <0-100>        WebP encoder quality (default: 80)
  -h, --help               Show this help

Requires: maestro (or MAESTRO_BIN), and either cwebp (with optional sips on
macOS or magick for resizing; cwebp resizes itself when neither is installed)
or ffmpeg with libwebp support as a fallback.
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --platform)
      [ "$#" -ge 2 ] || { echo "--platform needs a value" >&2; exit 1; }
      PLATFORM="$2"
      shift 2
      ;;
    --width)
      [ "$#" -ge 2 ] || { echo "--width needs a value" >&2; exit 1; }
      WIDTH="$2"
      shift 2
      ;;
    --quality)
      [ "$#" -ge 2 ] || { echo "--quality needs a value" >&2; exit 1; }
      QUALITY="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

case "$PLATFORM" in
  ios|android) ;;
  *)
    echo "--platform must be 'ios' or 'android' (got '$PLATFORM')." >&2
    exit 1
    ;;
esac

case "$WIDTH" in
  ''|*[!0-9]*)
    echo "--width must be a positive integer (got '$WIDTH')." >&2
    exit 1
    ;;
esac
[ "$WIDTH" -gt 0 ] || { echo "--width must be greater than 0." >&2; exit 1; }

case "$QUALITY" in
  ''|*[!0-9]*)
    echo "--quality must be an integer between 0 and 100 (got '$QUALITY')." >&2
    exit 1
    ;;
esac
[ "$QUALITY" -le 100 ] || { echo "--quality must be between 0 and 100." >&2; exit 1; }

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FLOW="${REPO_ROOT}/.maestro/design-screens.yaml"
OUT_DIR="${REPO_ROOT}/docs/ui-reference"

[ -f "$FLOW" ] || { echo "Maestro flow not found: $FLOW" >&2; exit 1; }

MAESTRO="${MAESTRO_BIN:-}"
if [ -n "$MAESTRO" ]; then
  if [ ! -x "$MAESTRO" ]; then
    echo "MAESTRO_BIN is set to '$MAESTRO' but it is not an executable file." >&2
    exit 1
  fi
elif command -v maestro >/dev/null 2>&1; then
  MAESTRO="$(command -v maestro)"
elif [ -x "${HOME:-}/.maestro/bin/maestro" ]; then
  MAESTRO="${HOME:-}/.maestro/bin/maestro"
else
  echo "Maestro not found. Install it from https://docs.maestro.dev or set MAESTRO_BIN to the binary path." >&2
  exit 1
fi

OS_NAME="$(uname -s)"
ENCODER=""
RESIZER=""
if command -v cwebp >/dev/null 2>&1; then
  ENCODER="cwebp"
  if [ "$OS_NAME" = "Darwin" ] && command -v sips >/dev/null 2>&1; then
    RESIZER="sips"
  elif command -v magick >/dev/null 2>&1; then
    RESIZER="magick"
  else
    RESIZER="cwebp"
    echo "No sips or magick found; cwebp will resize while encoding." >&2
  fi
elif command -v ffmpeg >/dev/null 2>&1; then
  ENCODER="ffmpeg"
  echo "cwebp not found; using ffmpeg (libwebp) to resize and encode." >&2
else
  echo "Neither cwebp nor ffmpeg found. Install libwebp (for example: brew install webp) or ffmpeg." >&2
  exit 1
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/hoardersbrain-ui-screens.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

mkdir -p "$OUT_DIR" "$TMP_DIR/debug"

echo "Capturing ${PLATFORM} screenshots with Maestro..."
if ! (
  cd "$TMP_DIR" &&
    "$MAESTRO" test "$FLOW" \
      --platform "$PLATFORM" \
      --test-output-dir "$TMP_DIR" \
      --debug-output "$TMP_DIR/debug"
); then
  echo "Maestro run failed; docs/ui-reference was left untouched." >&2
  exit 1
fi

SCREENSHOTS=()
while IFS= read -r shot; do
  SCREENSHOTS+=("$shot")
done < <(find "$TMP_DIR" -not -path "$TMP_DIR/debug/*" -type f -name '[0-9][0-9]-*.png' | LC_ALL=C sort)

if [ "${#SCREENSHOTS[@]}" -eq 0 ]; then
  echo "No screenshots matching [0-9][0-9]-*.png were produced under $TMP_DIR." >&2
  exit 1
fi

GENERATED_LIST="$TMP_DIR/generated.txt"
RESIZED_DIR="$TMP_DIR/resized"
: > "$GENERATED_LIST"
mkdir -p "$RESIZED_DIR"

for shot in "${SCREENSHOTS[@]}"; do
  base="$(basename "$shot" .png)"
  base="${base%.png}"
  target="$OUT_DIR/$base.webp"
  resized="$RESIZED_DIR/$base.png"

  if [ "$ENCODER" = "ffmpeg" ]; then
    ffmpeg -nostdin -y -v error -i "$shot" -frames:v 1 -c:v libwebp -vf "scale=${WIDTH}:-1" -quality "$QUALITY" "$target"
  else
    case "$RESIZER" in
      sips)
        sips --resampleWidth "$WIDTH" "$shot" --out "$resized" >/dev/null
        cwebp -quiet -q "$QUALITY" "$resized" -o "$target"
        ;;
      magick)
        magick "$shot" -resize "${WIDTH}x" "$resized"
        cwebp -quiet -q "$QUALITY" "$resized" -o "$target"
        ;;
      *)
        cwebp -quiet -q "$QUALITY" -resize "$WIDTH" 0 "$shot" -o "$target"
        ;;
    esac
  fi

  printf '%s\n' "$base.webp" >> "$GENERATED_LIST"
done

for stale in "$OUT_DIR"/*.webp; do
  [ -e "$stale" ] || continue
  stale_name="$(basename "$stale")"
  if ! grep -qxF "$stale_name" "$GENERATED_LIST"; then
    rm -f "$stale"
    echo "Removed stale ${stale_name}"
  fi
done

file_size() {
  if [ "$OS_NAME" = "Darwin" ]; then
    stat -f%z "$1"
  else
    stat -c%s "$1"
  fi
}

to_kb() {
  awk -v bytes="$1" 'BEGIN { printf "%.1f", bytes / 1024 }'
}

echo
printf '%-34s %9s\n' "SNAPSHOT" "SIZE"
total_bytes=0
while IFS= read -r name; do
  bytes="$(file_size "$OUT_DIR/$name")"
  total_bytes=$((total_bytes + bytes))
  printf '%-34s %6s KB\n' "$name" "$(to_kb "$bytes")"
done < "$GENERATED_LIST"

printf '%-34s %6s KB\n' "total (${#SCREENSHOTS[@]} files)" "$(to_kb "$total_bytes")"
echo
echo "Wrote ${#SCREENSHOTS[@]} WebP snapshots to ${OUT_DIR#"$REPO_ROOT"/}/"
