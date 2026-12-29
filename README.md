# HoardersBrain

A mobile inventory and encumbrance tracker for tabletop RPGs — d20 fantasy systems and friends.

Track multiple characters, each with their own coin purse, containers (backpack, belt pouch, on-person), and items with weight, quantity, and rarity. Everything is local-first: data lives in a SQLite database on the device.

The product roadmap lives in [ROADMAP.md](ROADMAP.md).

## Stack

- Expo SDK 58 / React Native 0.88 with Expo Router
- expo-sqlite + Drizzle ORM for storage
- oxlint + tsc + knip + `node --test` domain unit tests for checks, Maestro for E2E
- expo-dev-client — this project uses a development build, not Expo Go

## Running the app

Requires [pnpm](https://pnpm.io/) (version pinned via `packageManager` in `package.json`; Node 25+ no longer bundles Corepack).

```bash
pnpm install
pnpm exec expo start
```

`pnpm exec expo start` serves a development build installed on your device or simulator. To build and install one:

```bash
pnpm run ios      # or: pnpm run android
```

## Commands

```bash
pnpm exec expo start   # Metro dev server
pnpm run check         # oxlint + tsc + design-token guardrail + knip + domain unit tests
pnpm test              # pure domain unit tests (src/utils/__tests__/)
```

## Database

The schema is defined in `src/db/schema.ts` with Drizzle. On launch, `DatabaseProvider` opens `hoardersbrain.db` in WAL mode, applies any pending migrations, and only renders the app once migrations have succeeded. Foreign keys are enforced (`PRAGMA foreign_keys = ON`).

Generate migrations with Drizzle Kit:

```bash
pnpm exec drizzle-kit generate
```

Generated SQL lands in `src/drizzle/` and is barrel-exported through `src/drizzle/migrations.js`, which the migrator loads — new migration files are picked up automatically on the next launch.

During development, the database can be inspected with Drizzle Studio via the `expo-drizzle-studio-plugin` hook in `DatabaseProvider`.

## Project layout

- `src/app/` — Expo Router screens and layouts
- `src/components/` — feature components and `Basic/` design-system primitives
- `src/db/` — Drizzle schema, `DatabaseProvider`, and `repositories/`
- `src/hooks/` — reusable React / live-query hooks
- `src/utils/` — pure domain and parsing helpers
- `src/stores/` — React context stores (`ThemeContext`, `CharacterContext`, `InventoryDisplayContext`, `usePersistedState`)
- `src/constants/` — theme tokens, presets, rarity palette, shared types
- `src/drizzle/` — generated SQLite migrations
- `.maestro/` — E2E flows

## Verification

- Static checks (`pnpm run check`): `oxlint` (including `no-restricted-imports` for raw `Switch`/`TextInput`/`Dimensions`), TypeScript (`tsc --noEmit`), the design-token literal guardrail (`scripts/lint-design-tokens.sh`), `knip` (unused files, exports, types, duplicates), and pure domain unit tests (`pnpm test`).
- On-device verification: run against the iOS or Android development build via `pnpm exec expo start` (Dark mode first, plus Light mode).
- E2E flows with Maestro (merge gates only; install Maestro per https://docs.maestro.dev — the CLI lands in `~/.maestro/bin` and is not on PATH):

```bash
~/.maestro/bin/maestro test .maestro/inventory-journey-e2e.yaml --platform ios
```

Merge gates run against a stable target: `pnpm exec expo run:ios --configuration Release` rebuilds the app with the JS embedded (no Metro dependency) before a gate run.
