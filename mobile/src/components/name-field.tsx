import type { TextInputProps } from 'react-native';

import { TextField } from '@/components/text-field';

const LONGEST_NAME = 40;

export function NameField(props: TextInputProps) {
  return (
    <TextField
      accessibilityLabel="Session name"
      placeholder="Name, or leave empty for the date"
      maxLength={LONGEST_NAME}
      {...props}
    />
  );
}
