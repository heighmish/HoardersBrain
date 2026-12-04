import ThemedText from "@/components/Basic/ThemedText";
import { layout, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface SheetContainerProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  onClose?: () => void;
  gap?: "xs" | "md";
  testID?: string;
}

/**
 * Shared formSheet body: a surface-colored scroll view with an optional header
 * and close control. On iOS the ScrollView stays the direct root so native
 * `fitToContents` detent sizing measures the content instead of collapsing
 * behind a KeyboardAvoidingView; Android wraps in KeyboardAvoidingView.
 */
const SheetContainer: React.FC<SheetContainerProps> = ({
  children,
  title,
  subtitle,
  onClose,
  gap = "md",
  testID,
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const showHeader = title !== undefined || onClose !== undefined;

  const sheet = (
    <ScrollView
      style={{ backgroundColor: theme.colors.surface }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom: insets.bottom + spacing.lg,
          gap: theme.spacing[gap],
        },
      ]}
      testID={testID}
    >
      {showHeader ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            {title !== undefined ? (
              <ThemedText variant="headline" accessibilityRole="header">
                {title}
              </ThemedText>
            ) : null}
            {subtitle !== undefined ? (
              <ThemedText variant="caption" tabularNums>
                {subtitle}
              </ThemedText>
            ) : null}
          </View>
          {onClose !== undefined ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                { opacity: pressed ? theme.opacity.pressed : 1 },
              ]}
            >
              <AntDesign
                name="close"
                size={theme.layout.icon.md}
                color={theme.colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );

  if (Platform.OS === "android") {
    return (
      <KeyboardAvoidingView
        behavior="height"
        style={{ backgroundColor: theme.colors.surface }}
      >
        {sheet}
      </KeyboardAvoidingView>
    );
  }

  return sheet;
};

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  closeButton: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default SheetContainer;
