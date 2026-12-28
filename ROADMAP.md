# HoardersBrain — Product Roadmap

Inventory & encumbrance tracker for tabletop RPGs (d20 fantasy systems and friends).

**North star:** sensible defaults out of the box, deep customization underneath. A player creates a character and gets a working d20-style inventory with no setup. We build and polish the core tabletop loop first (inventory, currency & services, ledger, sorting, templates), then layer deep homebrew customization (custom currencies, rarities, attributes, encumbrance bands, campaigns) underneath once the core experience is rock-solid.

## Current state (Dec 2026)

**Working end-to-end:**
- Character create, switch, remember, rename, and soft-delete; auto-created "On Person" carrying container.
- Containers: create, edit, soft-delete (with type-name confirmation), weight, rarity, carrying & fixed-weight flags, inline collapsible cards, and `ContainerMenuSheet`.
- Items: create (with Looted / Found / Bought acquisition + purse deduction), unified `ItemDetail` inline editing, move/split stacks, transfer between characters, quick use (`-1` on rows, `Use 1` in detail), item value, Sell (50%/100% quick picks + purse credit), Drop, and instant soft-delete.
- Hierarchical tags (global or character-scoped, one-level nesting, `is_usable` flag) managed in Settings → Tags.
- Virtualized inventory list with tappable column sorting (`Name`, `Qty`, `Weight`, `Value`), `Flat list` toggle, floating search pill + multi-select `Usable`/tag filter chips, display column/row toggles (`InventoryDisplaySheet`), container value totals, inline empty-state actions, and side-by-side Currency & Encumbrance summary tiles.
- Item library: app-global reusable item templates (`item_templates`), library-first multi-add flow (`AddFromLibrary`), save-to-library from item form and `ItemDetail`, and template management in Settings → Item Library.
- Data-driven currencies: 1–6 custom coin definitions per character (`currency_definitions` + `currency_balances`), automatic rescaling, Settings → Currencies management (`CurrencySettings`, `CurrencyForm`, `PrimaryCurrency`), Spend / Receive / Edit in `UpdateCurrencySheet` with Purse / Gear / Net worth summary, shared `CoinInput` / `PursePreview` primitives, and ledger logging.
- Ledger tab (second tab): day-grouped activity history with keyset cursor pagination, floating bottom search bar, newest/oldest time sort, signed coin deltas, coalesced consecutive quick-use entries, and one-tap Restore for soft-deleted items and containers.
- Theme presets + System/Light/Dark mode, sample data fixture, SQLite migrations, `expo-sqlite/kv-store` preferences, Maestro E2E coverage, and committed WebP UI reference snapshots (`docs/ui-reference/` via `pnpm run screenshots`).

**Next up / missing:**
- Phase 6 polish: currency icons.
- Deep homebrew customization: data-driven rarities (Phase 7), custom attributes (Phase 8), configurable encumbrance (Phase 9), and campaigns & creation presets (Phase 10).

---

## Phase 0 — Foundations *(S)* — Done

- [x] Fix column naming: `items.container_id` → `items.storage_location_id` (done in the squashed baseline migration)
- [x] Include `ledger` in the exported schema object so migrations can manage it
- [x] Rewrite README: what the app is, how to run, how migrations work

## Phase 0.5 — Design foundation & theming *(L)* — Done

Pulled forward so every screen builds on real tokens instead of the Expo starter palette. Themes are data, with curated presets plus a persisted System/Light/Dark override.

- [x] Semantic token layer (background, surface, text, accent, feedback, border) + ThemeProvider honoring `userInterfaceStyle: "automatic"`, with a persisted System/Light/Dark override
- [x] Presets as data: Amethyst (purple) default plus well-known palettes (Tokyo Night, Catppuccin Mocha/Latte, Nord, Gruvbox), light and dark variants
- [ ] Custom palettes: deferred (Nov 2026) — data layer and ThemeContext API stay in as the baseline; editor UI dropped until presets and dark mode mature
- [x] Theme settings screen: mode switch, preset picker
- [x] Visual pass over all existing screens (type scale, cards, buttons + press states, inputs, badges, Dynamic Type, WCAG AA contrast)
- [x] Migrate every screen and component off raw `Colours` literals; rarity colors split out of the theme
- [x] Brand concept woven through the visual identity: "a brain in a treasure chest" — a mind hoarding loot; purple-forward accent mood
- [x] `TOKENS.md` theming guide

