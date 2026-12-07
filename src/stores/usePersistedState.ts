import Storage from "expo-sqlite/kv-store";
import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";

interface PersistedStateMessages {
  /** Warned with the cause when stored data cannot be hydrated. */
  loadErrorMessage?: string;
  /** Reported when writing to the store fails. */
  persistErrorMessage?: string;
}

/**
 * Hydrates state synchronously from `expo-sqlite/kv-store` and persists JSON on
 * every change after the first render. The mount guard keeps the hydrated value
 * from being written back before the user has changed anything.
 *
 * `parse` receives the already-`JSON.parse`d value and must return a complete
 * `T`. A missing key, unparsable JSON, or a `parse` rejection falls back to
 * `defaults`.
 */
export const usePersistedState = <T>(
  key: string,
  parse: (raw: unknown) => T,
  defaults: T,
  messages?: PersistedStateMessages,
): readonly [T, Dispatch<SetStateAction<T>>] => {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = Storage.getItemSync(key);
      if (raw === null) {
        return defaults;
      }
      return parse(JSON.parse(raw));
    } catch (error) {
      if (messages?.loadErrorMessage !== undefined) {
        console.error(messages.loadErrorMessage, error);
      }
      return defaults;
    }
  });
  const didMountRef = useRef(false);
  const persistErrorMessage = messages?.persistErrorMessage;

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    try {
      Storage.setItemSync(key, JSON.stringify(value));
    } catch (error) {
      console.error(persistErrorMessage ?? "Failed to persist state", error);
    }
  }, [key, value, persistErrorMessage]);

  return [value, setValue];
};
