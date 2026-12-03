import { AntDesign } from "@expo/vector-icons";
import { ReactNode } from "react";
import { Pressable, Switch, View } from "react-native";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";

export const SectionLabel = ({ label }: { label: string }) => (
  <ThemedText
    variant="caption"
    style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
  >
    {label}
  </ThemedText>
);

export const CardDivider = () => {
  const theme = useTheme();

  return (
    <View
      style={{
        height: theme.layout.hairline,
        backgroundColor: theme.colors.border,
      }}
    />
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
      style={{
        backgroundColor: theme.colors[background],
        borderColor: theme.colors.border,
        borderWidth: theme.layout.hairline,
        borderRadius: theme.radius.md,
        borderCurve: "continuous",
        overflow: "hidden",
      }}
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
}: DisclosureBodyProps) => {
  const theme = useTheme();

  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.md,
        gap: gap === "none" ? undefined : theme.spacing[gap],
      }}
    >
      {children}
    </View>
  );
};

interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID?: string;
  switchTestID?: string;
  switchAccessible?: boolean;
  paddingHorizontal?: number;
  paddingVertical?: number;
}

/**
 * Label + description row with a trailing Switch. The row itself is the
 * accessible switch control so the whole row is a single VoiceOver target.
 */
export const SwitchRow = ({
  label,
  description,
  value,
  onValueChange,
  testID,
  switchTestID,
  switchAccessible,
  paddingHorizontal,
  paddingVertical,
}: SwitchRowProps) => {
  const theme = useTheme();

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: theme.spacing.md,
        paddingHorizontal: paddingHorizontal ?? theme.spacing.md,
        paddingVertical: paddingVertical ?? theme.spacing.sm,
        minHeight: theme.layout.touchMin,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
    >
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <ThemedText variant="body">{label}</ThemedText>
        {description !== undefined ? (
          <ThemedText variant="caption">{description}</ThemedText>
        ) : null}
      </View>
      <Switch
        accessible={switchAccessible}
        value={value}
        onValueChange={onValueChange}
        trackColor={{
          false: theme.colors.border,
          true: theme.colors.accent,
        }}
        testID={switchTestID}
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
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: theme.layout.touchMin,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        gap: theme.spacing.sm,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
    >
      <ThemedText variant="body" style={{ flexShrink: 1 }}>
        {label}
      </ThemedText>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
          flexShrink: 1,
        }}
      >
        <ThemedText
          variant="subhead"
          numberOfLines={1}
          style={{
            color: highlighted ? theme.colors.accent : theme.colors.textMuted,
            flexShrink: 1,
          }}
        >
          {summary}
        </ThemedText>
        <AntDesign
          name={isOpen ? "up" : "down"}
          size={theme.layout.icon.xs}
          color={theme.colors.textMuted}
        />
      </View>
    </Pressable>
  );
};

export interface CardActionRowProps {
  label: string;
  trailingLabel?: string;
  tone?: "default" | "accent" | "destructive";
  trailingTone?: "muted" | "accent";
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
  accessibilityLabel?: string;
}

/** Single tappable row inside a `DisclosureCard`, matching `DisclosureRow`. */
export const CardActionRow = ({
  label,
  trailingLabel,
  tone = "default",
  trailingTone = "muted",
  disabled = false,
  onPress,
  testID,
  accessibilityLabel,
}: CardActionRowProps) => {
  const theme = useTheme();
  const labelColor =
    tone === "accent"
      ? theme.colors.accent
      : tone === "destructive"
        ? theme.colors.error
        : theme.colors.text;
  const trailingColor =
    trailingTone === "accent" ? theme.colors.accent : theme.colors.textMuted;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: theme.layout.touchMin,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: theme.spacing.sm,
        opacity: disabled
          ? theme.opacity.disabled
          : pressed
            ? theme.opacity.pressed
            : 1,
      })}
    >
      <ThemedText variant="body" style={{ color: labelColor, flexShrink: 1 }}>
        {label}
      </ThemedText>
      {trailingLabel !== undefined ? (
        <ThemedText
          variant="subhead"
          numberOfLines={1}
          style={{ color: trailingColor, flexShrink: 1 }}
        >
          {trailingLabel}
        </ThemedText>
      ) : null}
    </Pressable>
  );
};
