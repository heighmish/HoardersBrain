import IconButton from "@/components/Basic/IconButton";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface AppHeaderProps {
  title: string;
  rightAction?: ReactNode;
}

const AppHeader = ({ title, rightAction }: AppHeaderProps) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.colors.surface,
          paddingTop: insets.top,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <View style={styles.row}>
        <IconButton
          accessibilityLabel="Back"
          testID="back-button"
          hitSlop={6}
          onPress={() => router.back()}
        >
          <AntDesign
            name="arrow-left"
            size={theme.layout.icon.lg}
            color={theme.colors.accent}
          />
        </IconButton>
        <ThemedText
          variant="headline"
          numberOfLines={1}
          maxFontSizeMultiplier={1.5}
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </ThemedText>
        {rightAction != null ? (
          <View style={styles.rightAction}>{rightAction}</View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: layout.hairline,
  },
  row: {
    minHeight: layout.touchMin,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  title: {
    flex: 1,
  },
  rightAction: {
    flexShrink: 0,
  },
});

export default AppHeader;
