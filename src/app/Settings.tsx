import { AntDesign } from "@expo/vector-icons";
import AppHeader from "@/components/Basic/AppHeader";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import ThemedText from "@/components/Basic/ThemedText";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { ComponentProps } from "react";

const Settings = () => {
  const theme = useTheme();
  const { state } = useCharacterContext();

  if (state.status !== "characterSelected") {
    return null;
  }

  const linkRow = (
    icon: ComponentProps<typeof AntDesign>["name"],
    label: string,
    testID: string,
    onPress: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        paddingVertical: theme.spacing.md,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AntDesign name={icon} size={22} color={theme.colors.accent} />
      <ThemedText variant="body" style={{ flex: 1 }}>
        {label}
      </ThemedText>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Settings" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.lg,
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Character customization" />
          {linkRow(
            "dashboard",
            "Encumbrance & weight",
            "settings-encumbrance-row",
            () => router.push("/CharacterSettings"),
          )}
          {linkRow("tag", "Tags", "settings-tags-row", () =>
            router.push("/TagSettings"),
          )}
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="App customization" />
          {linkRow("skin", "Theme", "settings-theme-row", () =>
            router.push("/ThemeSettings"),
          )}
          {linkRow("book", "Item Library", "settings-item-library-row", () =>
            router.push("/ItemLibrary"),
          )}
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Character management" />
          {linkRow("team", "Rename or delete", "manage-characters-row", () =>
            router.push("/ManageCharacters"),
          )}
        </View>
      </ScrollView>
    </View>
  );
};

export default Settings;
