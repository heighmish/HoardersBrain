import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ListRow from "@/components/Basic/ListRow";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { layout, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { createTag, softDeleteTag } from "@/db/repositories/tags";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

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

  const tagById = new Map(allTags.map((tag) => [tag.tag_id, tag]));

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
            <ListRow
              title={tag.name}
              subtitle={
                parent !== undefined ? `Under ${parent.name}` : undefined
              }
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${tag.name}`}
                  accessibilityState={{ disabled: deleteAction.submitting }}
                  disabled={deleteAction.submitting}
                  onPress={() => handleDelete(tag.tag_id)}
                  style={({ pressed }) => [
                    styles.deleteButton,
                    {
                      opacity: deleteAction.submitting
                        ? theme.opacity.disabled
                        : pressed
                          ? theme.opacity.pressed
                          : 1,
                    },
                  ]}
                  testID={`delete-tag-${tag.tag_id}`}
                >
                  <AntDesign
                    name="close"
                    size={theme.layout.icon.md}
                    color={theme.colors.textMuted}
                  />
                </Pressable>
              }
            />
          </View>
        );
      })}
    </DisclosureCard>
  );

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Tags" />
      <KeyboardAwareScrollView
        style={styles.flex}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.section}>
          <SectionLabel label="New tag" />
          <Input
            placeholder="Tag name"
            value={name}
            onChangeText={setName}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            testID="tag-settings-name-input"
          />

          <DisclosureCard>
            <SwitchRow
              label="Global tag"
              description="Available across all characters"
              value={isGlobal}
              onValueChange={setIsGlobal}
              switchTestID="tag-global-toggle"
            />

            <CardDivider />

            <SwitchRow
              label="Usable"
              description="Items with this tag can be consumed"
              value={isUsable}
              onValueChange={setIsUsable}
              switchTestID="tag-usable-toggle"
            />
          </DisclosureCard>

          {parentCandidates.length > 0 ? (
            <View style={styles.sectionTight}>
              <ThemedText variant="caption">
                Parent category (optional)
              </ThemedText>
              <ChipGroup>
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
                    />
                  );
                })}
              </ChipGroup>
            </View>
          ) : null}

          <InlineError message={createAction.error} />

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
          <View style={styles.sectionTight}>
            <SectionLabel label="Global tags" />
            {renderTagList(globalTags)}
          </View>
        ) : null}

        <View style={styles.sectionTight}>
          <SectionLabel label="Active character tags" />
          {characterTags.length === 0 ? (
            <ThemedText variant="subhead">No character tags</ThemedText>
          ) : (
            renderTagList(characterTags)
          )}
        </View>

        <InlineError message={deleteAction.error} />
      </KeyboardAwareScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTight: {
    gap: spacing.xs,
  },
  deleteButton: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default TagSettings;
