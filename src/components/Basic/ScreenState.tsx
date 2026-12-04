import { spacing } from "@/constants/theme";
import Button from "@/components/Basic/Button";
import ThemedText from "@/components/Basic/ThemedText";
import type { QueryState } from "@/hooks/queryState";
import { useTheme } from "@/stores/ThemeContext";
import { ActivityIndicator, StyleSheet, View } from "react-native";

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
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      testID="screen-state"
    >
      {kind === "loading" ? (
        <ActivityIndicator
          accessibilityLabel="Loading"
          color={theme.colors.accent}
          testID="screen-state-loading"
        />
      ) : (
        message !== undefined && (
          <ThemedText
            variant="body"
            style={[styles.message, { color: theme.colors.textMuted }]}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    gap: spacing.md,
  },
  message: {
    textAlign: "center",
  },
});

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