## Phase 1 — CRUD completeness *(M)* — Done

- [x] Edit + soft-delete items
- [x] Edit + soft-delete containers
- [x] Rename character; soft-delete character
- [x] Item detail screen: full description, stats, edit/delete entry points
- [x] Expandable container item lists (no hard 5-item cap)
- [x] Move items between containers; split stacks
- [x] Transfer items between characters (both sides get ledger entries)
- [x] Auto-create an "On Person" container with each character (`carrying = true`, weight 0)
- [x] Editable `max_encumbrance` in character settings
- [x] Weight tracking toggle per character (`weight_tracking` boolean column, default on)

## Phase 1.5 — Core UX, Tags, Pricing & Buy/Sell *(L)* — Done

Core tabletop inventory ergonomics, hierarchical tags replacing `item_type`, item pricing with Buy/Sell flows, and search/display options.

- [x] Inline collapsible container cards with `ContainerMenuSheet` (`...`) for Edit and Delete (with type-name confirmation)
- [x] Unified `ItemDetail` with inline editing, move/split stack, quick use (`Use 1`), and collapsible Remove section (Sell / Drop / Transfer / instant Delete)
- [x] Redesigned item and storage creation forms with disclosure sections and sensible defaults
- [x] Hierarchical tags (`tags` + `item_tags`: character or global scope, one-level nesting, `is_usable` flag), seeded with fantasy-flavored defaults (`Consumable → Potion/Scroll/Ammunition/Food & Drink`, `Weapon`, `Armor`, `Magic`, `Tool`, `Treasure`, `Misc`) and managed in Settings → Tags
- [x] Quick use (`-1` button on inventory rows + `Use 1` in `ItemDetail`) decrementing quantity and writing ledger entries
- [x] Item `value` + `value_currency`, Buy flow in `CreateItemForm` (with purse deduction & change preview), Sell flow in `ItemDetail` (50%/100% quick picks + purse credit), plus Looted / Found / Drop notes
- [x] Virtualized inventory list, floating search pill (searches name, description, rarity, and parent/child tags), `Usable` & tag filter chips, display column/row toggles (`InventoryDisplaySheet`), and side-by-side Currency & Encumbrance summary tiles
- [x] Drop legacy `item_type` column from `items` (YAGNI — tags replace item types)
- [x] Require typing the character name to delete a character in `ManageCharacters` (matching container delete friction)

---

## Phase 2 — Currency Transactions & Services *(M)* — Done

Make spending and receiving coins at the table fast, especially for things that resolve immediately in play without creating an inventory item (inn rooms, tavern rounds, bribes, spellcasting services, quest rewards, looted coin piles).

- [x] Re-use the Buy/Sell purse-preview pattern (`CoinInput` / `PursePreview`) inside `UpdateCurrencySheet` for **Spend** (services/expenses) and **Receive** (loot/rewards) with optional reason/source notes
- [x] Keep direct exact-balance editing available alongside quick Spend / Receive
- [x] Write ledger entries for all currency transactions and balance edits

## Phase 3 — Ledger *(M)* — Done

Surface the character's activity history with structured deltas and soft-delete recovery.

- [x] Finalize ledger schema: message, character, timestamp + structured deltas (`kind`, `event_type`, `item_id`, `storage_location_id`, `quantity_delta`, `value_delta` [column `copper_delta`], `note`)
- [x] Ensure all key mutations write entries: item added/bought/looted/found/adjusted/used/sold/dropped/deleted/restored/transferred, services & currency changes, container created/deleted/restored
- [x] Ledger screen (second tab): grouped by day, human-readable messages, keyset cursor pagination, floating bottom search bar, and newest/oldest time sort
- [x] Soft-delete restore / undo flow (one-tap Restore in Ledger for deleted items and containers)
- [ ] Group-by-session as a follow-up (day grouping shipped first)

## Phase 4 — Sorting & Inventory Polish *(S–M)* — Done

- [x] Sorting on the inventory list via tappable column headers (`Name`, `Qty`, `Weight`, `Value`, extensible to future columns; rarity sort skipped)
- [x] Flat all-items view toggle (header button + `InventoryDisplaySheet` switch, showing container names inline)
- [x] Unified Search Dock refinements: multi-tag filtering (AND semantics) and zero-match `Clear filters` / `Clear search` buttons (rarity chips skipped)
- [x] Total inventory value: container value metadata (when `Value` column is on) + Purse / Gear / Net worth summary card in `UpdateCurrencySheet`
- [x] Empty-state actions (inline `+ Add item` in empty containers & flat list; zero-match reset)
- [ ] Fantasy/tabletop icon redesign — deferred to a dedicated visual asset pass (custom domain icons for tabs, bags, ledger, currency)

