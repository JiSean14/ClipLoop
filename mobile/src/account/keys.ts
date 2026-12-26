import * as SecureStore from 'expo-secure-store';

import type { PhoneUse } from '@/data/minutes';

/** The phone's secure storage. On iPhone it can outlive the app, on Android not. */
export type Keys = {
  get: (name: string) => Promise<string | null>;
  set: (name: string, value: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
};

const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
/** Some iPhones refuse more than 2,048 bytes in one place, and a sign-in can be longer. */
const PART = 1800;

const partOf = (name: string, part: number) => `${name}.${part}`;

export const phoneKeys: Keys = {
  async get(name) {
    let value = '';
    for (let part = 0; ; part++) {
      const piece = await SecureStore.getItemAsync(partOf(name, part), OPTIONS);
      if (piece === null) return null; // Never written, or not to the end.
      value += piece.slice(1);
      if (piece.startsWith('.')) return value;
    }
  },
  /** Each part says whether more follows. */
  async set(name, value) {
    const parts = Math.max(1, Math.ceil(value.length / PART));
    for (let part = 0; part < parts; part++) {
      const piece = value.slice(part * PART, (part + 1) * PART);
      await SecureStore.setItemAsync(partOf(name, part), (part === parts - 1 ? '.' : '+') + piece, OPTIONS);
    }
  },
  /** The first part goes last, so a half removed value can be removed again. */
  async remove(name) {
    let last = 0;
    while ((await SecureStore.getItemAsync(partOf(name, last + 1), OPTIONS)) !== null) last++;
    for (let part = last; part >= 0; part--) await SecureStore.deleteItemAsync(partOf(name, part), OPTIONS);
  },
};

const USE = 'phone-use';
const PERSON = 'person';

export type Person = { id: string; email: string | null };

export async function readPerson(keys: Keys): Promise<Person | null> {
  const text = await keys.get(PERSON);
  return text === null ? null : (JSON.parse(text) as Person);
}
export const savePerson = (keys: Keys, person: Person) => keys.set(PERSON, JSON.stringify(person));
export const forgetPerson = (keys: Keys) => keys.remove(PERSON);

export async function readUse(keys: Keys): Promise<PhoneUse | null> {
  const text = await keys.get(USE);
  return text === null ? null : (JSON.parse(text) as PhoneUse);
}
export const saveUse = (keys: Keys, use: PhoneUse) => keys.set(USE, JSON.stringify(use));
