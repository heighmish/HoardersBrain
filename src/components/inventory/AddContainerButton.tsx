import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable } from "react-native";

const ADD_CONTAINER_MIN_HEIGHT = 52; // Matches the add-item FAB height

const AddContainerButton: React.FC = () => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        router.push("/CreateStorageForm");
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        minHeight: ADD_CONTAINER_MIN_HEIGHT,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.lg,
        borderCurve: "continuous",
        borderWidth: 1.5,
        borderStyle: "dashed",
        borderColor: theme.colors.border,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
      testID="add-container-button"
    >
      <AntDesign name="plus" size={16} color={theme.colors.accent} />
      <ThemedText
        variant="subhead"
        style={{
          color: theme.colors.accent,
          fontWeight: "600",
          flexShrink: 1,
          textAlign: "center",
        }}
      >
        Add Container
      </ThemedText>
    </Pressable>
  );
};

export default AddContainerButton;
