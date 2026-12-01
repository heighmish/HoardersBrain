import { drizzle, ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import * as SQLite from "expo-sqlite";
import migrations from "../drizzle/migrations";
import { schema } from "@/db/schema";

export type AppDatabase = ExpoSQLiteDatabase<typeof schema>;

type MigrationState =
  | { status: "migrating" }
  | { status: "ready" }
  | { status: "error"; error: Error };

const DatabaseContext = createContext<AppDatabase | undefined>(undefined);

interface DatabaseProviderProps {
  children: ReactNode;
}

export const DatabaseProvider: React.FC<DatabaseProviderProps> = ({
  children,
}) => {
  const [{ db, sqliteDb }] = useState(() => {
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
    };
  });

  const [migrationState, setMigrationState] = useState<MigrationState>({
    status: "migrating",
  });

  useDrizzleStudio(sqliteDb);

  useEffect(() => {
    return () => {
      sqliteDb.closeSync();
    };
  }, [sqliteDb]);

  useEffect(() => {
    let cancelled = false;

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
          error: err instanceof Error ? err : new Error(String(err)),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [db, sqliteDb]);

  if (migrationState.status === "error") {
    throw migrationState.error;
  }

  if (migrationState.status !== "ready") {
    return null;
  }

  return (
    <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>
  );
};

export const useDatabase = (): AppDatabase => {
  const context = useContext(DatabaseContext);

  if (context === undefined) {
    throw new Error("Hook must be used within a database provider");
  }
  return context;
};
