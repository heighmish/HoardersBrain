import { BadgeChip } from "@/components/Basic/Badge";
import ThemedText from "@/components/Basic/ThemedText";
import type { Storage } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import { View } from "react-native";

/**
 * Keeps a selected container only when it still exists for the character,
 * otherwise falls back to the carrying container or the first one.
 */
export const resolveSelectedContainerId = (
  containers: readonly Storage[],
  selectedId: number | null,
): number | null => {
  if (
    selectedId !== null &&
    containers.some((container) => container.storage_location_id === selectedId)
  ) {
    return selectedId;
  }
  const fallback =
    containers.find((container) => container.carrying) ?? containers[0];
  return fallback?.storage_location_id ?? null;
};

interface ContainerChipPickerProps {
  containers: readonly Storage[];
  selectedId: number | null;
  onSelect: (containerId: number) => void;
  testIdPrefix?: string;
  emptyLabel?: string;
}

export const ContainerChipPicker = ({
  containers,
  selectedId,
  onSelect,
  testIdPrefix,
  emptyLabel = "No containers",
}: ContainerChipPickerProps) => {
  const theme = useTheme();

  if (containers.length === 0) {
    return <ThemedText variant="subhead">{emptyLabel}</ThemedText>;
  }

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing.xs,
      }}
    >
      {containers.map((container) => (
        <BadgeChip
          key={`container-chip-${container.storage_location_id}`}
          label={container.name}
          onPress={() => onSelect(container.storage_location_id)}
          selected={container.storage_location_id === selectedId}
          testID={
            testIdPrefix
              ? `${testIdPrefix}-${container.storage_location_id}`
              : undefined
          }
        />
      ))}
    </View>
  );
};
