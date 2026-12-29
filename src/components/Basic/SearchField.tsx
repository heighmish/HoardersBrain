import Input from "@/components/Basic/Input";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface SearchFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  testID?: string;
}

/** Inline pill search field with search icon and clear button. */
const SearchField: React.FC<SearchFieldProps> = ({
  value,
  onChangeText,
  placeholder,
  testID,
}) => {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: theme.colors.surface,
          borderColor: focused
            ? theme.colors.accent
            : theme.colors.borderControl,
        },
      ]}
    >
      <Ionicons
        name="search-outline"
        size={18}
        color={theme.colors.textMuted}
        accessible={false}
        importantForAccessibility="no"
      />
      <Input
        variant="bare"
        accessibilityRole="search"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        returnKeyType="search"
        testID={testID}
        style={styles.input}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText("")}
          hitSlop={15}
          style={({ pressed }) => ({
            opacity: pressed ? theme.opacity.pressed : 1,
          })}
        >
          <Ionicons
            name="close-circle"
            size={18}
            color={theme.colors.textMuted}
          />
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  shell: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    minHeight: layout.touchMin,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.xs,
  },
});

export default SearchField;
