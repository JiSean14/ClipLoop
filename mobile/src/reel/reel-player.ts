import type { VideoPlayer } from 'expo-video';

import { videoFile } from '@/data/clip-files';
import { startOf, totalMs, type Items } from './reel';

/** The parts of a video player that are used, so tests can bring their own. */
export type Player = Pick<VideoPlayer, 'play' | 'pause' | 'replaceAsync' | 'currentTime' | 'release'> & {
  timeUpdateEventInterval: number;
  addListener(name: 'timeUpdate', listener: (event: { currentTime: number }) => void): unknown;
  addListener(name: 'statusChange', listener: (event: { status: string }) => void): unknown;
  addListener(name: 'playToEnd', listener: () => void): unknown;
};

type Slot<P> = {
  player: P;
  /** Which item is in it, or -1. */
  index: number;
  /** Counts loads, so that a late one does not touch a newer. */
  load: number;
};

export type PlayerState = {
  index: number;
  /** From the start of the reel. */
  atMs: number;
  playing: boolean;
  /** Which of the two players is on top. */
  front: 0 | 1;
  /** The clip in front cannot be played. */
  broken: boolean;
};

/** How often a player says where it is, and so how far past the end of a piece it can run. */
const TICK_SECONDS = 0.05;

/**
 * Plays the pieces of a reel after each other from the original clips. Two players take turns: while
 * one plays, the other waits at the start of the next piece, so there is no gap between them.
 */
export class ReelPlayer<P extends Player = Player> {
  private state: PlayerState;
  private slots: Slot<P>[] = [];
  private listeners = new Set<() => void>();
  private closed = false;
  /** Some phones cannot hold two large videos open. Then one does all the work, with short gaps. */
  private alone = false;

  constructor(
    private items: Items,
    private makePlayer: () => P,
    index = 0,
  ) {
    this.state = { index, atMs: startOf(items, index), playing: false, front: 0, broken: false };
    this.slots.push(this.makeSlot(0));
    if (items.length > 1) this.slots.push(this.makeSlot(1));
    if (items.length > 0) void this.show(index, 0);
  }

  get players(): readonly P[] {
    return this.slots.map(({ player }) => player);
  }

  /** What each player holds, for turning its picture. */
  itemIn = (slot: number) => this.items[this.slots[slot]?.index ?? -1];

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  play = () => {
    if (this.items.length === 0 || this.state.broken) return;
    const ended = this.state.atMs >= totalMs(this.items) - 100;
    this.set({ playing: true });
    if (ended) void this.show(0, 0);
    else this.slots[this.state.front].player.play();
  };

  pause = () => {
    this.set({ playing: false });
    this.slots.forEach(({ player }) => player.pause());
  };

  toggle = () => (this.state.playing ? this.pause() : this.play());

  /** To a clip. Goes on playing if it was. */
  go = (index: number) => void this.show(Math.min(this.items.length - 1, Math.max(0, index)), 0);

  /** To any point of the reel. */
  seek = (atMs: number) => {
    let index = 0;
    while (index < this.items.length - 1 && startOf(this.items, index + 1) <= atMs) index += 1;
    void this.show(index, Math.max(0, atMs - startOf(this.items, index)));
  };

  /** The same clips, cut or turned in another way. Shows that point of the clip in front. */
  changed(items: Items, showMs: number) {
    this.items = items;
    this.pause();
    const { fromMs } = items[this.state.index];
    this.slots[this.state.front].player.currentTime = showMs / 1000;
    this.set({ atMs: startOf(items, this.state.index) + showMs - fromMs });
  }

  close = () => {
    if (this.closed) return;
    this.closed = true;
    this.listeners.clear();
    this.slots.forEach(({ player }) => player.release());
  };

  private set(change: Partial<PlayerState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private makeSlot(at: 0 | 1): Slot<P> {
    const player = this.makePlayer();
    const slot: Slot<P> = { player, index: -1, load: 0 };
    player.timeUpdateEventInterval = TICK_SECONDS;
    player.addListener('timeUpdate', ({ currentTime }) => this.moved(at, currentTime * 1000));
    player.addListener('playToEnd', () => {
      if (at === this.state.front && this.state.playing) this.next();
    });
    player.addListener('statusChange', ({ status }) => {
      if (status === 'error') this.failed(at);
    });
    return slot;
  }

  private failed(at: 0 | 1) {
    if (at === this.state.front) {
      this.set({ broken: true, playing: false });
    } else {
      this.slots[at].index = -1;
      this.alone = true;
    }
  }

  private moved(at: 0 | 1, clipMs: number) {
    const { front, index, playing } = this.state;
    const item = this.items[index];
    if (this.closed || at !== front || !playing || !item || this.slots[at].index !== index) return;
    // Just after a jump the player can still tell the old time.
    if (clipMs < item.fromMs - 500) return;
    if (clipMs >= item.toMs - TICK_SECONDS * 500) return this.next();
    this.set({ atMs: startOf(this.items, index) + Math.max(0, clipMs - item.fromMs) });
  }

  private next() {
    const { index } = this.state;
    if (index < this.items.length - 1) return void this.show(index + 1, 0);
    this.pause();
    this.set({ atMs: totalMs(this.items) });
  }

  private async show(index: number, offsetMs: number) {
    const before = this.state.front;
    const waiting = this.slots.findIndex((slot) => slot.index === index);
    const front = (waiting >= 0 ? waiting : before) as 0 | 1;
    if (front !== before) this.slots[before].player.pause();
    this.set({ index, front, broken: false, atMs: startOf(this.items, index) + offsetMs });

    const loading = this.fill(front, index, offsetMs);
    if (waiting < 0) await loading;
    if (this.closed || this.state.index !== index || this.state.front !== front) return;
    if (this.state.playing) this.slots[front].player.play();
    this.prepare(index + 1);
  }

  private prepare(index: number) {
    const back = 1 - this.state.front;
    if (this.alone || !this.slots[back] || index >= this.items.length) return;
    if (this.slots[back].index !== index) void this.fill(back as 0 | 1, index, 0);
  }

  private async fill(at: 0 | 1, index: number, offsetMs: number) {
    const slot = this.slots[at];
    const { clip, fromMs } = this.items[index];
    const seconds = (fromMs + offsetMs) / 1000;
    if (slot.index === index) {
      // Waiting at the right place already: another jump would only cost time.
      if (Math.abs(slot.player.currentTime - seconds) > 0.02) slot.player.currentTime = seconds;
      return;
    }
    slot.index = index;
    slot.load += 1;
    const { load } = slot;
    slot.player.pause();
    try {
      await slot.player.replaceAsync(videoFile(clip.fileName).uri);
    } catch {
      if (!this.closed && load === slot.load) this.failed(at);
      return;
    }
    if (this.closed || load !== slot.load) return;
    slot.player.currentTime = seconds;
    this.set({});
  }
}
