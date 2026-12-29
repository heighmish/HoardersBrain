import OverlineLabel from "@/components/Basic/OverlineLabel";
import { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

interface FieldProps {
  label: string;
  error?: string | null;
  errorTestID?: string;
  children: ReactNode;
}

/** Form field wrapper pairing a persistent visible label, control, and error. */
const Field = ({ label, error, errorTestID, children }: FieldProps) => (
  <View style={styles.field}>
    <OverlineLabel>{label}</OverlineLabel>
    {children}
    <InlineError message={error} testID={errorTestID} />
  </View>
);

const styles = StyleSheet.create({
  field: {
    gap: spacing.xs,
  },
});

export default Field;
