import { INVENTORY_DISPLAY_PREFS } from "@/constants/CacheKeys";
import { usePersistedState } from "@/stores/usePersistedState";
import React, { createContext, useCallback, useContext, useMemo } from "react";

export interface InventoryDisplayPrefs {
  showQuantity: boolean;
  showWeight: boolean;
  showValue: boolean;
  showTags: boolean;
  showRarity: boolean;
  showQuickUse: boolean;
  flatView: boolean;
}

const DEFAULT_INVENTORY_DISPLAY_PREFS: InventoryDisplayPrefs = {
  showQuantity: true,
  showWeight: true,
  showValue: false,
  showTags: true,
  showRarity: true,
  showQuickUse: true,
  flatView: false,
};

const PREF_KEYS = Object.keys(
  DEFAULT_INVENTORY_DISPLAY_PREFS,
) as (keyof InventoryDisplayPrefs)[];

interface InventoryDisplayContextValue {
  prefs: InventoryDisplayPrefs;
  togglePref: (key: keyof InventoryDisplayPrefs) => void;
  setPref: (key: keyof InventoryDisplayPrefs, value: boolean) => void;
}

const InventoryDisplayContext =
  createContext<InventoryDisplayContextValue | null>(null);

/** Merges any well-formed stored fields over the defaults. */
const parseStoredPrefs = (raw: unknown): InventoryDisplayPrefs => {
  if (typeof raw !== "object" || raw === null) {
    return DEFAULT_INVENTORY_DISPLAY_PREFS;
  }
  const record = raw as Record<string, unknown>;
  const result = { ...DEFAULT_INVENTORY_DISPLAY_PREFS };
  for (const key of PREF_KEYS) {
    if (typeof record[key] === "boolean") {
      result[key] = record[key];
    }
  }
  return result;
};

export const InventoryDisplayProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [prefs, setPrefs] = usePersistedState<InventoryDisplayPrefs>(
    INVENTORY_DISPLAY_PREFS,
    parseStoredPrefs,
    DEFAULT_INVENTORY_DISPLAY_PREFS,
    {
      loadErrorMessage:
        "[InventoryDisplayContext]: Error loading display prefs",
      persistErrorMessage:
        "[InventoryDisplayContext]: Error persisting display prefs",
    },
  );

  const setPref = useCallback(
    (key: keyof InventoryDisplayPrefs, value: boolean) => {
      setPrefs((prev) => ({ ...prev, [key]: value }));
    },
    [setPrefs],
  );

  const togglePref = useCallback(
    (key: keyof InventoryDisplayPrefs) => {
      setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    [setPrefs],
  );

  const value = useMemo(
    () => ({ prefs, togglePref, setPref }),
    [prefs, togglePref, setPref],
  );

  return (
    <InventoryDisplayContext.Provider value={value}>
      {children}
    </InventoryDisplayContext.Provider>
  );
};

export const useInventoryDisplay = (): InventoryDisplayContextValue => {
  const ctx = useContext(InventoryDisplayContext);
  if (ctx === null) {
    throw new Error(
      "useInventoryDisplay must be used within InventoryDisplayProvider",
    );
  }
  return ctx;
};
