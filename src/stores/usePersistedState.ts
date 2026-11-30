import Storage from "expo-sqlite/kv-store";
import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";

/**
 * Hydrates state synchronously from `expo-sqlite/kv-store` and persists JSON on
 * every change after the first render. The mount guard keeps the hydrated value
 * from being written back before the user has changed anything.
 */
export const usePersistedState = <T>(
  key: string,
  load: () => T,
  persistErrorMessage: string,
): readonly [T, Dispatch<SetStateAction<T>>] => {
  const [value, setValue] = useState<T>(load);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    try {
      Storage.setItemSync(key, JSON.stringify(value));
    } catch (error) {
      console.error(persistErrorMessage, error);
    }
  }, [key, value, persistErrorMessage]);

  return [value, setValue];
};