## Phase 5 — Item Library *(M)* — Done

Items a user creates can become reusable templates; adding a second Health Potion is one tap.

- [x] Schema: `item_templates` app-global (name, description, weight, rarity, value, default tags)
- [x] Library-first "Add from library" flow (`AddFromLibrary`) + template seeding in `CreateItemForm`
- [x] Explicit "Save to library" from item form and `ItemDetail` header with case-insensitive name dedupe
- [x] Template management (`ItemLibrary`): create, edit, delete

---

## Later — Deep Customization & Homebrew Layer

Intentionally sequenced after the core tabletop loop is proven and polished. Customizable definitions follow the character/global scoping pattern until Campaigns arrive.

### Phase 6 — Data-driven currencies *(L)*

Currencies become data instead of hardcoded columns (`pp/gp/sp/cp`).

- [x] Schema: currency **definitions** (name, abbreviation, integer unit value, primary flag) and **balances**
- [x] Migration: seed each existing character with the default set (pp/gp/sp/cp, base-10 chain), carry over balances from the old columns, drop the old columns
- [x] New characters get the default set seeded
- [x] Currency management UI (Settings → Currencies): add custom (e.g. electrum at 1 ep = 5 sp), rename, revalue, remove defaults, choose the primary coin
- [x] Wire Currency tile, Spend/Receive/Edit sheet, item values, and Buy/Sell flows to N currency definitions
- [ ] Currency icons

### Phase 7 — Data-driven rarities *(M)*

- [ ] Schema: rarity definitions (name, color, sort order) seeded with default tiers (Common, Uncommon, Rare, Very Rare, Legendary)
- [ ] Drop `items_rarity_valid` / `storage_rarity_valid` CHECK constraints once rarities live in a table
- [ ] Rarity management UI: add, rename, recolor, remove, reorder
- [ ] Badges and rarity pickers read from data instead of the hardcoded `Rarity` union + `src/constants/rarity.ts`

### Phase 8 — Custom attributes *(M)*

User-defined attributes on items. Attunement is the canonical case — a fantasy-flavored boolean attribute, not a hardcoded feature.

- [ ] Schema: attribute definitions (name, value type: text / number / boolean) + values on items (`properties` JSON or join table)
- [ ] Assign and edit attributes in the item form and `ItemDetail`
- [ ] Filter by attribute ("show everything requiring attunement")
- [ ] Ship an "Attunement" boolean in the default definitions so d20 users get it for free

### Phase 9 — Configurable encumbrance *(M)*

- [ ] Bands as data: N thresholds with labels and colors (current fixed warning ≥ max, error ≥ 1.5× max becomes the default)
- [ ] Optional stat field on character (e.g. Strength) so bands can calculate from it (d20: max = STR × 15)
- [ ] Per-container capacity limits with over-limit warning (e.g. extra-dimensional satchel = 500 lb)
- [ ] Band editor UI; Carrying/Encumbrance tile renders bands from data

### Phase 10 — Campaigns & Creation Presets *(L)*

Characters either own their definitions or inherit a campaign's. Balances and inventory stay per character. No persistent game-system entity — presets only seed editable data.

- [ ] Campaign entity: name, description, owns currency, rarity, tag, attribute, and encumbrance-band definitions
- [ ] Characters can join/leave a campaign; "Create campaign from this character's settings"
- [ ] Character switcher groups characters by campaign
- [ ] Inheritance policy: definitions owned by character XOR campaign (no partial overrides to start)
- [ ] "Start from" picker at character creation: default / blank (second d20 pack later), seeding editable definitions

---

## Potential features (ideation — to re-evaluate)

Uncommitted ideas worth revisiting at the right checkpoint — not locked into a phase yet.

- **Wealth & spending graphs over time** *(powered by the Ledger)*:
  - Track net worth over time with toggleable series by tag/category (e.g., gear value vs. liquid purse vs. amount spent on consumables and services).
- **Fantasy/tabletop icon redesign**:
  - Dedicated visual pass replacing generic vector icon packs with cohesive tabletop/fantasy domain icons (tabs, containers, ledger kinds, coins, weight), while keeping clean standard icons for navigation chrome.
