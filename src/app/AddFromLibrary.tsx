import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import FormFooter from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import LibraryTemplateRow from "@/components/LibraryTemplateRow";
import { useDatabase } from "@/db/DatabaseProvider";
import { quickAddTemplateToContainer } from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { filterItemTemplates, findTemplateByName } from "@/utils/itemTemplates";
import { dismissToInventory } from "@/utils/navigation";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

const AddFromLibrary = () => {
  const character = useSelectedCharacter();
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();

  return (
    <AddFromLibraryBody
      key={character.id}
      characterId={character.id}
      storageId={parseIdParam(storageId) ?? undefined}
    />
  );
};

interface AddFromLibraryBodyProps {
  characterId: number;
  storageId?: number;
}

const AddFromLibraryBody = ({
  characterId,
  storageId,
}: AddFromLibraryBodyProps) => {
  const theme = useTheme();
  const db = useDatabase();

  const templates = useItemTemplates();
  const containerList = useCharacterContainers(characterId).data;
  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready" ? characterQuery.data.weight_tracking : true;

  const [query, setQuery] = useState("");
  const [selectedContainerId, setSelectedContainerId] = useState<number | null>(
    storageId ?? null,
  );
  const [addedCounts, setAddedCounts] = useState<Record<number, number>>({});
  const [status, setStatus] = useState<string | null>(null);
  const action = useAsyncAction();

  const fallbackContainer =
    containerList.find((entry) => entry.carrying) ?? containerList[0];
  const validSelectedContainerId =
    selectedContainerId !== null &&
    containerList.some(
      (entry) => entry.storage_location_id === selectedContainerId,
    )
      ? selectedContainerId
      : null;
  const containerId =
    validSelectedContainerId ?? fallbackContainer?.storage_location_id ?? null;

  const busy = action.submitting;
  const totalAdded = Object.values(addedCounts).reduce(
    (total, count) => total + count,
    0,
  );

  const trimmedQuery = query.trim();
  const hasExactMatch =
    findTemplateByName(templates.data, trimmedQuery) !== undefined;
  const showCreateRow = trimmedQuery.length > 0 && !hasExactMatch;
  const filteredTemplates = filterItemTemplates(templates.data, query);

  const storageParam = containerId !== null ? String(containerId) : undefined;

  const openCustom = () => {
    router.push({
      pathname: "/CreateItemForm",
      params: {
        storageId: storageParam,
        initialName: trimmedQuery.length > 0 ? trimmedQuery : undefined,
      },
    });
  };

  const createWithName = (name: string) => {
    router.push({
      pathname: "/CreateItemForm",
      params: { initialName: name, storageId: storageParam },
    });
  };

  const openTemplate = (template: ItemTemplate) => {
    router.push({
      pathname: "/CreateItemForm",
      params: {
        templateId: String(template.template_id),
        storageId: storageParam,
      },
    });
  };

  const handleQuickAdd = (template: ItemTemplate) => {
    if (containerId === null) {
      return;
    }

    void action.run(async () => {
      const result = await quickAddTemplateToContainer(db, {
        templateId: template.template_id,
        characterId,
        storageLocationId: containerId,
        weightTracking,
      });
      setAddedCounts((prev) => ({
        ...prev,
        [template.template_id]: (prev[template.template_id] ?? 0) + 1,
      }));
      setStatus(
        result.stacked
          ? `Added ${template.name} (+1)`
          : `Added ${template.name}`,
      );
    }, "Failed to add item.");
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader
        title="Add item"
        rightAction={
          <Button
            title="Custom"
            variant="secondary"
            size="sm"
            testID="add-custom-item-button"
            onPress={openCustom}
          />
        }
      />
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <Input
          placeholder="Search library or type name"
          testID="add-library-search-input"
          value={query}
          onChangeText={setQuery}
        />

        {containerList.length > 0 ? (
          <View style={{ gap: theme.spacing.xs }}>
            <SectionLabel label="Container" />
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: theme.spacing.xs,
              }}
            >
              {containerList.map((container) => (
                <BadgeChip
                  key={`library-dest-container-${container.storage_location_id}`}
                  label={container.name}
                  onPress={() =>
                    setSelectedContainerId(container.storage_location_id)
                  }
                  selected={containerId === container.storage_location_id}
                  testID={`library-dest-container-${container.storage_location_id}`}
                />
              ))}
            </View>
          </View>
        ) : null}

        {templates.isReady && templates.data.length === 0 ? (
          <View style={{ gap: theme.spacing.sm }}>
            <ThemedText variant="subhead">No templates</ThemedText>
            <Button
              title="Create custom item"
              testID="library-create-custom-button"
              onPress={openCustom}
              fullWidth
            />
          </View>
        ) : showCreateRow || filteredTemplates.length > 0 ? (
          <DisclosureCard>
            {showCreateRow ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  testID="library-create-query-row"
                  onPress={() => createWithName(trimmedQuery)}
                  style={({ pressed }) => ({
                    minHeight: theme.layout.touchMin,
                    justifyContent: "center",
                    paddingHorizontal: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                    opacity: pressed ? theme.opacity.pressed : 1,
                  })}
                >
                  <ThemedText
                    variant="body"
                    style={{
                      color: theme.colors.accent,
                      fontWeight: "600",
                    }}
                  >
                    {`+ Create "${trimmedQuery}"`}
                  </ThemedText>
                </Pressable>
                {filteredTemplates.length > 0 ? <CardDivider /> : null}
              </>
            ) : null}
            {filteredTemplates.map((template, index) => (
              <Fragment key={template.template_id}>
                {index > 0 ? <CardDivider /> : null}
                <LibraryTemplateRow
                  template={template}
                  showWeight={weightTracking}
                  testID={`library-pick-template-${template.template_id}`}
                  onPress={() => openTemplate(template)}
                  trailing={
                    <RowActionPill
                      label={
                        (addedCounts[template.template_id] ?? 0) > 0
                          ? `+${addedCounts[template.template_id]}`
                          : "+"
                      }
                      tabularNums
                      disabled={busy || containerId === null}
                      accessibilityLabel={
                        (addedCounts[template.template_id] ?? 0) > 0
                          ? `Quick add ${template.name}, ${addedCounts[template.template_id]} added`
                          : `Quick add ${template.name}`
                      }
                      testID={`library-quick-add-${template.template_id}`}
                      onPress={() => handleQuickAdd(template)}
                    />
                  }
                />
              </Fragment>
            ))}
          </DisclosureCard>
        ) : null}

        {action.error !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {action.error}
          </ThemedText>
        ) : null}
      </ScrollView>
      {totalAdded > 0 ? (
        <FormFooter>
          <View style={{ gap: theme.spacing.sm }}>
            {status !== null ? (
              <ThemedText variant="caption">{status}</ThemedText>
            ) : null}
            <Button
              title="Done"
              testID="library-done-button"
              onPress={dismissToInventory}
              fullWidth
            />
          </View>
        </FormFooter>
      ) : null}
    </View>
  );
};

export default AddFromLibrary;
