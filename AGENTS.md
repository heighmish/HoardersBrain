# HoardersBrain

Local-first Expo / React Native tabletop RPG inventory and encumbrance tracker.

## Expo docs

Expo SDK APIs change every release. Before using an Expo or React Native API, check the major version of `expo` in `package.json` and verify against `https://docs.expo.dev/versions/v<major>.0.0/` or `https://docs.expo.dev/llms.txt`.

## Commands

```bash
pnpm exec expo install <package>              # install SDK-compatible packages
pnpm exec expo start                          # Metro dev server (interactive dev only)
pnpm run check                                # oxlint + tsc --noEmit + design-token guardrail + knip + domain unit tests
pnpm test                                     # pure domain unit tests (src/utils/__tests__/)
pnpm exec expo run:ios --configuration Release # Release build for Maestro merge gates
```

Run `pnpm run check` before declaring any task done.

## Architecture

- **Routing**: Expo Router under `src/app/` (`_layout.tsx` navigators, screen files). Non-route code lives in `src/` outside `src/app/`, imported via `@/*`.
- **Layered boundaries**: Screens own navigation, local UI state, and layout. Writes go through `src/db/repositories/`, reusable live-query subscriptions live in `src/hooks/` (don't inline `useWatchedQuery` or `useTableChanges` in screens/components), and pure domain logic (encumbrance, currency, weight formatting, filtering) lives in `src/utils/`.
- **Live-query hygiene**: Never call Drizzle's `useLiveQuery` or `expo-sqlite`'s `addDatabaseChangeListener` directly. Use `useWatchedQuery` or `useTableChanges` from `src/hooks/useWatchedQuery.ts`, which share the single `requestAnimationFrame`-coalesced change bus in `src/db/DatabaseProvider.tsx`. List every table a query reads (including joined or subqueried tables) in `tables`, update `DatabaseTableName` in `DatabaseProvider.tsx` when adding a schema table, and pass stable `deps` (memoize derived objects passed as deps).
- **Reuse & extraction discipline**: Check `src/components/Basic/`, `src/hooks/`, `src/utils/`, and `src/db/repositories/` and extend the canonical owner before writing a new primitive, hook, query, or helper. `TOKENS.md`'s *When to extract* bar (≥2 real callers across files, a nameable role, and an API smaller than its implementation) applies to `hooks/`, `utils/`, and `db/` too — never move single-caller screen helpers, UI alert copy, or `FlatList` view-models into `src/utils/` just to shrink a screen. When introducing or updating a shared primitive or helper, migrate every matching call site in the same branch so two patterns never coexist.
- **React Compiler & state hygiene**: Prefer state scoped to a mounted component (panels that unmount per mode) over boolean mode flags (`isTemplate`) or reset/prop-sync `useEffect` actions; use `useReducer` for multi-field transitions within a single mounted mode (returning unchanged references on no-op transitions), and key character-scoped content on `character.id` so state never leaks across character switches. Never prefix non-hook helpers or repository functions with `use*` (React Compiler treats them as hooks and skips compiling callers). Keep `useDeferredValue`-driven derivations (like `useInventoryView`) decoupled from urgent UI state such as raw search input or focus.
- **Local-first SQLite**: Drizzle on `expo-sqlite` — multi-step writes run inside synchronous `db.transaction` callbacks, active queries filter out soft-deleted rows (`deleted_at`), and repository modules stay aligned to a single cohesive domain responsibility (e.g., currency definitions vs runtime purse writes).
- **Encumbrance**: Carried weight includes only `carrying = true` containers; fixed-weight containers exclude their contents' weight.

## UI & copy

- Follow `TOKENS.md` for theming, primitives, navigation chrome, and layout checks.
- Write functional labels and neutral placeholders only — product copy, taglines, and empty-state prose are owner-written.
- Comments are for non-obvious constraints only (platform bugs, required call order, sanctioned off-grid tokens).

## Naming & IP hygiene

Use unbranded, generic terminology for game content in everything that ships or
is committed: code identifiers, theme/preset names, UI copy, docs, seed data,
Maestro flows, and screenshots.

- Do not use third-party product names, trademarks, or proper nouns owned by
  another game or publisher. Describe compatibility generically.
- Keep demo and fixture data generic; do not ship names taken from licensed
  content.
- If externally licensed content is used intentionally, include the required
  attribution/NOTICE; otherwise use generic data.
- Generic mechanics and everyday words are fine — don't rename them
  unnecessarily.
- When renaming, update every surface in the same change: presets, sample data,
  Maestro assertions, docs, and `docs/ui-reference/` screenshots.
- This rule covers game content only; unrelated third-party references are out
  of scope.

## Verification

1. `pnpm run check` — lint, typecheck, design-token, unused-code, and pure domain unit tests.
2. On-device verification against the development build (default to **Dark mode** for visual checks, mockups, and screenshots, plus Light mode when colors change; verify Android edge-to-edge bottom insets on footerless scroll views). Local device/emulator notes, if present: `~/.config/hoardersbrain/` — never copy their contents into the repo.
3. Maestro E2E (`.maestro/`) — merge gates only, run by the coordinator against the Release build (`~/.maestro/bin/maestro test <flow> --platform ios|android`).

Keep unit tests strictly scoped to pure, high-risk domain invariants in `src/utils/` (currency math, rescaling/deletion planning, encumbrance, filtering/sorting, ledger grouping, template matching) — never add unit tests for screens, components, hooks, trivial helpers/aliases, or mocked SQLite (Maestro E2E covers UI and persistence flows). Keep visible labels and `testID`s stable across UI changes, or update affected `.maestro/` flows in the same commit. In new flows (`appId: com.heighmish.HoardersBrain`, tag `e2e`), harden the first assertion after `launchApp` with `extendedWaitUntil` (timeout `60000`) and assert on text/`testID`s only. Visual changes run `.maestro/design-screens.yaml` at the gate for before/after screenshots.

## Git & review

- **Branches**: `type/summary` in lowercase kebab-case (e.g. `feat/soft-deletion`, `fix/sheet-inset`), created before the first commit.
- **Commits & PRs**: `type(scope): summary` (imperative, lowercase, no trailing period). Reuse existing scopes (`ui`, `items`, `storage`, `character`, `settings`, `theme`, `maestro`, `roadmap`, `db`, `config`) when they fit.
- **Pre-commit review**: Run a read-only review pass on `git diff main...HEAD` focused on bugs, crashes, broken `testID`s, and regressions; verify findings against the code before acting.
- **Replicability**: Never commit machine-specific data (local IPs, absolute paths, device/simulator UDIDs, machine names).

## Parallel & delegated work

- Touch only files in your assigned scope; keep edits to shared files (`src/app/_layout.tsx`, `package.json`) minimal.
- Source-of-truth docs (`AGENTS.md`, `TOKENS.md`, `ROADMAP.md`, `README.md`) are updated only by the coordinator/owner.
- Only one agent owns schema changes and `drizzle-kit generate` at a time.
- Parallel agents work in separate worktrees; device and Maestro gate runs happen serially on the coordinator branch after merge.
- Never delegate or invoke subagents with reasoning effort above `high` (never use `xhigh` or `max`).
- Reports state what was run and its result (or `No UI change.` when nothing visible changed), and refactor branches report net LOC per layer (`git diff --numstat`).
