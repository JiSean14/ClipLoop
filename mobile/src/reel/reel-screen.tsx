import { randomUUID } from 'expo-crypto';
import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { removeReels } from '@/data/clip-files';
import type { Clip } from '@/data/library';
import { AddClips } from './add-clips';
import { Editor } from './editor';
import { Finished } from './finished';
import { Making } from './making';
import { Preview } from './preview';
import { itemOf, type Items } from './reel';
import { useReel } from './use-reel';

type Step = { at: 'edit' | 'add' | 'preview' | 'make' } | { at: 'done'; uri: string; kept: boolean };

type Props = { title: string; note: string; first: Items };

/** From the first cut to the finished reel. Leaving by accident never loses the edit. */
export function ReelScreen({ title, note, first }: Props) {
  const reel = useReel(first);
  const [chosen, setChosen] = useState(first[0]?.key);
  const [step, setStep] = useState<Step>({ at: 'edit' });
  const [leaving, setLeaving] = useState(false);
  const shared = useRef(false);
  const toEdit = () => setStep({ at: 'edit' });

  // An app the reel was shared to may still be reading it. Then the next reel or opening removes it.
  useEffect(() => () => void (!shared.current && removeReels()), []);

  const safe = step.at === 'done' && step.kept;
  usePreventRemove(!safe && !leaving, ({ repeat }) => {
    if (step.at !== 'edit' && step.at !== 'done') return toEdit();
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    if (step.at === 'done') {
      Alert.alert('Discard this reel?', 'It is not saved or shared yet.', [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: leave },
      ]);
    } else {
      Alert.alert('Discard this edit?', undefined, [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: leave },
      ]);
    }
  });

  const add = (clips: readonly Clip[]) => {
    const added = clips.map((clip) => itemOf(clip, randomUUID()));
    reel.edit((items) => [...items, ...added]);
    setChosen(added[0].key);
    toEdit();
  };

  switch (step.at) {
    case 'add':
      return <AddClips onAdd={add} />;
    case 'preview':
      return (
        <Preview items={reel.items} onSeen={setChosen} onClose={toEdit} onMake={() => setStep({ at: 'make' })} />
      );
    case 'make':
      return (
        <Making
          items={reel.items}
          onCancel={toEdit}
          onDone={(uri) => setStep({ at: 'done', uri, kept: false })}
        />
      );
    case 'done':
      return (
        <Finished
          uri={step.uri}
          onEdit={toEdit}
          onKept={(how) => {
            if (how === 'shared') shared.current = true;
            setStep({ ...step, kept: true });
          }}
        />
      );
    default:
      return (
        <Editor
          title={title}
          note={note}
          reel={reel}
          chosen={chosen}
          onChoose={setChosen}
          onAdd={() => setStep({ at: 'add' })}
          onPreview={() => setStep({ at: 'preview' })}
          onMake={() => setStep({ at: 'make' })}
        />
      );
  }
}
