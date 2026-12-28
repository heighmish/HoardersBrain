import Field from "@/components/Basic/Field";
import Input, { InputRef } from "@/components/Basic/Input";
import { spacing } from "@/constants/theme";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";

interface NameDescriptionFieldsProps {
  testIdPrefix: "item" | "storage";
  name: string;
  description: string;
  onChangeName: (name: string) => void;
  onChangeDescription: (description: string) => void;
}

/** Name + description input pair for the create-item and create-storage forms. */
export const NameDescriptionFields = ({
  testIdPrefix,
  name,
  description,
  onChangeName,
  onChangeDescription,
}: NameDescriptionFieldsProps) => {
  const descriptionRef = useRef<InputRef>(null);

  return (
    <View style={styles.group}>
      <Field label="Name">
        <Input
          placeholder="Name"
          value={name}
          testID={`${testIdPrefix}-name-input`}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => descriptionRef.current?.focus()}
          onChangeText={onChangeName}
        />
      </Field>
      <Field label="Description">
        <Input
          ref={descriptionRef}
          placeholder="Description"
          value={description}
          testID={`${testIdPrefix}-description-input`}
          returnKeyType="done"
          onChangeText={onChangeDescription}
        />
      </Field>
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: spacing.sm,
  },
});
