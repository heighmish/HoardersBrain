# TOKENS.md — HoardersBrain design guide

Every screen draws from one visual source of truth: the theme tokens exposed by
`useTheme()`. Read this before building a new screen. The brand is "a brain in a
treasure chest" — a mind hoarding loot, purple-forward. Beyond the
tokens, this guide carries the design rules: copy, footguns, layout regression
checks, and verification.

## North star

Design north star: **Instagram** — interaction and structure follow its
patterns: pushed pages over stacked sheets, icon + label + chevron list rows,
checkmarks for selection, hairline separators, content-forward surfaces with
minimal borders. The palette stays HoardersBrain's own; the north star governs
structure and interaction, not color.

## Copy

You do not write product voice. Functional labels ("Create", "Add Container",
"No items") are fine; taglines, flavor, and empty-state prose are not — the
owner writes or approves every user-visible sentence. If a screen needs words
you are unsure about, put neutral placeholder text and flag it in your report.
Never invent subtitles or "on-brand" quips.

## The one hook

```tsx
import { useTheme } from "@/stores/ThemeContext";

const theme = useTheme();

theme.colors       // semantic colors (below)
theme.type         // type scale (TextStyle objects, colors + lineHeight baked in)
theme.spacing      // { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 }
theme.radius       // { sm: 8, md: 12, lg: 16, full: 9999 }
theme.shadows      // { card: "0 1px 2px rgba(0,0,0,0.05)", raised: "0 4px 12px rgba(0,0,0,0.10)" } — floating chrome only
theme.motion       // { fast: 150, base: 250, slow: 400 } — feedback, elements, surfaces
theme.layout       // { touchMin: 44, rowMin: 48, controlSm: 36, controlMd: 50, hairline: 1, rarityBar: 3, gutter, icon }
theme.opacity      // { pressed: 0.7, disabled: 0.4 }
theme.mode         // "system" | "light" | "dark"  — the user's preference
theme.resolvedMode // "light" | "dark" — what is actually rendered
theme.presetId     // "amethyst" | "tokyo-night" | "catppuccin" | "nord" | "gruvbox" | "custom:<id>"
theme.presetName   // display name of the active preset
theme.customPalettes
theme.selectPreset(presetId)
theme.setMode(mode)
theme.upsertCustomPalette(palette)
```

`ThemeProvider` lives at the root (`src/app/_layout.tsx`); every screen can call
`useTheme()`. Settings persist app-level via `expo-sqlite/kv-store`.

## Semantic colors

```ts
theme.colors.background       // screen canvas
theme.colors.surface          // cards, sheets, tab bar, inputs fill
theme.colors.text             // primary label
theme.colors.textMuted        // secondary label, placeholders
theme.colors.accent           // buttons, active tab tint, links
theme.colors.accentText       // readable text on accent/feedback fills (hardcoded per preset)
theme.colors.accentSecondary  // brand pink/magenta; flavor copy only
theme.colors.border           // decorative hairlines, card dividers
theme.colors.borderControl    // interactive control outlines (≥ 3:1 contrast, hardcoded per preset)
theme.colors.success          // feedback tone (encumbrance ok, ≥ 4.5:1 on bg/surface)
theme.colors.warning          // feedback tone (≥ max encumbrance, ≥ 4.5:1 on bg/surface)
theme.colors.error            // feedback tone (≥ 1.5× max encumbrance, ≥ 4.5:1 on bg/surface)
```

Presets ship as **data** in `src/constants/themePresets.ts` (each defines `light`
and `dark` variants). Amethyst's dark variant is Dracula and its light variant
is a derived companion; the other presets draw on Tokyo Night, Catppuccin
Mocha/Latte, Nord, and Gruvbox. Custom palettes use the same semantic shape
(editor UI deferred; see `ROADMAP.md`).

## Type scale

Never write a raw `fontSize`. Screens consume the ramp through
`ThemedText`; `theme.type.*` directly is for primitives composing their own
labels (Button, NumericInput):

| Token        | Size | Line height | Weight | Color     | Use |
| ------------ | ---- | ----------- | ------ | --------- | --- |
| `largeTitle` | 34   | 41          | 700    | text      | Reserved for hero titles |
| `title`      | 22   | 28          | 600    | text      | Item names, screen headlines |
| `headline`   | 17   | 22          | 600    | text      | Headers, card titles, primary metrics |
| `body`       | 17   | 22          | 400    | text      | List rows, inputs, paragraphs |
| `subhead`    | 15   | 20          | 400    | textMuted | Dense rows (`tone="default"` for primary text) |
| `footnote`   | 13   | 18          | 400    | textMuted | Errors, row subtitles, descriptions, timestamps |
| `caption`    | 12   | 16          | 400    | textMuted | Overlines, badges, compact counters |

