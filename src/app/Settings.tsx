import { AntDesign } from "@expo/vector-icons";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { router } from "expo-router";
import type { ComponentProps } from "react";

const Settings = () => {
  const theme = useTheme();
  const { state } = useCharacterContext();

  // Settings stays mounted under the stack after the last character is deleted.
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
    <Page title="Settings">
      <PageScroll gap="lg">
        <Section label="Character customization" gap="xs">
          <DisclosureCard divided>
            {linkRow(
              "dashboard",
              "Encumbrance & weight",
              "settings-encumbrance-row",
              () => router.push("/CharacterSettings"),
            )}
            {linkRow("tag", "Tags", "settings-tags-row", () =>
              router.push("/TagSettings"),
            )}
            {linkRow("sliders", "Attributes", "settings-attributes-row", () =>
              router.push("/AttributeSettings"),
            )}
            {linkRow("wallet", "Currencies", "settings-currencies-row", () =>
              router.push("/CurrencySettings"),
            )}
          </DisclosureCard>
        </Section>

        <Section label="App customization" gap="xs">
          <DisclosureCard divided>
            {linkRow("skin", "Theme", "settings-theme-row", () =>
              router.push("/ThemeSettings"),
            )}
            {linkRow("book", "Item Library", "settings-item-library-row", () =>
              router.push("/ItemLibrary"),
            )}
          </DisclosureCard>
        </Section>

        <Section label="Character management" gap="xs">
          <DisclosureCard divided>
            {linkRow("team", "Rename or delete", "manage-characters-row", () =>
              router.push("/ManageCharacters"),
            )}
          </DisclosureCard>
        </Section>
      </PageScroll>
    </Page>
  );
};

export default Settings;
