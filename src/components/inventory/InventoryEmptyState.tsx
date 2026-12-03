import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

const InventoryEmptyState: React.FC = () => {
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
    </View>
  );
};

export default InventoryEmptyState;
