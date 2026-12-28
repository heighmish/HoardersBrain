import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";

const AddContainerButton: React.FC = () => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        router.push("/CreateStorageForm");
      }}
      style={({ pressed }) => [
        styles.button,
        {
          borderColor: theme.colors.borderControl,
          opacity: pressed ? theme.opacity.pressed : 1,
        },
      ]}
      testID="add-container-button"
    >
      <AntDesign name="plus" size={16} color={theme.colors.accent} />
      <ThemedText
        variant="subhead"
        tone="accent"
        emphasis="semibold"
        style={styles.label}
      >
        Add Container
      </ThemedText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: layout.rowMin,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: layout.hairline,
    borderStyle: "dashed",
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
  },
});

export default AddContainerButton;
