import { useCalendars } from 'expo-localization';

/** Whether the phone shows 14:30 instead of 2:30 PM. */
export const useHour24 = () => useCalendars()[0].uses24hourClock === true;
