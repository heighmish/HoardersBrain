import { useRef, useState } from "react";

type AsyncActionOptions = {
  keepBusyOnSuccess?: boolean;
};

export type AsyncActionOutcome = "exit" | void;

export type AsyncActionState<K extends string = string> =
  | { status: "idle"; error: string | null }
  | { status: "running"; kind: K | undefined }
  | { status: "exiting"; kind: K | undefined };

// `lockRef` blocks same-frame double-taps before React commits the state change.
export const useAsyncAction = <K extends string = string>(
  options?: AsyncActionOptions,
) => {
  const lockRef = useRef(false);
  const [state, setState] = useState<AsyncActionState<K>>({
    status: "idle",
    error: null,
  });
  const keepBusyOnSuccess = options?.keepBusyOnSuccess === true;

  const run = (
    action: () => Promise<AsyncActionOutcome>,
    fallbackMessage = "Action failed.",
    kind?: K,
  ): Promise<boolean> => {
    if (lockRef.current) {
      return Promise.resolve(false);
    }

    lockRef.current = true;
    setState({ status: "running", kind });

    const onSuccess = (outcome: AsyncActionOutcome) => {
      if (outcome === "exit" || keepBusyOnSuccess) {
        lockRef.current = true;
        setState({ status: "exiting", kind });
      } else {
        lockRef.current = false;
        setState({ status: "idle", error: null });
      }
      return true;
    };

    const onError = (err: unknown) => {
      console.error(err);
      lockRef.current = false;
      setState({ status: "idle", error: fallbackMessage });
      return false;
    };

    return action().then(onSuccess, onError);
  };

  const clearError = () => {
    setState((prev) =>
      prev.status === "idle" ? { status: "idle", error: null } : prev,
    );
  };

  return {
    state,
    submitting: state.status !== "idle",
    isExiting: state.status === "exiting",
    error: state.status === "idle" ? state.error : null,
    isLoading: (kind: K) => state.status !== "idle" && state.kind === kind,
    run,
    clearError,
  };
};