```tsx
import ThemedText from "@/components/Basic/ThemedText";

<ThemedText variant="title">Extra-dimensional Satchel</ThemedText>
<ThemedText variant="subhead" tone="default" emphasis="semibold">
  Breastplate
</ThemedText>
<ThemedText variant="body" tabularNums>1.5</ThemedText>
```

`variant` defaults to `body`; `tone` (`"default" | "muted" | "accent" | "accentText" | "accentSecondary" | "success" | "warning" | "error"`) and `emphasis` (`"regular" | "semibold"`) replace inline color/weight overrides; `tabularNums` enables `fontVariant: ["tabular-nums"]` for counters, weights, and currency. Never set raw `fontWeight`, `lineHeight`, or `letterSpacing` outside `src/components/Basic/` (enforced by `pnpm run lint:design`). Note: single-line `TextInput`s (`Input`, `NumericInput`) strip `lineHeight` internally to prevent vertical text shift on iOS/Android.

## Motion

`theme.motion` holds the three durations the app animates with: `fast` (150)
for state feedback like press and toggle, `base` (250) for element
transitions, `slow` (400) for large surfaces like sheets and screens. Pick by
what is moving, not by feel. Reaching for Reanimated or Animated counts as
animation work — load the `expo-animation` skill first. Any Reanimated animation
must respect Reduce Motion (`ReduceMotion.System`, Reanimated 4's default) and
guard non-Reanimated motion with `useReducedMotion()` /
`AccessibilityInfo.isReduceMotionEnabled()`.

## Styling architecture

Put static layout rules and mode-independent tokens (`spacing`, `radius`,
`layout`, `shadows` imported from `@/constants/theme`) in module-level
`StyleSheet.create(...)` for shared `Basic/` primitives and dense, repeated list
rows, keeping inline objects to dynamic `theme.colors.*` and transient state
(e.g. `pressed` opacity). Small one-off wrappers on screens (1–2 rules like
`{ flex: 1 }` or `{ gap: spacing.sm }`) can stay inline instead of adding
boilerplate. Do not introduce a custom `useThemedStyles` wrapper: React Compiler
+ Fabric handle tiny dynamic color objects without extra hook indirection.

## Recipes

Screen root — the Stack already paints `contentStyle` with
`theme.colors.background`. Pushed pages use `Page` + `PageScroll`
(`src/components/Basic/Page.tsx`) for the `AppHeader`, keyboard-aware scrolling,
and optional sticky `FormFooter`:

```tsx
import { Page, PageScroll } from "@/components/Basic/Page";

<Page title="Settings">
  <PageScroll gap="lg">…</PageScroll>
</Page>
```

Card — unified hairline surface (`surface` fill + 1px `border` + `radius.lg` continuous). Reserve `theme.shadows.*` strictly for floating chrome (`FloatingSearchDock`, floating filter chips) so cards read crisply in both Dark and Light mode:

```tsx
<View
  style={{
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: layout.hairline,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    padding: spacing.md,
  }}
>
```

Input — use the primitive, never hand-roll a TextInput:

```tsx
import Input from "@/components/Basic/Input";

<Input
  value={name}
  onChangeText={setName}
  placeholder="Name"
  testID="thing-name-input"
/>
```

Themed defaults are built in: surface fill, `borderControl` outline,
`minHeight: layout.touchMin`, `theme.type.body` typography, muted placeholder
color, and fallback `accessibilityLabel={accessibilityLabel ?? placeholder}`.
Use `variant="inset"` for fields placed on `surface`-colored sheets/cards and
`variant="bare"` for borderless inputs inside custom shells (hero title, search
pill, coin boxes). All other `TextInputProps` pass through, and `style` merges
last for layout tweaks.

Buttons — use the primitive, never hand-roll a Pressable:

```tsx
import Button from "@/components/Basic/Button";

<Button title="Create" onPress={submit} testID="create-thing-button" />
<Button title="Cancel" variant="secondary" size="sm" onPress={cancel} />
<Button title="Delete" variant="destructive" onPress={confirmDelete} />
<Button title="Delete item" variant="destructiveOutline" onPress={openDelete} />
```

Variants: `primary` (accent fill) / `secondary` (surface + `borderControl`) /
`destructive` (error fill + `accentText`) / `destructiveOutline`
(surface + error border and label).
Sizes: `md` (50) / `sm` (36 with `hitSlop={6}`, clearing 48dp touch height).
Press and disabled states are built in, and `loading` keeps the label laid out
(invisible) under a centered spinner so non-fullWidth buttons hold width while
the accessibility label stays readable (`accessibilityState.busy`). Use
`fullWidth` for full-width buttons; `style` merges last for layout tweaks
(`minHeight` — never fixed `height` or `alignSelf: "stretch"`).

Badges & chips — use `ChipRadioGroup` for single-select choices (it sets
`accessibilityRole="radiogroup"` / `"radio"` automatically), and `BadgeChip` /
`ChipGroup` / `Chip` for multi-select, toggle, or quick-action chips:

```tsx
import { BadgeChip, ChipGroup, ChipRadioGroup } from "@/components/Basic/Badge";
import { getRarityToken } from "@/constants/rarity";

const rarityToken = getRarityToken(rarity, theme.resolvedMode);

<ChipRadioGroup
  options={options}
  value={selected}
  onChange={setSelected}
  accessibilityLabel="Mode"
  testIdPrefix="mode"
/>

<ChipGroup>
  <BadgeChip
    label={rarity}
    selected
    color={rarityToken.color}
    textColor={rarityToken.textColor}
    onPress={openRarity}
  />
</ChipGroup>
```

Rarity colors live in `src/constants/rarity.ts` as a separate, mode-aware
palette of static `{ color, textColor }` pairs (`getRarityToken(rarity, theme.resolvedMode)`)
so dark-mode 3px indicators and outline chips clear WCAG 3:1 while filled badges
clear 4.5:1. Phase 7 will data-drive rarities; keep the split.

Rows, disclosures, icon buttons, errors & sheets — prefer the shared primitives
over hand-rolling:

- `Page` / `PageScroll` (`src/components/Basic/Page.tsx`): pushed-page shell
  (`AppHeader` + `KeyboardAwareScrollView` with automatic Android bottom
  safe-area padding when no sticky `FormFooter` is present).
- `Field` (`src/components/Basic/Field.tsx`): persistent visible `OverlineLabel`
  + control + optional `InlineError` so field meaning stays visible once filled.
- `SegmentedControl` (`src/components/Basic/SegmentedControl.tsx`): accessible
  `radiogroup`/`radio` control for 2–6 mutually exclusive modes or units (use
  `variant="inset"` on `surface`-colored sheets/cards).
- `SearchField` (`src/components/Basic/SearchField.tsx`): inline pill search
  bar with search icon and clear button for pushed list screens.
- `StaticBadge` (`src/components/Basic/Badge.tsx`): non-interactive status or
  row-tag badge pill (`accent` or `subtle`).
- `IconButton` (`src/components/Basic/IconButton.tsx`): 44×44 accessible
  icon-only button with standard pressed/disabled opacity.
- `ListRow` (`src/components/Basic/ListRow.tsx`): 48dp-minimum (`layout.rowMin`)
  navigation/selection rows with optional `leading`, `subtitle`, `trailing`,
  `selected` (renders a trailing checkmark automatically), `destructive`, and
  `showChevron`. Inside a `SheetContainer`, wrap rows in
  `DisclosureCard background="background" divided` so rows never double-inset.
- `Section`, `DisclosureCard`, `Disclosure`, `SwitchRow`
  (`src/components/Basic/DisclosureSection.tsx`): labeled section groups
  (`label` required, uniform `spacing.sm` gap), unified hairline `radius.lg`
  surface cards (`background="background"` when placed inside a `surface`
  sheet; `divided` inserts hairline dividers between unconditional children),
  collapsible disclosure rows (`minHeight: layout.rowMin`, centered), and
  accessible switch rows (`flush` when nested inside a `Disclosure`).
- `NumericInput` / `BoundedIntStepper` (`src/components/Basic/NumericInput.tsx`):
  accessible `−` / input / `+` stepper controls (pass `variant="inset"` when
  placed inside a card or sheet, and `decrementDisabled` at the field's min).
- `EmptyState` (`src/components/Basic/EmptyState.tsx`): centered empty-list or
  no-search-results state (`message` required).
- `InlineError` (`src/components/Basic/ThemedText.tsx`): `footnote` error text
  with `accessibilityRole="alert"` and `accessibilityLiveRegion="polite"`.
- `SheetContainer` (`src/components/Basic/SheetContainer.tsx`): `formSheet`
  scroll root with `surface` fill, safe-area inset padding, vertically centered
  accessible `header` + 44×44 `Close` button, and automatic Android
  `KeyboardAvoidingView`.
- `ContainerPicker` (`src/components/ContainerPicker.tsx`): shared container
  chip selector.

Toggles — always use `SwitchRow` (enforced via `no-restricted-imports` in
`.oxlintrc.json` / `pnpm run lint`). `SwitchRow` sets `trackColor`,
`ios_backgroundColor={theme.colors.borderControl}`, and an explicit Android
`thumbColor` so neither platform leaks default grey/teal chrome.

Chevrons — keep direction semantics consistent across the app: `right` (`>`)
navigates or opens a sheet, `down` (`v`) means collapsed/closed, and `up` (`^`)
means expanded/open.

Icons — custom tabletop iconography is planned for a dedicated asset pass
(`ROADMAP.md`), so keep existing icon imports minimal and avoid introducing
new icon packs until that pass lands.

## Rules

1. **No color literals in `src/app/` or `src/components/`** — hex and `rgb()`/`rgba()`
   values live only in `src/constants/theme.ts`, `src/constants/themePresets.ts`,
   and `src/constants/rarity.ts`. New preset values must come from published open
   palette sources, verified for WCAG AA contrast (≥ 4.5:1 text on both
   `background` and `surface`), not invented. Enforced by `pnpm run lint:design`.
2. **No raw `fontSize` or inline typography overrides** — the type ramp and
   `ThemedText` (`variant`, `tone`, `emphasis`) / `OverlineLabel` own
   typography. Enforced by `pnpm run lint:design`.
3. **Spacing and border widths are tokens; pair rounded corners with `borderCurve: "continuous"`** — a padding, margin, or gap (`gap`/`rowGap`/`columnGap`) that is already a step (4, 8, 16, 24, 32, 48) must be `spacing.*` / `theme.spacing.*`, and non-zero border widths use `layout.hairline` (enforced by `pnpm run lint:design`). Pair `radius.sm|md|lg` with `borderCurve: "continuous"`. Only genuinely off-grid values may stay inline, with a comment.
4. **Every `Pressable` uses `onPress` and `theme.opacity.pressed`** (or uses
   `Button` / `ListRow`). Never bind actions to `onPressIn` — VoiceOver and
   TalkBack double-tap activation dispatches `onPress` (skipping `onPressIn`),
   and `onPressIn` misfires during scroll initiation. Never hardcode pressed
   opacity literals (`0.6`). Enforced by `pnpm run lint:design`.
5. **Readability on fills comes from static tokens** — use
   `theme.colors.accentText` on accent/feedback fills and
   `getRarityToken(rarity, theme.resolvedMode).textColor` on rarity fills
   (hardcoded per preset/mode in `themePresets.ts` and `rarity.ts`, verified
   for WCAG AA contrast).
6. **Sheets use `SheetContainer`** (`ChangeCharacterSheet`,
   `ContainerMenuSheet`, `InventoryDisplaySheet`, `UpdateCurrencySheet`) so
   root `surface` fill, safe-area padding, `fitToContents` iOS `ScrollView`
   sizing, and an accessible `Close` button stay consistent.
7. **Maestro**: visible labels and testIDs are contracts — keep them stable;
   if a change must break one, update the flow in the same commit.
8. **System chrome comes from navigator options, never from screens.** The
   root Stack's `screenOptions` sets `statusBarStyle` from `theme.resolvedMode`
   — every native screen view controller answers iOS with that style, so
   pushed forms and sheets never flash the platform default. Do not render
   `<StatusBar>` anywhere, screens or root: an imperative set on the root
   controller is ignored whenever a screen controller is topmost, which is
   exactly the black-icons-in-dark-mode bug. A new top-level navigator must
   repeat the same `statusBarStyle` and header options block (see Footguns).
9. **Verification is `pnpm run check` (including pure domain unit tests in
   `src/utils/__tests__/`) plus on-device checks** — see `AGENTS.md`. Visual
   checks and mocks default to **Dark mode first**, verifying both resolved
   modes (and Android edge-to-edge bottom insets) whenever colors or layout
   change.
10. **Sheets handle quick actions; pushed pages handle full navigation menus.**
    Settings and multi-level menus are pushed pages (never stacked sheets).
    A `formSheet` closes before pushing a single leaf form (e.g.
    `ContainerMenuSheet` → Edit container) and uses `contentStyle: { backgroundColor: theme.colors.surface }`
    so iOS never reveals a canvas strip beneath the sheet.
11. **Pushed screens render `AppHeader`, never the native header.** The root
    Stack sets `headerShown: false`. react-native-screens styles native header
    items against a navigation bar that is not yet window-attached on iOS 26
    (software-mansion/react-native-screens#4588, open at the time of writing),
    so native back buttons pop and retint during pushes. `AppHeader` is
    React-rendered, token-themed, and cannot bounce. Do not re-enable native
    headers until that fix ships in an Expo-sanctioned release.

## Dynamic Type & Accessibility

- **Font scaling:** Text scales with the user's system text-size setting
  (`allowFontScaling` stays on). Size rows and controls with padding or
  `minHeight` (never fixed `height` on text-bearing controls), and let labels
  wrap before reaching for `maxFontSizeMultiplier` on fixed-height chrome (e.g.
  `AppHeader` or native tab-bar header). Never disable scaling app-wide.
- **`useLayout` scope:** `src/hooks/useLayout.ts` (`shouldStack`) is strictly
  for structural multi-column → stacked layout switches (e.g. tabular inventory
  rows, 2-up/3-up summary cards, 2-column stepper rows). Never use `useLayout`
  for `numberOfLines` tweaks or rigid rows that Flexbox `flexWrap` + `minWidth`
  can handle.
- **Touch targets:** Every interactive control must clear at least **44×44pt**
  (iOS HIG) / **48×48dp** (Material 3) via layout size (`minHeight`/`minWidth`)
  or `hitSlop`.
- **Screen readers & grouping:** Give screen, sheet, and section headings
  `accessibilityRole="header"` (`AppHeader`, `SectionLabel`, `SheetContainer`).
  Never nest `Pressable` inside an accessible `Pressable` or disable row
  accessibility with `accessible={false}` — place trailing row actions
  (`RowActionPill`, `NumericInput`) as siblings so VoiceOver/TalkBack get clean
  separate stops. Announce inline errors via `InlineError` (`alert` / `polite`)
  and in-place mutations via `AccessibilityInfo.announceForAccessibility`.
- **Never color alone:** Rarity indicators, encumbrance states, active
  selections, and destructive actions must always pair color with text,
  `accessibilityState`, or `accessibilityValue`.

## When to extract

Promote a view into `src/components/` only when all three hold: it appears in
two or more screens, it has a nameable role ("Input", "Badge"), and its API is
smaller than its implementation. Until then it stays colocated in the screen.
Never introduce a second theme system beside `useTheme()` — extend the tokens,
presets, and primitives in their own idiom.

## Footguns

- The tab navigator header is the one native-slot header left, and it is
  React-rendered: keep its themed options in `src/app/(tabs)/_layout.tsx`.
  Pushed pages use `AppHeader` (see Rules); the root Stack's native headers
  are disabled.
- `Appearance.setColorScheme` in `src/stores/ThemeContext.tsx` is what makes
  an in-app Light/Dark override reach native chrome (headers, formSheets, tab
  bar, status-bar area). Do not remove it; "system" mode passes `"auto"`,
  the reset value.
- FormSheet content containers get an explicit themed background; the native
  sheet chrome itself follows `Appearance`.

## Layout regression checks on every re-skin

- Tap targets that were full-width stay full-width: use `Button`'s
  `fullWidth` prop, never per-call-site `alignSelf: "stretch"` patches.
- Cards sharing a row must survive their widest content (badges, tabular
  numerals, long character names). Wrap, stack, or shrink deliberately — never
  let content clip.
- Compare the new layout against the previous one for width and height
  regressions before finishing.

## Verify

Follow the AGENTS.md verification ladder: `pnpm run check` (lint, typecheck,
design-token guardrail, knip unused-code checks, and pure domain unit tests),
then on-device checks (**Dark mode first**, plus Light mode) when colors or
layout change. Check Android edge-to-edge bottom gesture-bar clearance on
scrollable screens without a footer. Never validate work-in-progress with
device flows; Maestro runs at merge gates only, against a stable Release build.
At the gate, a change a person can see gets before/after screenshots from the
platforms actually run (`.maestro/design-screens.yaml` captures Dark mode as
the primary reference set plus Light-mode checks); if nothing visible changes,
report `No UI change.`
