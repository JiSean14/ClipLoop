import { useState } from 'react';

import { Card } from '@/components/card';
import { Choice } from '@/components/choice';
import { chooseLook, LOOKS, savedLook, type Look } from '@/data/look';

const LOOK_WORDS: Record<Look, string> = { auto: 'Automatic', light: 'Light', dark: 'Dark' };

export function LookCard() {
  const [look, setLook] = useState(savedLook);
  return (
    <Card>
      <Choice
        label="Light or dark"
        hint={look === 'auto' ? 'Follows your phone.' : undefined}
        chosen={look}
        choices={LOOKS.map((value) => ({ value, label: LOOK_WORDS[value] }))}
        onChange={(choice) => {
          setLook(choice);
          chooseLook(choice);
        }}
      />
    </Card>
  );
}
