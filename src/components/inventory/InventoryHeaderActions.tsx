import {
  HeaderIconButton,
  SettingsHeaderButton,
} from "@/components/TabHeaderActions";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { View } from "react-native";

const InventoryHeaderActions: React.FC = () => {
  const theme = useTheme();
  const { prefs, togglePref } = useInventoryDisplay();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.xs,
      }}
    >
      <HeaderIconButton
        accessibilityLabel="Inventory display options"
        testID="inventory-display-button"
        pressedOpacity={0.6}
        onPress={() => {
          router.push("/InventoryDisplaySheet");
        }}
      >
        <Ionicons
          name="options-outline"
          size={22}
          color={theme.colors.accent}
        />
      </HeaderIconButton>
      <HeaderIconButton
        accessibilityLabel={
          prefs.flatView ? "Group by container" : "Show flat list"
        }
        selected={prefs.flatView}
        testID="inventory-view-mode-button"
        onPress={() => togglePref("flatView")}
      >
        <Ionicons
          name={prefs.flatView ? "list" : "list-outline"}
          size={22}
          color={theme.colors.accent}
        />
      </HeaderIconButton>
      <SettingsHeaderButton testID="settings-button" pressedOpacity={0.6} />
    </View>
  );
};

export default InventoryHeaderActions;
