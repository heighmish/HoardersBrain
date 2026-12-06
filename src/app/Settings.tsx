import { AntDesign } from "@expo/vector-icons";
import AppHeader from "@/components/Basic/AppHeader";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { spacing } from "@/constants/theme";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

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
    <ListRow
      title={label}
      accessibilityLabel={label}
      leading={
        <AntDesign
          name={icon}
          size={theme.layout.icon.md}
          color={theme.colors.accent}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
      }
      showChevron
      onPress={onPress}
      testID={testID}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Settings" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.section}>
          <SectionLabel label="Character customization" />
          <DisclosureCard>
            {linkRow(
              "dashboard",
              "Encumbrance & weight",
              "settings-encumbrance-row",
              () => router.push("/CharacterSettings"),
            )}
            <CardDivider />
            {linkRow("tag", "Tags", "settings-tags-row", () =>
              router.push("/TagSettings"),
            )}
            <CardDivider />
            {linkRow("wallet", "Currencies", "settings-currencies-row", () =>
              router.push("/CurrencySettings"),
            )}
          </DisclosureCard>
        </View>

        <View style={styles.section}>
          <SectionLabel label="App customization" />
          <DisclosureCard>
            {linkRow("skin", "Theme", "settings-theme-row", () =>
              router.push("/ThemeSettings"),
            )}
            <CardDivider />
            {linkRow("book", "Item Library", "settings-item-library-row", () =>
              router.push("/ItemLibrary"),
            )}
          </DisclosureCard>
        </View>

        <View style={styles.section}>
          <SectionLabel label="Character management" />
          <DisclosureCard>
            {linkRow("team", "Rename or delete", "manage-characters-row", () =>
              router.push("/ManageCharacters"),
            )}
          </DisclosureCard>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.xs,
  },
});

export default Settings;