- **Item abilities & inline dice formatting** *(re-evaluate alongside Phase 8 custom attributes so templates and items adopt it together if kept)*:
  - *Description vs. abilities:* consider separating flavor/appearance (e.g. *"Swirling buckler with an insignia of a snake"*) from mechanical rules/abilities (e.g. *"Add 1d6 on reflex saves"*). Needs a reality check on whether two fields is too heavy when many players leave both blank and just remember.
  - *Inline auto-formatting (visual-only first):* parse dice notation (`1d6`, `2d4+2`, etc.) from plain text into subtle die-icon styling at render time. Non-interactive initially — hooking up tap-to-roll later is straightforward if we want in-game rolling. Note: rendering formatted tokens would mean revisiting `ItemDetail`'s always-editable `TextInput`.
  - *Containers:* open question on whether containers would also carry abilities/effects and where that would appear, since specific cases like extra-dimensional containers are already partially covered by `is_fixed_weight` and planned capacity limits.

## Icebox

- **Open-licensed rules catalog** — ship an openly licensed item catalog, with its required attribution/NOTICE, as preloaded templates in the Item Library.
- **Second d20 system pack** — bulk instead of pounds, item levels, alternate rarity semantics (common/uncommon/rare/unique), same base-10 coin chain; ships as a creation preset.
- **Multiplayer campaign sync + party view** — needs a proper backend (API + auth); party view shows all characters in a campaign with combined carry capacity for dividing loot.
- **Export/import** — JSON backup of a character or campaign; sharing between devices.
- **Magic item charge tracking** (may end up covered by custom attributes), gems/art quick-add with value, dice roller (could later hook into inline formatted dice tokens), weight unit preference (lbs/kg).

## Open design questions

1. **Ledger granularity** — should direct quantity edits in `ItemDetail` write ledger rows, or only explicit actions (Buy, Sell, Drop, Use, Transfer, Spend/Receive)?
2. **Campaign timing** — currencies shipped character-scoped; before Phases 7–9 (rarities, custom attributes, encumbrance bands), decide whether to keep character/global scoping first or introduce Campaigns earlier so the schema migration happens once.
3. **Description vs. abilities split** — is separating flavor text from mechanical abilities worth an extra field when many players leave both blank, and if kept, should abilities be a single text block or a list of entries?
4. **Container abilities** — should containers carry abilities/effects beyond existing flags (`is_fixed_weight`, planned capacity limits), and where in the UI would those be surfaced?

## Decisions

- **No cross-character currency conversion or coin-revalue ledger entries** (Dec 2026) — separate characters can use unrelated coin systems with no valid exchange rate, so library adds or transfers in an unknown coin stay unpriced rather than guessing conversions; editing a coin's rate in Settings is setup/rules tuning rather than an in-game transaction, so it does not write Ledger entries.
- **Tappable column sorting & unified search dock** (Dec 2026) — sorting lives directly on every visible column header (`Name`, `Qty`, `Weight`, `Value`, driven from one `INVENTORY_COLUMNS` descriptor) with no extra sort bar; rarity sort and rarity dock chips are skipped; multi-tag filtering stays unified inside the Floating Search Dock rather than adding a second filter surface.
- **In-memory inventory sorting vs. SQLite aggregation** (Dec 2026) — measured on real Drizzle SQLite fixtures (25–5,000 items): sorting stays in memory with a hoisted `Intl.Collator` and precomputed keys (~1.8–2.8 ms at 5k items vs. ~6.6–8.0 ms SQLite re-query + RN bridge re-hydration, keeping a single live subscription and Phase 6 currency-table compatibility; revisit SQL `ORDER BY` only if per-character inventories exceed ~2k items or a paginated cross-character library view lands). Single-scalar aggregates (`UpdateCurrencySheet` Gear value) run in SQLite (`useCharacterGearValue`, ~4.6× faster and transfers 1 integer instead of hydrating all rows).
- **Inventory value placement** (Dec 2026) — container subtitles show container value when the `Value` column is enabled (matching `Weight`), and `UpdateCurrencySheet` displays the Purse / Gear / Net worth breakdown without crowding the summary tiles.
- **Currency model** (Dec 2026) — 1–6 coins per character, always sorted largest to smallest (no manual reorder). Every coin is a whole multiple of the smallest; values are entered as "1 X = N Y" (or flipped for a new smallest coin) and rescale unit values plus ledger history invisibly when needed. One primary coin: totals display in it, new prices default to it, and it can't be deleted. Existing item prices keep the coin they were entered in. Deleting a coin converts its balance greedily (unconvertible remainder logged) and its item prices to the primary. All coins are exchangeable; coin weight and system presets come later.
- **Committed UI reference snapshots** (Dec 2026) — `pnpm run screenshots` captures `.maestro/design-screens.yaml` (Dark-mode primary set plus Light-mode checks) and compresses 1x WebP snapshots into `docs/ui-reference/` (via `cwebp` or `ffmpeg`) so agents and reviews have up-to-date visual context without booting a simulator first.

