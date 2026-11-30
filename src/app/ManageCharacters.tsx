import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { renameCharacter, softDeleteCharacter } from "@/db/repositories";
import type { Character } from "@/db/schema";
import { useActiveCharacters } from "@/hooks/useActiveCharacters";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterContext } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { router } from "expo-router";
import { ReactNode, useMemo, useReducer, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ManagementMode = "none" | "renaming" | "deleting";

type ExpandedSelection =
  { kind: "default" } | { kind: "explicit"; characterId: number | null };

interface ManageUiState {
  expandedSelection: ExpandedSelection;
  mode: ManagementMode;
  renameInput: string;
  deleteConfirmText: string;
}

type ManageUiAction =
  | { type: "TOGGLE_CHARACTER"; characterId: number; isExpanded: boolean }
  | { type: "START_RENAME"; characterId: number; currentName: string }
  | { type: "SET_RENAME_INPUT"; value: string }
  | { type: "START_DELETE"; characterId: number }
  | { type: "SET_DELETE_CONFIRM"; value: string }
  | { type: "RESET_ACTION" }
  | { type: "AFTER_DELETE"; nextExpandedId: number | null };

const initialUiState: ManageUiState = {
  expandedSelection: { kind: "default" },
  mode: "none",
  renameInput: "",
  deleteConfirmText: "",
};

const manageUiReducer = (
  state: ManageUiState,
  action: ManageUiAction,
): ManageUiState => {
  switch (action.type) {
    case "TOGGLE_CHARACTER":
      return {
        expandedSelection: {
          kind: "explicit",
          characterId: action.isExpanded ? null : action.characterId,
        },
        mode: "none",
        renameInput: "",
        deleteConfirmText: "",
      };
    case "START_RENAME":
      return {
        expandedSelection: {
          kind: "explicit",
          characterId: action.characterId,
        },
        mode: "renaming",
        renameInput: action.currentName,
        deleteConfirmText: "",
      };
    case "SET_RENAME_INPUT":
      return { ...state, renameInput: action.value };
    case "START_DELETE":
      return {
        expandedSelection: {
          kind: "explicit",
          characterId: action.characterId,
        },
        mode: "deleting",
        renameInput: "",
        deleteConfirmText: "",
      };
    case "SET_DELETE_CONFIRM":
      return { ...state, deleteConfirmText: action.value };
    case "RESET_ACTION":
      return {
        ...state,
        mode: "none",
        renameInput: "",
        deleteConfirmText: "",
      };
    case "AFTER_DELETE":
      return {
        expandedSelection: {
          kind: "explicit",
          characterId: action.nextExpandedId,
        },
        mode: "none",
        renameInput: "",
        deleteConfirmText: "",
      };
  }
};

const ManageCharacters = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const characters = useActiveCharacters();
  const { state, selectCharacter, clearCharacter } = useCharacterContext();
  const [ui, dispatch] = useReducer(manageUiReducer, initialUiState);
  const renameAction = useAsyncAction();
  const deleteAction = useAsyncAction();
  const [leaving, setLeaving] = useState(false);

  const selectedCharacterId =
    state.status === "characterSelected" ? state.character.id : null;

  const expandedCharacterId = useMemo(() => {
    if (ui.expandedSelection.kind === "default") {
      return selectedCharacterId ?? characters.data[0]?.character_id ?? null;
    }

    const explicitId = ui.expandedSelection.characterId;
    if (explicitId === null) {
      return null;
    }

    return characters.data.some((item) => item.character_id === explicitId)
      ? explicitId
      : null;
  }, [ui.expandedSelection, selectedCharacterId, characters.data]);

  const busy = leaving || renameAction.submitting || deleteAction.submitting;

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/(tabs)");

  const saveRename = (target: Character) => {
    const trimmed = ui.renameInput.trim();
    if (trimmed.length === 0) {
      return;
    }

    Keyboard.dismiss();
    renameAction.run(async () => {
      await renameCharacter(db, target.character_id, trimmed);
      if (target.character_id === selectedCharacterId) {
        selectCharacter({ id: target.character_id, name: trimmed });
      }
      dispatch({ type: "RESET_ACTION" });
    }, "Failed to update character.");
  };

  const confirmDelete = (target: Character) => {
    if (ui.deleteConfirmText.trim() !== target.name.trim()) {
      return;
    }

    Keyboard.dismiss();
    deleteAction.run(async () => {
      const next = await softDeleteCharacter(db, target.character_id);

      if (next === undefined) {
        setLeaving(true);
        clearCharacter();
        router.replace("/");
        return;
      }

      const deletedSelected = target.character_id === selectedCharacterId;
      if (deletedSelected) {
        selectCharacter({ id: next.character_id, name: next.name });
      }
      dispatch({
        type: "AFTER_DELETE",
        nextExpandedId: deletedSelected
          ? next.character_id
          : selectedCharacterId,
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
        onAction={goBack}
      />
    );
  } else if (!characters.isReady) {
    content = <ScreenState kind="loading" />;
  } else if (characters.data.length === 0) {
    content = (
      <ScreenState
        kind="message"
        message="No characters"
        actionLabel="Back"
        onAction={goBack}
      />
    );
  } else {
    content = (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: theme.spacing.md,
            paddingBottom:
              theme.spacing.lg +
              (Platform.OS === "android" ? insets.bottom : 0),
            gap: theme.spacing.md,
          }}
        >
          <View style={{ gap: theme.spacing.xs }}>
            <SectionLabel label="Characters" />
            <DisclosureCard>
              {characters.data.map((item, index) => {
                const isSelected = item.character_id === selectedCharacterId;
                const isExpanded = item.character_id === expandedCharacterId;

                return (
                  <View key={item.character_id}>
                    {index > 0 ? <CardDivider /> : null}
                    <DisclosureRow
                      label={item.name}
                      summary={isSelected ? "Active" : ""}
                      highlighted={isSelected}
                      isOpen={isExpanded}
                      onPress={() => {
                        if (busy) {
                          return;
                        }
                        renameAction.clearError();
                        deleteAction.clearError();
                        dispatch({
                          type: "TOGGLE_CHARACTER",
                          characterId: item.character_id,
                          isExpanded,
                        });
                      }}
                      testID={`manage-character-row-${item.character_id}`}
                    />
                    {isExpanded ? (
                      <View
                        style={{
                          paddingHorizontal: theme.spacing.md,
                          paddingBottom: theme.spacing.md,
                          gap: theme.spacing.sm,
                        }}
                      >
                        {ui.mode === "none" && (
                          <View style={{ gap: theme.spacing.sm }}>
                            {!isSelected && (
                              <Button
                                title="Set Active"
                                variant="secondary"
                                fullWidth
                                testID="select-character-button"
                                disabled={busy}
                                onPress={() =>
                                  selectCharacter({
                                    id: item.character_id,
                                    name: item.name,
                                  })
                                }
                              />
                            )}
                            <Button
                              title="Rename Character"
                              variant="secondary"
                              fullWidth
                              testID="rename-character-button"
                              disabled={busy}
                              onPress={() => {
                                renameAction.clearError();
                                deleteAction.clearError();
                                dispatch({
                                  type: "START_RENAME",
                                  characterId: item.character_id,
                                  currentName: item.name,
                                });
                              }}
                            />
                            <Button
                              title="Delete Character"
                              variant="secondary"
                              fullWidth
                              style={{ borderColor: theme.colors.error }}
                              testID="delete-character-button"
                              disabled={busy}
                              onPress={() => {
                                renameAction.clearError();
                                deleteAction.clearError();
                                dispatch({
                                  type: "START_DELETE",
                                  characterId: item.character_id,
                                });
                              }}
                            />
                          </View>
                        )}

                        {ui.mode === "renaming" && (
                          <View style={{ gap: theme.spacing.sm }}>
                            <Input
                              value={ui.renameInput}
                              onChangeText={(value) =>
                                dispatch({
                                  type: "SET_RENAME_INPUT",
                                  value,
                                })
                              }
                              placeholder="Character Name"
                              testID="character-rename-input"
                            />
                            {renameAction.error !== null && (
                              <ThemedText
                                variant="caption"
                                style={{ color: theme.colors.error }}
                              >
                                {renameAction.error}
                              </ThemedText>
                            )}
                            <View
                              style={{
                                flexDirection: "row",
                                gap: theme.spacing.sm,
                              }}
                            >
                              <Button
                                title="Save"
                                testID="character-rename-save"
                                onPress={() => saveRename(item)}
                                loading={renameAction.submitting}
                                disabled={
                                  busy || ui.renameInput.trim().length === 0
                                }
                              />
                              <Button
                                title="Cancel"
                                variant="secondary"
                                testID="character-rename-cancel"
                                onPress={() => {
                                  renameAction.clearError();
                                  dispatch({ type: "RESET_ACTION" });
                                }}
                                disabled={busy}
                              />
                            </View>
                          </View>
                        )}

                        {ui.mode === "deleting" && (
                          <View style={{ gap: theme.spacing.sm }}>
                            <ThemedText variant="headline">
                              Delete character?
                            </ThemedText>
                            <ThemedText variant="subhead">
                              Type the character name to confirm.
                            </ThemedText>
                            <Input
                              value={ui.deleteConfirmText}
                              onChangeText={(value) =>
                                dispatch({
                                  type: "SET_DELETE_CONFIRM",
                                  value,
                                })
                              }
                              placeholder={item.name}
                              testID="character-delete-confirm-input"
                            />
                            {deleteAction.error !== null && (
                              <ThemedText
                                variant="caption"
                                style={{ color: theme.colors.error }}
                              >
                                {deleteAction.error}
                              </ThemedText>
                            )}
                            <Button
                              title="Confirm Delete"
                              testID="character-delete-confirm"
                              fullWidth
                              onPress={() => confirmDelete(item)}
                              loading={deleteAction.submitting}
                              disabled={
                                busy ||
                                ui.deleteConfirmText.trim() !== item.name.trim()
                              }
                            />
                            <Button
                              title="Cancel"
                              variant="secondary"
                              testID="character-delete-cancel"
                              fullWidth
                              onPress={() => {
                                deleteAction.clearError();
                                dispatch({ type: "RESET_ACTION" });
                              }}
                              disabled={busy}
                            />
                          </View>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </DisclosureCard>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Manage Characters" />
      {content}
    </View>
  );
};

export default ManageCharacters;
