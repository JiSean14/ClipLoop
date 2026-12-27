import { randomUUID } from 'expo-crypto';
import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { removeReel } from '@/data/clip-files';
import type { Clip } from '@/data/library';
import { AddClips } from './add-clips';
import { Editor } from './editor';
import { Finished } from './finished';
import { Making } from './making';
import type { LeftOut } from './choose';
import { LeftOutClips } from './left-out';
import { insert, itemOf, type Items } from './reel';
import { useReel } from './use-reel';

type Step = { at: 'edit' | 'add' | 'left' | 'make' } | { at: 'done'; uri: string; saved: boolean; shared: boolean };

type Props = {
  title: string;
  /** How Suggested edit chose, shown with what it left out. */
  note?: string;
  /** Shown at once, when the clips were too poor to choose from. */
  warning?: string;
  first: Items;
  leftOut?: readonly LeftOut[];
};

/** From the first cut to the finished reel. Leaving by accident never loses the edit. */
export function ReelScreen({ title, note, warning, first, leftOut = [] }: Props) {
  const reel = useReel(first);
  /** What the editor starts with when it comes back. */
  const [chosen, setChosen] = useState<string>();
  const [warned, setWarned] = useState(false);
  const [step, setStep] = useState<Step>({ at: 'edit' });
  const [leaving, setLeaving] = useState(false);
  /** The file to remove on leaving. */
  const unshared = useRef<string | null>(null);
  const toEdit = () => setStep({ at: 'edit' });

  // An app the reel was shared to may still be reading it. Then the next reel or opening removes it.
  useEffect(() => () => void (unshared.current && removeReel(unshared.current)), []);

  const safe = step.at === 'done' && step.saved;
  usePreventRemove(!safe && !leaving, ({ repeat }) => {
    if (step.at !== 'edit' && step.at !== 'done') return toEdit();
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    if (step.at === 'done') {
      Alert.alert('Discard this reel?', `It is not saved on this phone${step.shared ? '' : ' or shared'} yet.`, [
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

  const addLeftOut = ({ clip, fromMs, toMs }: LeftOut) => {
    const item = itemOf(clip, randomUUID(), fromMs, toMs);
    reel.edit((items) => insert(items, item));
    setChosen(item.key);
  };

  switch (step.at) {
    case 'left':
      return <LeftOutClips note={note} clips={leftOut} items={reel.items} onAdd={addLeftOut} />;
    case 'add':
      return <AddClips onAdd={add} />;
    case 'make':
      return (
        <Making
          items={reel.items}
          onCancel={toEdit}
          onDone={(uri) => {
            unshared.current = uri;
            setStep({ at: 'done', uri, saved: false, shared: false });
          }}
        />
      );
    case 'done':
      return (
        <Finished
          uri={step.uri}
          onEdit={toEdit}
          onSaved={() => setStep({ ...step, saved: true })}
          onShared={() => {
            unshared.current = null;
            setStep({ ...step, shared: true });
          }}
        />
      );
    default:
      return (
        <Editor
          title={title}
          warning={warned ? undefined : warning}
          onWarned={() => setWarned(true)}
          reel={reel}
          chosen={chosen}
          leftOut={leftOut.filter(({ clip }) => !reel.items.some((item) => item.clip.id === clip.id)).length}
          onLeftOut={() => {
            setChosen(undefined);
            setStep({ at: 'left' });
          }}
          onAdd={() => {
            setChosen(undefined);
            setStep({ at: 'add' });
          }}
          onMake={() => {
            setChosen(undefined);
            setStep({ at: 'make' });
          }}
        />
      );
  }
}
