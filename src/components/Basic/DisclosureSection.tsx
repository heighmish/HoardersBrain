import { layout, radius, spacing } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import OverlineLabel from "@/components/Basic/OverlineLabel";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { ReactNode } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";

export const SectionLabel = ({ label }: { label: string }) => (
  <OverlineLabel bold={false} asHeader>
    {label}
  </OverlineLabel>
);

export const CardDivider = () => {
  const theme = useTheme();

  return (
    <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
  );
};

interface DisclosureCardProps {
  children: ReactNode;
  background?: "surface" | "background";
}

export const DisclosureCard = ({
  children,
  background = "surface",
}: DisclosureCardProps) => {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors[background],
          borderColor: theme.colors.border,
        },
      ]}
    >
      {children}
    </View>
  );
};

interface DisclosureBodyProps {
  children: ReactNode;
  gap?: "none" | "xs" | "sm" | "md";
}

/**
 * Padded container for a card's expanded body: horizontal inset, bottom
 * padding, and an optional gap between children.
 */
export const DisclosureBody = ({
  children,
  gap = "sm",
}: DisclosureBodyProps) => (
  <View style={[styles.body, gap !== "none" && { gap: spacing[gap] }]}>
    {children}
  </View>
);

interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID?: string;
  switchTestID?: string;
  /** Deprecated: kept only for callers cleaned up in downstream stacked PRs. */
  switchAccessible?: boolean;
  /** Removes default row padding when nested inside a padded DisclosureBody. */
  flush?: boolean;
  /** Deprecated: prefer `flush`; kept for downstream stacked PRs. */
  paddingHorizontal?: number;
  paddingVertical?: number;
}

/**
 * Label + description row with a trailing Switch. The row itself is the single
 * accessible switch control on both platforms; the inner Switch is decorative.
 */
export const SwitchRow = ({
  label,
  description,
  value,
  onValueChange,
  testID,
  switchTestID,
  flush = false,
  paddingHorizontal,
  paddingVertical,
}: SwitchRowProps) => {
  const theme = useTheme();
  const rowPadding = flush
    ? styles.switchRowFlush
    : paddingHorizontal !== undefined || paddingVertical !== undefined
      ? {
          paddingHorizontal: paddingHorizontal ?? spacing.md,
          paddingVertical: paddingVertical ?? spacing.sm,
        }
      : styles.switchRowPadded;

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      testID={testID ?? switchTestID}
      style={({ pressed }) => [
        styles.switchRow,
        rowPadding,
        pressed && { opacity: theme.opacity.pressed },
      ]}
    >
      <View style={styles.switchText}>
        <ThemedText variant="body">{label}</ThemedText>
        {description !== undefined ? (
          <ThemedText variant="caption">{description}</ThemedText>
        ) : null}
      </View>
      <Switch
        accessible={false}
        importantForAccessibility="no"
        pointerEvents="none"
        value={value}
        onValueChange={onValueChange}
        trackColor={{
          false: theme.colors.borderControl,
          true: theme.colors.accent,
        }}
        testID={testID !== undefined ? switchTestID : undefined}
      />
    </Pressable>
  );
};

interface DisclosureRowProps {
  label: string;
  summary: string;
  highlighted?: boolean;
  isOpen: boolean;
  onPress: () => void;
  testID?: string;
}

export const DisclosureRow = ({
  label,
  summary,
  highlighted = false,
  isOpen,
  onPress,
  testID,
}: DisclosureRowProps) => {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      testID={testID}
      style={({ pressed }) => [
        styles.disclosureRow,
        pressed && { opacity: theme.opacity.pressed },
      ]}
    >
      <ThemedText variant="body" style={styles.disclosureLabel}>
        {label}
      </ThemedText>
      <View style={styles.summaryGroup}>
        <ThemedText
          variant="subhead"
          numberOfLines={2}
          style={[
            styles.summary,
            {
              color: highlighted ? theme.colors.accent : theme.colors.textMuted,
            },
          ]}
        >
          {summary}
        </ThemedText>
        <AntDesign
          name={isOpen ? "up" : "down"}
          size={layout.icon.xs}
          color={theme.colors.textMuted}
          importantForAccessibility="no"
        />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  divider: {
    height: layout.hairline,
  },
  card: {
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md,
    minHeight: layout.touchMin,
  },
  switchRowPadded: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  switchRowFlush: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  switchText: {
    flex: 1,
    gap: spacing.xs,
  },
  disclosureRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    minHeight: layout.touchMin,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  disclosureLabel: {
    flexShrink: 1,
  },
  summaryGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flexShrink: 1,
  },
  summary: {
    flexShrink: 1,
  },
});
