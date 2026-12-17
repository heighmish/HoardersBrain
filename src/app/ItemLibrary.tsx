import Button from "@/components/Basic/Button";
import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import Input from "@/components/Basic/Input";
import { Page } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import LibraryTemplateRow from "@/components/LibraryTemplateRow";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { filterItemTemplates } from "@/utils/itemTemplates";
import { openTemplateEditor } from "@/utils/navigation";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import { ScrollView } from "react-native";

const ItemLibrary = () => {
  const theme = useTheme();
  const templates = useItemTemplates();
  const { state } = useCharacterContext();
  const characterId =
    state.status === "characterSelected" ? state.character.id : null;
  const rarities = useCharacterRarities(characterId);
  const [query, setQuery] = useState("");

  let content: ReactNode;

  if (templates.error !== undefined) {
    content = (
      <ScreenState
        kind="message"
        message="Failed to load templates"
        actionLabel="Back"
        onAction={() => router.back()}
      />
    );
  } else if (!templates.isReady) {
    content = <ScreenState kind="loading" />;
  } else {
    const filtered = filterItemTemplates(templates.data, query);

    content = (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <Input
          placeholder="Search library"
          value={query}
          onChangeText={setQuery}
          testID="library-search-input"
        />
        {templates.data.length === 0 ? (
          <EmptyState message="No templates" showIcon={false} />
        ) : filtered.length === 0 ? (
          <EmptyState message="No matching templates" />
        ) : (
          <DisclosureCard divided>
            {filtered.map((template) => (
              <LibraryTemplateRow
                key={template.template_id}
                template={template}
                rarityByLowerName={rarities.byLowerName}
                showChevron
                testID={`library-template-row-${template.template_id}`}
                onPress={() => openTemplateEditor(template.template_id)}
              />
            ))}
          </DisclosureCard>
        )}
      </ScrollView>
    );
  }

  return (
    <Page
      title="Item Library"
      rightAction={
        <Button
          title="New"
          size="sm"
          testID="new-template-button"
          onPress={() => openTemplateEditor()}
        />
      }
    >
      {content}
    </Page>
  );
};

export default ItemLibrary;