- **Core tabletop loop before deep customization** (Nov 2026) — ship services/currency transactions, Ledger, sorting, and item library first on the d20 foundation; push data-driven currencies/rarities, custom attributes, configurable encumbrance, and campaigns toward the end so the core app is great before taking on heavy customization complexity.
- **Services & resolved coin transactions** (Nov 2026) — reuse the Buy/Sell purse-preview pattern for immediately resolved non-item transactions (inn, tavern, services, quest rewards) so they deduct/credit the purse and log to the ledger without creating dummy items.
- **Tags replace item types** (Nov 2026) — hierarchical tags (`tags` + `item_tags` with `parent_tag_id` and `is_usable`) replace the legacy `item_type` column (YAGNI). Tag creation and editing stay centralized in Settings → Tags rather than inline in item forms.
- **Equipped state dropped** (Nov 2026) — YAGNI as a first-class item field; players who want it can tag items (or use custom attributes later).
- **No separate Gain +N flow** (Nov 2026) — increasing quantity directly in `ItemDetail` and saving is enough; no extra stack-gain modal/section needed.
- **Tiered deletion friction** (Nov 2026, follow-up noted Dec 2026) — items delete quickly without confirmation (recoverable via Ledger Restore); containers and characters require typing the name to confirm. Follow-up: align permanent/non-restorable deletes (Tags, Templates) with explicit confirmation or undo so friction matches recoverability.
- **Character rename stays in Settings** (Nov 2026) — renaming a character is rare (once or twice ever) and belongs in Settings → Manage Characters, not in the character switcher.
- **Inline container cards** (Nov 2026) — containers expand/collapse inline on the Inventory screen with a `ContainerMenuSheet` (`...`) for Edit/Delete; no separate Container Detail screen needed.
- **Game-system handling** (Nov 2026) — creation-time presets only, no persistent system entity. Picking a system seeds definitions; everything stays editable after.
- **Attunement** (Nov 2026) — not a first-class feature; system-specific mechanics belong to custom attributes (Phase 8), with an attunement boolean in the default definitions.
- **Party view** (Nov 2026) — deferred until the networking/auth chapter, together with multiplayer sync (icebox).
- **Container deletion** (Nov 2026, revised) — soft deletion only: rows are flagged with `deleted_at`, never removed; every container is deletable including the carrying one; items stay attached to a soft-deleted container. Item transfer targets the carrying-role container (`carrying = true`), creating one only as a fallback.
- **Checkbox semantics** (Nov 2026) — ROADMAP checkboxes record implementation, not UX quality.
- **Weight tracking** (Nov 2026) — per-character `weight_tracking` boolean column (default on).
- **Design direction** (Nov 2026, updated Dec 2026) — cross-platform iOS + Android edge-to-edge base with Dark-mode-first visual verification; themes are data (Amethyst purple default + curated palettes). Brand concept (not an asset task): an open fantasy chest holding a brain amid scattered loot.
- **Testing architecture** (Dec 2026) — pure, high-risk domain invariants in `src/utils/__tests__/` run under `node --test` (`pnpm test` / `pnpm run check`); no unit tests for screens, components, hooks, or mocked SQLite. UI and persistence verification use on-device checks plus Maestro E2E merge gates against a stable Release build.
- **Currency UX priority** (Nov 2026) — currency is a first-class surface: balances readable at a glance, spend/gain flows fast to reach; encumbrance stays optional-tier via the weight-tracking toggle.
- **Custom palettes deferred** (Nov 2026) — editor UI dropped to keep the theme screen simple; presets + mode switching are the focus for now.
- **Agent-written copy banned** (Nov 2026) — agents write functional labels and placeholders only; taglines, flavor, and empty-state prose are owner-written or approved.
- **Encumbrance scope** (Nov 2026) — only containers with `carrying = true` (and items inside them unless `is_fixed_weight = true`) contribute to a character's carried weight.
