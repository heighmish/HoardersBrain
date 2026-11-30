import Button from "@/components/Basic/Button";
import ThemedText from "@/components/Basic/ThemedText";
import type { QueryState } from "@/hooks/queryState";
import { useTheme } from "@/stores/ThemeContext";
import { ActivityIndicator, View } from "react-native";

interface ScreenStateProps {
  kind: "loading" | "message";
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionTestID?: string;
}

const ScreenState: React.FC<ScreenStateProps> = ({
  kind,
  message,
  actionLabel,
  onAction,
  actionTestID,
}) => {
  const theme = useTheme();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        alignItems: "center",
        justifyContent: "center",
        padding: theme.spacing.md,
        gap: theme.spacing.md,
      }}
      testID="screen-state"
    >
      {kind === "loading" ? (
        <ActivityIndicator
          color={theme.colors.accent}
          testID="screen-state-loading"
        />
      ) : (
        message !== undefined && (
          <ThemedText
            variant="body"
            style={{ color: theme.colors.textMuted, textAlign: "center" }}
            testID="screen-state-message"
          >
            {message}
          </ThemedText>
        )
      )}
      {actionLabel !== undefined && onAction !== undefined && (
        <Button
          title={actionLabel}
          variant="secondary"
          onPress={onAction}
          testID={actionTestID}
        />
      )}
    </View>
  );
};

type QueryScreenStatus = Exclude<QueryState<unknown>["status"], "ready">;

interface QueryScreenStateProps {
  /** Non-ready `QueryState` status; render the ready branch in the caller. */
  status: QueryScreenStatus;
  errorMessage: string;
  missingMessage: string;
  onBack: () => void;
  actionTestID?: string;
}

/**
 * Renders the loading / error / missing fallback for a `QueryState` hook.
 */
export const QueryScreenState: React.FC<QueryScreenStateProps> = ({
  status,
  errorMessage,
  missingMessage,
  onBack,
  actionTestID,
}) => {
  if (status === "loading") {
    return <ScreenState kind="loading" />;
  }

  return (
    <ScreenState
      kind="message"
      message={status === "error" ? errorMessage : missingMessage}
      actionLabel="Back"
      onAction={onBack}
      actionTestID={actionTestID}
    />
  );
};

export default ScreenState;
