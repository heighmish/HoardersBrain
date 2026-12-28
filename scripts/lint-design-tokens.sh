#!/usr/bin/env bash
set -euo pipefail

status=0

hex_violations=$(grep -rnE "#[0-9a-fA-F]{3,8}\b" src/app src/components || true)
if [ -n "$hex_violations" ]; then
  echo "Raw hex color literals in src/app or src/components:"
  echo "$hex_violations"
  echo "Hex values live only in src/constants/theme.ts, src/constants/themePresets.ts, and src/constants/rarity.ts. Use useTheme() colors. See TOKENS.md."
  status=1
fi

rgba_violations=$(grep -rnE "\brgba?\s*\(" src/app src/components || true)
if [ -n "$rgba_violations" ]; then
  echo "Raw rgb()/rgba() color literals in src/app or src/components:"
  echo "$rgba_violations"
  echo "Color values live in src/constants/theme*.ts and src/constants/rarity.ts. Use useTheme() colors or shadows. See TOKENS.md."
  status=1
fi

fontsize_violations=$(grep -rnE "fontSize: *[0-9]" src/app src/components || true)
if [ -n "$fontsize_violations" ]; then
  echo "Raw fontSize literals in src/app or src/components:"
  echo "$fontsize_violations"
  echo "Typography comes from theme.type.* via useTheme() — the type ramp owns font sizes. See TOKENS.md."
  status=1
fi

typography_override_violations=$(grep -rnE "\b(fontWeight|lineHeight|letterSpacing):" src/app src/components \
  | grep -vE '^src/components/Basic/' || true)
if [ -n "$typography_override_violations" ]; then
  echo "Raw fontWeight/lineHeight/letterSpacing outside src/components/Basic/:"
  echo "$typography_override_violations"
  echo "Use ThemedText (variant, emphasis, tone) or OverlineLabel instead of inline typography overrides. See TOKENS.md."
  status=1
fi

spacing_violations=$(grep -rnE "(padding|margin|[gG]ap)[A-Za-z]*: *-?(4|8|16|24|32|48)\b" src/app src/components || true)
if [ -n "$spacing_violations" ]; then
  echo "Spacing-scale literals in src/app or src/components:"
  echo "$spacing_violations"
  echo "A value that is already a spacing step must use theme.spacing.*; only genuinely off-grid values may stay inline, with a comment. See TOKENS.md."
  status=1
fi

borderwidth_violations=$(grep -rnE "border[A-Za-z]*Width: *([1-9][0-9]*(\.[0-9]+)?|0\.[0-9]+)\b" src/app src/components || true)
if [ -n "$borderwidth_violations" ]; then
  echo "Raw borderWidth literals in src/app or src/components:"
  echo "$borderwidth_violations"
  echo "Use layout.hairline or a semantic border token instead of raw borderWidth numbers. See TOKENS.md."
  status=1
fi

textinput_violations=$(grep -rnE "\bTextInput\b" src/app src/components \
  | grep -vE '^src/components/Basic/(Input|NumericInput)\.tsx:' || true)
if [ -n "$textinput_violations" ]; then
  echo "Raw TextInput imports or usage in src/app or src/components:"
  echo "$textinput_violations"
  echo "Use the Input or NumericInput primitive instead of hand-rolling a TextInput. See TOKENS.md."
  status=1
fi

switch_violations=$(grep -rnE "\bSwitch\b" src/app src/components \
  | grep -vE '^src/components/Basic/DisclosureSection\.tsx:' || true)
if [ -n "$switch_violations" ]; then
  echo "Raw Switch imports or usage outside SwitchRow:"
  echo "$switch_violations"
  echo "Use SwitchRow from DisclosureSection so Android thumbColor and iOS ios_backgroundColor stay themed. See TOKENS.md."
  status=1
fi

radius_violations=$(grep -rnE "border[A-Za-z]*Radius: *[1-9][0-9]*\b" src/app src/components || true)
if [ -n "$radius_violations" ]; then
  echo "Raw borderRadius literals in src/app or src/components:"
  echo "$radius_violations"
  echo "Use theme.radius.* via useTheme(). See TOKENS.md."
  status=1
fi

rounded_files=$(grep -rlE "border[A-Za-z]*Radius: *(theme\.)?radius\.(sm|md|lg)\b" src/app src/components || true)
if [ -n "$rounded_files" ]; then
  curve_violations=""
  while IFS= read -r file; do
    if ! grep -qE 'borderCurve:\s*"continuous"' "$file"; then
      curve_violations="${curve_violations}${file}"$'\n'
    fi
  done <<< "$rounded_files"
  if [ -n "$curve_violations" ]; then
    echo "Rounded surface/control files missing borderCurve: \"continuous\":"
    printf '%s' "$curve_violations"
    echo "Pair radius.sm/md/lg with borderCurve: \"continuous\". See TOKENS.md."
    status=1
  fi
fi

dimensions_violations=$(grep -rnE "\b(useWindowDimensions|Dimensions\.get|PixelRatio\.getFontScale)\b" src/app src/components || true)
if [ -n "$dimensions_violations" ]; then
  echo "Direct window dimension or fontScale reads in src/app or src/components:"
  echo "$dimensions_violations"
  echo "Use src/hooks/useLayout.ts (shouldStack) strictly for structural row-to-column switches; prefer flexbox wrapping otherwise. See TOKENS.md."
  status=1
fi

pressin_violations=$(grep -rnE "\bonPressIn=" src/app src/components || true)
if [ -n "$pressin_violations" ]; then
  echo "onPressIn handlers in src/app or src/components:"
  echo "$pressin_violations"
  echo "Use onPress instead of onPressIn so VoiceOver/TalkBack double-tap activation works reliably and ScrollViews do not misfire. See TOKENS.md."
  status=1
fi

pressed_opacity_violations=$(grep -rnE "(pressed\s*\?\s*0\.|pressed\s*&&\s*\{\s*opacity:\s*0\.)" src/app src/components || true)
if [ -n "$pressed_opacity_violations" ]; then
  echo "Hardcoded pressed opacity literals in src/app or src/components:"
  echo "$pressed_opacity_violations"
  echo "Use theme.opacity.pressed instead of hardcoded pressed opacity values. See TOKENS.md."
  status=1
fi

exit $status
