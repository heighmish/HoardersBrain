import Button from "@/components/Basic/Button";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { softDeleteStorageContainer } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useContainer } from "@/hooks/useContainer";
import { useTheme } from "@/stores/ThemeContext";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ContainerMenuSheet = () => {
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  const parsed = parseIdParam(storageId);

  if (parsed === null) {
    return null;
  }

  return <SheetContent storageId={parsed} />;
};

type MenuStep =
  { kind: "menu" } | { kind: "confirmingDelete"; confirmText: string };

const SheetContent = ({ storageId }: { storageId: number }) => {
  const theme = useTheme();
  const db = useDatabase();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<MenuStep>({ kind: "menu" });
  const { submitting, error, run, clearError } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const sheetContainerStyle = {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    paddingBottom: insets.bottom + theme.spacing.lg,
  };
  const sheetStackStyle = { ...sheetContainerStyle, gap: theme.spacing.md };
  const sheetMenuStyle = { ...sheetContainerStyle, gap: theme.spacing.xs };

  const storage = useContainer(storageId);

  if (storage.status === "error") {
    return (
      <View style={sheetStackStyle}>
        <ThemedText variant="body">Failed to load storage container</ThemedText>
        <Button
          title="Close"
          variant="secondary"
          onPress={() => router.dismiss()}
          testID="container-menu-close-button"
        />
      </View>
    );
  }

  if (storage.status !== "ready") {
    return null;
  }

  const container = storage.data;
  const confirmText = step.kind === "confirmingDelete" ? step.confirmText : "";
  const confirmMatches = confirmText.trim() === container.name.trim();

  const closeSheet = () => {
    router.dismiss();
  };

  const deleteContainer = () => {
    if (!confirmMatches) {
      return;
    }

    run(async () => {
      await softDeleteStorageContainer(db, container.storage_location_id);
      closeSheet();
    }, "Failed to delete container.");
  };

  const menuRow = (
    label: string,
    onPress: () => void,
    testID: string,
    destructive?: boolean,
  ) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        paddingVertical: theme.spacing.md,
        opacity: pressed ? 0.6 : 1,
      })}
      testID={testID}
    >
      <ThemedText
        variant="body"
        style={{ color: destructive ? theme.colors.error : theme.colors.text }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );

  if (step.kind === "confirmingDelete") {
    return (
      <View style={sheetStackStyle}>
        <ThemedText variant="headline">Delete container?</ThemedText>
        <ThemedText variant="subhead">
          Type the container name to confirm.
        </ThemedText>
        <Input
          value={step.confirmText}
          onChangeText={(confirmText) =>
            setStep({ kind: "confirmingDelete", confirmText })
          }
          placeholder={container.name}
          testID="delete-confirm-input"
        />
        {error !== null && (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {error}
          </ThemedText>
        )}
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={() => {
              clearError();
              setStep({ kind: "menu" });
            }}
            testID="delete-cancel-button"
            disabled={submitting}
          />
          <Button
            title="Delete"
            onPress={deleteContainer}
            testID="delete-confirm-button"
            loading={submitting}
            disabled={submitting || !confirmMatches}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={sheetMenuStyle}>
      <ThemedText variant="headline">{container.name}</ThemedText>
      {menuRow(
        "Edit",
        () => {
          closeSheet();
          router.push({
            pathname: "/CreateStorageForm",
            params: {
              storageId: container.storage_location_id,
            },
          });
        },
        `container-edit-action-${container.storage_location_id}`,
      )}
      {menuRow(
        "Delete",
        () => setStep({ kind: "confirmingDelete", confirmText: "" }),
        `container-delete-action-${container.storage_location_id}`,
        true,
      )}
    </View>
  );
};

export default ContainerMenuSheet;
