import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

interface EmptyStateProps {
  message?: string;
  showIcon?: boolean;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  message = "No matching items",
  showIcon = true,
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
      {showIcon ? (
        <Ionicons
          name="search-outline"
          size={theme.layout.icon.lg}
          color={theme.colors.textMuted}
          accessible={false}
          importantForAccessibility="no"
        />
      ) : null}
      <ThemedText variant="subhead">{message}</ThemedText>
    </View>
  );
};

export default EmptyState;
