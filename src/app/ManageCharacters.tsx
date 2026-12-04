import AppHeader from "@/components/Basic/AppHeader";
import {
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import ScreenState from "@/components/Basic/ScreenState";
import CharacterManageRow from "@/components/characters/CharacterManageRow";
import { useDatabase } from "@/db/DatabaseProvider";
import { renameCharacter, softDeleteCharacter } from "@/db/repositories";
import type { Character } from "@/db/schema";
import { useActiveCharacters } from "@/hooks/useActiveCharacters";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { spacing } from "@/constants/theme";
import { returnToInventory } from "@/utils/navigation";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ExpandedSelection =
  { kind: "default" } | { kind: "explicit"; characterId: number | null };

const ManageCharacters = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const characters = useActiveCharacters();
  const { state, selectCharacter, clearCharacter } = useCharacterContext();
  const [expandedSelection, setExpandedSelection] = useState<ExpandedSelection>(
    { kind: "default" },
  );
  const action = useAsyncAction();

  const selectedCharacterId =
    state.status === "characterSelected" ? state.character.id : null;

  let expandedCharacterId: number | null;
  if (expandedSelection.kind === "default") {
    expandedCharacterId =
      selectedCharacterId ?? characters.data[0]?.character_id ?? null;
  } else if (expandedSelection.characterId === null) {
    expandedCharacterId = null;
  } else {
    const explicitId = expandedSelection.characterId;
    expandedCharacterId = characters.data.some(
      (item) => item.character_id === explicitId,
    )
      ? explicitId
      : null;
  }

  const busy = action.submitting;

  const saveRename = (
    target: Character,
    nextName: string,
    onSuccess: () => void,
  ) => {
    const trimmed = nextName.trim();
    if (trimmed.length === 0 || trimmed === target.name.trim()) {
      return;
    }

    Keyboard.dismiss();
    action.run(async () => {
      await renameCharacter(db, target.character_id, trimmed);
      if (target.character_id === selectedCharacterId) {
        selectCharacter({ id: target.character_id, name: trimmed });
      }
      onSuccess();
    }, "Failed to update character.");
  };

  const confirmDelete = (target: Character) => {
    Keyboard.dismiss();
    action.run(async () => {
      const next = await softDeleteCharacter(db, target.character_id);

      if (next === undefined) {
        clearCharacter();
        router.replace("/");
        return "exit";
      }

      const deletedSelected = target.character_id === selectedCharacterId;
      if (deletedSelected) {
        selectCharacter({ id: next.character_id, name: next.name });
      }
      setExpandedSelection({
        kind: "explicit",
        characterId: deletedSelected ? next.character_id : selectedCharacterId,
      });
    }, "Failed to update character.");
  };

  let content: ReactNode;

  if (characters.error !== undefined) {
    content = (
      <ScreenState
        kind="message"
        message="Failed to load characters"
        actionLabel="Back"
        onAction={returnToInventory}
      />
    );
  } else if (action.isExiting) {
    content = null;
  } else if (!characters.isReady) {
    content = <ScreenState kind="loading" />;
  } else if (characters.data.length === 0) {
    content = (
      <ScreenState
        kind="message"
        message="No characters"
        actionLabel="Back"
        onAction={returnToInventory}
      />
    );
  } else {
    content = (
      <KeyboardAwareScrollView
        style={styles.flex}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              theme.spacing.lg +
              (Platform.OS === "android" ? insets.bottom : 0),
          },
        ]}
      >
        <View style={styles.section}>
          <SectionLabel label="Characters" />
          <DisclosureCard>
            {characters.data.map((item, index) => {
              const isSelected = item.character_id === selectedCharacterId;
              const isExpanded = item.character_id === expandedCharacterId;

              return (
                <CharacterManageRow
                  key={item.character_id}
                  character={item}
                  index={index}
                  isSelected={isSelected}
                  isExpanded={isExpanded}
                  busy={busy}
                  actionError={action.error}
                  actionSubmitting={action.submitting}
                  onToggle={() => {
                    if (busy) {
                      return;
                    }
                    action.clearError();
                    setExpandedSelection({
                      kind: "explicit",
                      characterId: isExpanded ? null : item.character_id,
                    });
                  }}
                  onSelect={() =>
                    selectCharacter({
                      id: item.character_id,
                      name: item.name,
                    })
                  }
                  onClearError={action.clearError}
                  onRename={(nextName, onSuccess) =>
                    saveRename(item, nextName, onSuccess)
                  }
                  onDelete={() => confirmDelete(item)}
                />
              );
            })}
          </DisclosureCard>
        </View>
      </KeyboardAwareScrollView>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Manage Characters" />
      {content}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  section: {
    gap: spacing.xs,
  },
});

export default ManageCharacters;
