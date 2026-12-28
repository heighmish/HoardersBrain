import { drizzle, ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import * as SQLite from "expo-sqlite";
import migrations from "../drizzle/migrations";
import { schema } from "@/db/schema";
import { toError } from "@/utils/errors";

export type AppDatabase = ExpoSQLiteDatabase<typeof schema>;

/** Every `sqliteTable(...)` name in `src/db/schema.ts`. */
export type DatabaseTableName =
  | "characters"
  | "items"
  | "storage_locations"
  | "currency_definitions"
  | "currency_balances"
  | "rarity_definitions"
  | "ledger"
  | "tags"
  | "item_tags"
  | "item_templates";

type DatabaseChangeListener = () => void;

type DatabaseChangeSubscriber = {
  tables: ReadonlySet<string>;
  listener: DatabaseChangeListener;
};

type DatabaseChangeBus = {
  subscribe: (
    tables: readonly DatabaseTableName[],
    listener: DatabaseChangeListener,
  ) => () => void;
  flush: (changedTables: ReadonlySet<string>) => void;
};

/**
 * Fan-out for SQLite table changes. One native listener feeds it, so any
 * number of hooks can watch tables without adding native listeners.
 */
const createDatabaseChangeBus = (): DatabaseChangeBus => {
  const subscribers = new Set<DatabaseChangeSubscriber>();

  return {
    subscribe(tables, listener) {
      const subscriber: DatabaseChangeSubscriber = {
        tables: new Set(tables),
        listener,
      };
      subscribers.add(subscriber);
      return () => {
        subscribers.delete(subscriber);
      };
    },
    flush(changedTables) {
      if (changedTables.size === 0) {
        return;
      }
      // Snapshot so a listener that unsubscribes itself or another subscriber
      // during the flush cannot mutate the iteration.
      for (const subscriber of Array.from(subscribers)) {
        if (!subscribers.has(subscriber)) {
          continue;
        }
        let changed = false;
        for (const table of changedTables) {
          if (subscriber.tables.has(table)) {
            changed = true;
            break;
          }
        }
        if (changed) {
          subscriber.listener();
        }
      }
    },
  };
};

type MigrationState =
  | { status: "migrating" }
  | { status: "ready" }
  | { status: "error"; error: Error };

const DatabaseContext = createContext<AppDatabase | undefined>(undefined);
const DatabaseChangeContext = createContext<DatabaseChangeBus | undefined>(
  undefined,
);

interface DatabaseProviderProps {
  children: ReactNode;
}

export const DatabaseProvider: React.FC<DatabaseProviderProps> = ({
  children,
}) => {
  const [{ db, sqliteDb, changeBus }] = useState(() => {
    const sqliteDb = SQLite.openDatabaseSync("hoardersbrain.db", {
      enableChangeListener: true,
    });
    // WAL + synchronous=NORMAL avoids per-commit fsync overhead (crash-safe for
    // app crashes; only sudden device power loss can lose the newest WAL frames).
    sqliteDb.execSync(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000;",
    );
    return {
      db: drizzle(sqliteDb, {
        schema: schema,
      }),
      sqliteDb,
      changeBus: createDatabaseChangeBus(),
    };
  });

  const [migrationState, setMigrationState] = useState<MigrationState>({
    status: "migrating",
  });

  useDrizzleStudio(sqliteDb);

  useEffect(() => {
    let cancelled = false;

    // A cached connection (dev reload) may still have FKs on; table rebuilds
    // must start with them off, since the PRAGMA is a no-op inside Drizzle's
    // migration transaction.
    sqliteDb.execSync("PRAGMA foreign_keys = OFF;");
    migrate(db, migrations)
      .then(() => {
        if (cancelled) {
          return;
        }
        // Enable FKs strictly after migrations complete (SQLite ignores
        // PRAGMA foreign_keys=OFF inside Drizzle's migration transaction)
        // and before children mount so no child effect writes without FKs.
        sqliteDb.execSync("PRAGMA foreign_keys = ON;");
        setMigrationState({ status: "ready" });
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        setMigrationState({
          status: "error",
          error: toError(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [db, sqliteDb]);

  // Single native change listener for the whole app. Events are coalesced into
  // a Set and flushed once per animation frame: expo-sqlite dispatches one event
  // per changed row from a background executor, so a multi-row transaction can
  // arrive across separate microtask checkpoints (rAF coalesces those, microtask
  // batching would not).
  useEffect(() => {
    let frameId: number | null = null;
    const pendingTables = new Set<string>();

    const flushPendingTables = () => {
      frameId = null;
      if (pendingTables.size === 0) {
        return;
      }
      // Snapshot then clear so a table changed while flushing is scheduled for
      // the next frame instead of being dropped.
      const changedTables = new Set(pendingTables);
      pendingTables.clear();
      changeBus.flush(changedTables);
    };

    const scheduleFlush = () => {
      if (frameId !== null) {
        return;
      }
      frameId = requestAnimationFrame(flushPendingTables);
    };

    const subscription = SQLite.addDatabaseChangeListener(({ tableName }) => {
      pendingTables.add(tableName);
      scheduleFlush();
    });

    return () => {
      subscription.remove();
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    };
  }, [changeBus]);

  if (migrationState.status === "error") {
    throw migrationState.error;
  }

  if (migrationState.status !== "ready") {
    return null;
  }

  return (
    <DatabaseContext.Provider value={db}>
      <DatabaseChangeContext.Provider value={changeBus}>
        {children}
      </DatabaseChangeContext.Provider>
    </DatabaseContext.Provider>
  );
};

export const useDatabase = (): AppDatabase => {
  const context = useContext(DatabaseContext);

  if (context === undefined) {
    throw new Error("Hook must be used within a database provider");
  }
  return context;
};

/**
 * Subscribes `listener` to any change of `tables`, already coalesced per frame
 * by the shared bus.
 *
 * The subscription is keyed on the sorted unique table set and the callback is
 * read through a ref, so callers can pass inline values without resubscribing.
 */
export const useDatabaseChangeSubscription = (
  tables: readonly DatabaseTableName[],
  listener: DatabaseChangeListener,
  enabled = true,
): void => {
  const changeBus = useContext(DatabaseChangeContext);

  if (changeBus === undefined) {
    throw new Error("Hook must be used within a database provider");
  }

  const listenerRef = useRef(listener);

  useEffect(() => {
    listenerRef.current = listener;
  }, [listener]);

  const tableKey = [...new Set(tables)].sort().join(",");

  useEffect(() => {
    if (!enabled || tableKey.length === 0) {
      return;
    }
    const watchedTables = tableKey.split(",") as DatabaseTableName[];
    return changeBus.subscribe(watchedTables, () => {
      listenerRef.current();
    });
  }, [changeBus, enabled, tableKey]);
};
