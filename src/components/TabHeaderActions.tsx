import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import IconButton from "@/components/Basic/IconButton";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";

interface CharacterSwitcherButtonProps {
  characterName: string;
  testID: string;
}

export const CharacterSwitcherButton: React.FC<
  CharacterSwitcherButtonProps
> = ({ characterName, testID }) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={characterName}
      accessibilityHint="Opens character switcher"
      testID={testID}
      onPress={() => {
        router.push("/ChangeCharacterSheet");
      }}
      style={({ pressed }) => [
        styles.switcher,
        { opacity: pressed ? theme.opacity.pressed : 1 },
      ]}
    >
      <ThemedText
        variant="headline"
        tone="accent"
        numberOfLines={1}
        // Cap Dynamic Type inside the fixed-height native nav bar to prevent vertical clipping.
        maxFontSizeMultiplier={1.35}
        style={styles.switcherLabel}
      >
        {characterName}
      </ThemedText>
      <AntDesign
        name="down"
        size={theme.layout.icon.xs}
        color={theme.colors.accent}
      />
    </Pressable>
  );
};

interface HeaderIconButtonProps {
  accessibilityLabel: string;
  testID: string;
  onPress: () => void;
  selected?: boolean;
  children: React.ReactNode;
}

/** Shared hit area and pressed feedback for icon-only tab-header actions. */
export const HeaderIconButton: React.FC<HeaderIconButtonProps> = ({
  accessibilityLabel,
  testID,
  onPress,
  selected,
  children,
}) => {
  const theme = useTheme();

  return (
    <IconButton
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
      selected={selected}
      style={[
        styles.iconButton,
        selected === true
          ? { backgroundColor: theme.colors.background }
          : undefined,
      ]}
    >
      {children}
    </IconButton>
  );
};

interface SettingsHeaderButtonProps {
  testID: string;
}

export const SettingsHeaderButton: React.FC<SettingsHeaderButtonProps> = ({
  testID,
}) => {
  const theme = useTheme();

  return (
    <HeaderIconButton
      accessibilityLabel="Settings"
      testID={testID}
      onPress={() => {
        router.push("/Settings");
      }}
    >
      <AntDesign name="setting" size={22} color={theme.colors.accent} />
    </HeaderIconButton>
  );
};

const styles = StyleSheet.create({
  switcher: {
    paddingLeft: spacing.sm,
    maxWidth: 220, // Keeps switcher clear of headerRight icons on narrow screens
    minHeight: layout.touchMin,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  switcherLabel: {
    flexShrink: 1,
  },
  iconButton: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderCurve: "continuous",
  },
});
