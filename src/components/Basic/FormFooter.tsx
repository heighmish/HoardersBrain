import { layout, spacing } from "@/constants/theme";
import { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/stores/ThemeContext";

// Approximate footer height plus gap: passed as `bottomOffset` to a form's
// `KeyboardAwareScrollView` so focused inputs clear both keyboard and footer.
export const FORM_FOOTER_OFFSET = 80;

interface FormFooterProps {
  children: ReactNode;
}

const FormFooter = ({ children }: FormFooterProps) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Tuck extra safe-area padding behind the keyboard when open so spacing stays symmetrical.
  const openedOffset = Math.max(insets.bottom - theme.spacing.sm, 0);

  return (
    <KeyboardStickyView
      offset={{ closed: 0, opened: openedOffset }}
      style={[
        styles.footer,
        {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          paddingBottom: Math.max(insets.bottom, theme.spacing.sm),
        },
      ]}
    >
      {children}
    </KeyboardStickyView>
  );
};

const styles = StyleSheet.create({
  footer: {
    borderTopWidth: layout.hairline,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
});

export default FormFooter;
