import { useRef, useState } from "react";

type AsyncActionOptions = {
  keepBusyOnSuccess?: boolean;
};

type AsyncActionOutcome = "exit" | void;

type AsyncActionState<K extends string = string> =
  | { status: "idle"; error: string | null }
  | { status: "running"; kind: K | undefined }
  | { status: "exiting"; kind: K | undefined };

type FallbackMessage = string | ((error: unknown) => string);

const resolveFallbackMessage = (
  fallbackMessage: FallbackMessage,
  error: unknown,
): string =>
  typeof fallbackMessage === "function"
    ? fallbackMessage(error)
    : fallbackMessage;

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
    fallbackMessage: FallbackMessage = "Action failed.",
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
      setState({
        status: "idle",
        error: resolveFallbackMessage(fallbackMessage, err),
      });
      return false;
    };

    return action().then(onSuccess, onError);
  };

  const clearError = () => {
    setState((prev) =>
      prev.status === "idle" ? { status: "idle", error: null } : prev,
    );
  };

  // Surfaces a message from outside the action (e.g. a failed pre-check)
  // without touching a run that is already under way.
  const fail = (message: string) => {
    if (lockRef.current) {
      return;
    }
    setState({ status: "idle", error: message });
  };

  return {
    submitting: state.status !== "idle",
    isExiting: state.status === "exiting",
    error: state.status === "idle" ? state.error : null,
    isLoading: (kind: K) => state.status !== "idle" && state.kind === kind,
    run,
    clearError,
    fail,
  };
};
