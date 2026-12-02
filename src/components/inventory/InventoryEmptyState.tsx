import Button from "@/components/Basic/Button";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

interface InventoryEmptyStateProps {
  onClearFilters: () => void;
}

const InventoryEmptyState: React.FC<InventoryEmptyStateProps> = ({
  onClearFilters,
}) => {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: "center",
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.xl,
      }}
    >
      <Ionicons
        name="search-outline"
        size={theme.layout.icon.lg}
        color={theme.colors.textMuted}
      />
      <ThemedText variant="subhead">No matching items</ThemedText>
      <Button
        title="Clear filters"
        variant="secondary"
        size="sm"
        onPress={onClearFilters}
        testID="inventory-clear-filters-button"
      />
    </View>
  );
};

export default InventoryEmptyState;
