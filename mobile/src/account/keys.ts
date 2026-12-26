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

const partOf = (name: string, place: Place, part: number) => `${name}.${place}${part}`;

/**
 * A value is written in one of two places, next to the old one, and one small entry then points to
 * it. So a write that stops halfway leaves the old value.
 */
const places = ['a', 'b'] as const;
type Place = (typeof places)[number];

async function pointer(name: string): Promise<{ place: Place; parts: number } | null> {
  const text = await SecureStore.getItemAsync(name, OPTIONS);
  return text === null ? null : { place: text.startsWith('a') ? 'a' : 'b', parts: Number(text.slice(1)) };
}

async function empty(name: string, place: Place) {
  let parts = 0;
  while ((await SecureStore.getItemAsync(partOf(name, place, parts), OPTIONS)) !== null) parts++;
  // The first goes last, so what is left after stopping halfway is found again.
  while (parts > 0) await SecureStore.deleteItemAsync(partOf(name, place, --parts), OPTIONS);
}

export const phoneKeys: Keys = {
  async get(name) {
    const at = await pointer(name);
    if (!at) return null;
    let value = '';
    for (let part = 0; part < at.parts; part++) {
      const piece = await SecureStore.getItemAsync(partOf(name, at.place, part), OPTIONS);
      if (piece === null) return null;
      value += piece;
    }
    return value;
  },
  async set(name, value) {
    const old = (await pointer(name))?.place;
    const place = old === 'a' ? 'b' : 'a';
    await empty(name, place);
    const parts = Math.ceil(value.length / PART);
    for (let part = 0; part < parts; part++) {
      await SecureStore.setItemAsync(partOf(name, place, part), value.slice(part * PART, (part + 1) * PART), OPTIONS);
    }
    await SecureStore.setItemAsync(name, `${place}${parts}`, OPTIONS);
    if (old) await empty(name, old);
  },
  async remove(name) {
    await SecureStore.deleteItemAsync(name, OPTIONS);
    for (const place of places) await empty(name, place);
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
