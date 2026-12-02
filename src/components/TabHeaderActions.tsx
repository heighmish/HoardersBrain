import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable } from "react-native";
import ThemedText from "@/components/Basic/ThemedText";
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
      testID={testID}
      onPress={() => {
        router.push("/ChangeCharacterSheet");
      }}
      style={({ pressed }) => ({
        paddingLeft: theme.spacing.sm,
        maxWidth: 220, // Keeps switcher clear of headerRight icons on narrow screens
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.xs,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
    >
      <ThemedText
        variant="headline"
        numberOfLines={1}
        // Cap Dynamic Type inside the fixed-height native nav bar to prevent vertical clipping.
        maxFontSizeMultiplier={1.35}
        style={{ color: theme.colors.accent, flexShrink: 1 }}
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
  pressedOpacity?: number;
  children: React.ReactNode;
}

/** Shared hit area and pressed feedback for icon-only tab-header actions. */
export const HeaderIconButton: React.FC<HeaderIconButtonProps> = ({
  accessibilityLabel,
  testID,
  onPress,
  selected,
  pressedOpacity,
  children,
}) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: theme.spacing.sm,
        borderRadius: theme.radius.sm,
        backgroundColor: selected ? theme.colors.background : undefined,
        opacity: pressed ? (pressedOpacity ?? theme.opacity.pressed) : 1,
      })}
    >
      {children}
    </Pressable>
  );
};

interface SettingsHeaderButtonProps {
  testID: string;
  pressedOpacity?: number;
}

export const SettingsHeaderButton: React.FC<SettingsHeaderButtonProps> = ({
  testID,
  pressedOpacity,
}) => {
  const theme = useTheme();

  return (
    <HeaderIconButton
      accessibilityLabel="Settings"
      testID={testID}
      pressedOpacity={pressedOpacity}
      onPress={() => {
        router.push("/Settings");
      }}
    >
      <AntDesign name="setting" size={22} color={theme.colors.accent} />
    </HeaderIconButton>
  );
};
