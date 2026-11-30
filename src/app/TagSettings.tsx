import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { createTag, softDeleteTag } from "@/db/repositories/tags";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";

const TagSettings = () => {
  const theme = useTheme();
  const db = useDatabase();
  const character = useSelectedCharacter();
  const allTags = useCharacterTags(character.id);

  const [name, setName] = useState("");
  const [isGlobal, setIsGlobal] = useState(false);
  const [parentTagId, setParentTagId] = useState<number | null>(null);
  const [isUsable, setIsUsable] = useState(false);

  const createAction = useAsyncAction();
  const deleteAction = useAsyncAction();

  const tagById = useMemo(
    () => new Map(allTags.map((tag) => [tag.tag_id, tag])),
    [allTags],
  );

  const globalTags = allTags.filter((tag) => tag.character_id === null);
  const characterTags = allTags.filter((tag) => tag.character_id !== null);
  const parentCandidates = allTags.filter(
    (tag) =>
      tag.parent_tag_id === null && (!isGlobal || tag.character_id === null),
  );
  const effectiveParentId =
    parentTagId !== null &&
    parentCandidates.some((candidate) => candidate.tag_id === parentTagId)
      ? parentTagId
      : null;

  const handleCreate = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      return;
    }

    void createAction.run(async () => {
      await createTag(db, {
        character_id: isGlobal ? null : character.id,
        name: trimmed,
        parent_tag_id: effectiveParentId,
        is_usable: isUsable,
      });
      setName("");
      setParentTagId(null);
      setIsUsable(false);
    }, "Failed to create tag.");
  };

  const handleDelete = (tagId: number) => {
    void deleteAction.run(async () => {
      await softDeleteTag(db, tagId);
    }, "Failed to delete tag.");
  };

  const renderTagList = (tags: typeof allTags) => (
    <DisclosureCard>
      {tags.map((tag, index) => {
        const parent =
          tag.parent_tag_id === null
            ? undefined
            : tagById.get(tag.parent_tag_id);
        return (
          <View key={tag.tag_id}>
            {index > 0 ? <CardDivider /> : null}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                gap: theme.spacing.sm,
              }}
            >
              <View style={{ flex: 1, gap: theme.spacing.xs }}>
                <ThemedText variant="body">{tag.name}</ThemedText>
                {parent !== undefined ? (
                  <ThemedText variant="caption">
                    Under {parent.name}
                  </ThemedText>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${tag.name}`}
                disabled={deleteAction.submitting}
                onPress={() => handleDelete(tag.tag_id)}
                style={({ pressed }) => ({
                  padding: theme.spacing.sm,
                  opacity: pressed ? 0.6 : 1,
                })}
                testID={`delete-tag-${tag.tag_id}`}
              >
                <AntDesign
                  name="close"
                  size={16}
                  color={theme.colors.textMuted}
                />
              </Pressable>
            </View>
          </View>
        );
      })}
    </DisclosureCard>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Tags" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: theme.spacing.md,
            gap: theme.spacing.lg,
          }}
        >
          <View style={{ gap: theme.spacing.sm }}>
            <SectionLabel label="New tag" />
            <Input
              placeholder="Tag name"
              value={name}
              onChangeText={setName}
              testID="tag-settings-name-input"
            />

            <DisclosureCard>
              <SwitchRow
                label="Global tag"
                description="Available across all characters"
                value={isGlobal}
                onValueChange={setIsGlobal}
                paddingHorizontal={theme.spacing.md}
                paddingVertical={theme.spacing.md}
                switchTestID="tag-global-toggle"
              />

              <CardDivider />

              <SwitchRow
                label="Usable"
                description="Items with this tag can be consumed"
                value={isUsable}
                onValueChange={setIsUsable}
                paddingHorizontal={theme.spacing.md}
                paddingVertical={theme.spacing.md}
                switchTestID="tag-usable-toggle"
              />
            </DisclosureCard>

            {parentCandidates.length > 0 ? (
              <View style={{ gap: theme.spacing.xs }}>
                <ThemedText variant="caption">
                  Parent category (optional)
                </ThemedText>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: theme.spacing.xs,
                  }}
                >
                  {parentCandidates.map((candidate) => {
                    const selected = effectiveParentId === candidate.tag_id;
                    return (
                      <BadgeChip
                        key={`parent-${candidate.tag_id}`}
                        label={candidate.name}
                        onPress={() =>
                          setParentTagId(selected ? null : candidate.tag_id)
                        }
                        selected={selected}
                        color={
                          selected ? theme.colors.accent : theme.colors.border
                        }
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            {createAction.error !== null ? (
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.error }}
              >
                {createAction.error}
              </ThemedText>
            ) : null}

            <Button
              title="Add Tag"
              onPress={handleCreate}
              loading={createAction.submitting}
              disabled={createAction.submitting || name.trim().length === 0}
              testID="tag-settings-add-button"
              fullWidth
            />
          </View>

          {globalTags.length > 0 ? (
            <View style={{ gap: theme.spacing.xs }}>
              <SectionLabel label="Global tags" />
              {renderTagList(globalTags)}
            </View>
          ) : null}

          <View style={{ gap: theme.spacing.xs }}>
            <SectionLabel label="Active character tags" />
            {characterTags.length === 0 ? (
              <ThemedText variant="subhead">No character tags</ThemedText>
            ) : (
              renderTagList(characterTags)
            )}
          </View>

          {deleteAction.error !== null ? (
            <ThemedText variant="caption" style={{ color: theme.colors.error }}>
              {deleteAction.error}
            </ThemedText>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default TagSettings;
