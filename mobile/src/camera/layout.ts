import { StyleSheet } from 'react-native';

/** The shape of every clip, held upright. */
const SHAPE = 9 / 16;
/** The row of buttons above the picture, and the most black it gets. */
const TOP = 56;
const TOP_MOST = 72;
/** The record button and its neighbours, and the space kept below them on the picture. */
const TRAY = 100;
const SPARE = 16;
/** From the picture's sides to the words and buttons on it. */
export const SIDE = 20;

type Room = { width: number; height: number };

/**
 * Where everything goes. The picture is as large as it fits, and the controls never make it smaller.
 * Each row of controls lies wholly on the picture or wholly on the black, never across the edge.
 */
export function placesIn(room: Room) {
  const width = Math.min(room.width, room.height * SHAPE);
  const height = width / SHAPE;
  const black = room.height - height;
  const top = Math.min(black, TOP_MOST);
  const below = black - top;
  const side = (room.width - width) / 2;
  const trayOnPicture = below < TRAY;
  return StyleSheet.create({
    picture: { position: 'absolute', width, height, left: side, top },
    top: { height: Math.max(TOP, top), marginHorizontal: side },
    frame: { flex: 1, marginHorizontal: side },
    tray: { height: trayOnPicture ? TRAY : below, marginHorizontal: side, marginBottom: trayOnPicture ? below + SPARE : 0 },
  });
}

export type Places = ReturnType<typeof placesIn>;

/** What the phone's own bars leave of the screen. */
export const roomIn = (screen: Room, bars: { top: number; right: number; bottom: number; left: number }): Room => ({
  width: screen.width - bars.left - bars.right,
  height: screen.height - bars.top - bars.bottom,
});

/** Off the picture, the controls take the colors of what is around it. */
export const trayIsOnPicture = ({ tray }: Places) => tray.marginBottom > 0;

export const topIsOnPicture = ({ picture }: Places) => picture.top < TOP;
