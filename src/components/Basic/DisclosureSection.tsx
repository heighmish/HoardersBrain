import { layout, radius, spacing } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import OverlineLabel from "@/components/Basic/OverlineLabel";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { Children, isValidElement, ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Switch, View } from "react-native";

export const SectionLabel = ({ label }: { label: string }) => (
  <OverlineLabel asHeader>{label}</OverlineLabel>
);

interface SectionProps {
  label: string;
  children: ReactNode;
}

/** Labeled vertical group for a settings or form page. */
export const Section = ({ label, children }: SectionProps) => (
  <View style={styles.section}>
    <SectionLabel label={label} />
    {children}
  </View>
);

const CardDivider = () => {
  const theme = useTheme();

  return (
    <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
  );
};

interface DisclosureCardProps {
  children: ReactNode;
  background?: "surface" | "background";
  /**
   * Inserts a hairline divider between adjacent children. Children must render
   * unconditionally (hoist `null` checks to the parent) to avoid dangling dividers.
   */
  divided?: boolean;
}

export const DisclosureCard = ({
  children,
  background = "surface",
  divided = false,
}: DisclosureCardProps) => {
  const theme = useTheme();
  const content = divided
    ? Children.toArray(children).flatMap((child, index) => {
        if (index === 0) {
          return [child];
        }
        const key =
          isValidElement(child) && child.key != null
            ? String(child.key)
            : String(index);
        return [<CardDivider key={`${key}-div`} />, child];
      })
    : children;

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
      {content}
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
const DisclosureBody = ({ children, gap = "sm" }: DisclosureBodyProps) => (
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
  /** Removes default row padding when nested inside a padded DisclosureBody. */
  flush?: boolean;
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
  flush = false,
}: SwitchRowProps) => {
  const theme = useTheme();

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      testID={testID}
      style={({ pressed }) => [
        styles.switchRow,
        flush ? styles.switchRowFlush : styles.switchRowPadded,
        pressed && { opacity: theme.opacity.pressed },
      ]}
    >
      <View style={styles.switchText}>
        <ThemedText variant="body">{label}</ThemedText>
        {description !== undefined ? (
          <ThemedText variant="footnote">{description}</ThemedText>
        ) : null}
      </View>
      <Switch
        accessible={false}
        importantForAccessibility="no"
        pointerEvents="none"
        value={value}
        onValueChange={onValueChange}
        ios_backgroundColor={theme.colors.borderControl}
        thumbColor={
          Platform.OS === "android"
            ? theme.resolvedMode === "dark"
              ? theme.colors.text
              : theme.colors.surface
            : undefined
        }
        trackColor={{
          false: theme.colors.borderControl,
          true: theme.colors.accent,
        }}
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

const DisclosureRow = ({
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

interface DisclosureProps {
  label: string;
  summary: string;
  highlighted?: boolean;
  isOpen: boolean;
  onToggle: () => void;
  testID?: string;
  bodyGap?: "none" | "xs" | "sm" | "md";
  children: ReactNode;
}

/** Collapsible row plus its expanded body. */
export const Disclosure = ({
  label,
  summary,
  highlighted,
  isOpen,
  onToggle,
  testID,
  bodyGap,
  children,
}: DisclosureProps) => (
  <>
    <DisclosureRow
      label={label}
      summary={summary}
      highlighted={highlighted}
      isOpen={isOpen}
      onPress={onToggle}
      testID={testID}
    />
    {isOpen ? <DisclosureBody gap={bodyGap}>{children}</DisclosureBody> : null}
  </>
);

const styles = StyleSheet.create({
  divider: {
    height: layout.hairline,
  },
  card: {
    borderWidth: layout.hairline,
    borderRadius: radius.lg,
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
    minHeight: layout.rowMin,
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
  section: {
    gap: spacing.sm,
  },
  disclosureRow: {
    flexDirection: "row",
    alignItems: "center",
    alignContent: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    minHeight: layout.rowMin,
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
