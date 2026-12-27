import type { VideoPlayer } from 'expo-video';

import { videoFile } from '@/data/clip-files';
import { lengthOf, startOf, totalMs, type Items, type ReelItem } from './reel';

/** The parts of a video player that are used, so tests can bring their own. */
export type Player = Pick<VideoPlayer, 'play' | 'pause' | 'replaceAsync' | 'currentTime' | 'seekTolerance' | 'release'> & {
  timeUpdateEventInterval: number;
  addListener(name: 'timeUpdate', listener: (event: { currentTime: number }) => void): unknown;
  addListener(name: 'statusChange', listener: (event: { status: string }) => void): unknown;
  addListener(name: 'playToEnd', listener: () => void): unknown;
};

type Slot<P> = {
  player: P;
  /** The piece it holds, or null. */
  key: string | null;
  /** The video in it. Two pieces can come from one video. */
  fileName: string | null;
  /** Counts loads, so that a late one does not touch a newer. */
  load: number;
  loading: boolean;
  /** Where it was sent, until it says it is there. Before that it can still tell an old time. */
  sent: { toMs: number; at: number } | null;
  /** It is only close to where it was sent. */
  rough: boolean;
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
  /** The key of the only piece that plays, or null for the whole reel. */
  solo: string | null;
  /** The quarter turns of what each player holds. */
  turns: readonly number[];
  /** The part of the reel that plays: all of it, or one piece. */
  startMs: number;
  endMs: number;
};

/** A point inside a piece. `clipMs` counts from the start of its clip. */
export type Point = { key: string; clipMs: number };

/** How often a player says where it is, and so how far past the end of a piece it can run. */
const TICK_SECONDS = 0.05;
/** After this a player is believed, wherever it says it is. */
const LONGEST_JUMP_MS = 1500;
/** While sliding, a picture close by is shown, because finding the exact one takes longer than the finger waits. */
const ROUGH_SECONDS = 0.5;

/**
 * Plays the pieces of a reel after each other from the original clips, or one of them alone. Two players
 * take turns: while one plays, the other waits at the start of the next piece, so there is no gap between them.
 */
export class ReelPlayer<P extends Player = Player> {
  private state: PlayerState;
  private slots: Slot<P>[];
  private listeners = new Set<() => void>();
  private closed = false;
  /** Some phones cannot hold two large videos open. Then one does all the work, with short gaps. */
  private alone = false;

  constructor(
    private items: Items,
    private makePlayer: () => P,
    solo: string | null = null,
  ) {
    const found = items.findIndex(({ key }) => key === solo);
    const index = Math.max(0, found);
    const [front, atMs] = [0 as const, startOf(items, index)];
    this.slots = [this.makeSlot(0), this.makeSlot(1)];
    const part = this.partOf(found < 0 ? null : solo);
    this.state = { index, atMs, playing: false, front, broken: false, turns: [0, 0], ...part };
    if (items.length > 0) void this.show(index, 0);
  }

  get players(): readonly P[] {
    return this.slots.map(({ player }) => player);
  }

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** What is in the picture. */
  point = (): Point | null => {
    const { index, atMs } = this.state;
    const item = this.items[index];
    return item ? { key: item.key, clipMs: item.fromMs + atMs - startOf(this.items, index) } : null;
  };

  play = () => {
    if (this.items.length === 0 || this.state.broken) return;
    const { startMs, endMs } = this.state;
    this.set({ playing: true });
    if (this.state.atMs >= endMs - 100) this.seek(startMs);
    else this.slots[this.state.front].player.play();
  };

  pause = () => {
    this.set({ playing: false });
    this.slots.forEach(({ player }) => player.pause());
  };

  toggle = () => (this.state.playing ? this.pause() : this.play());

  /** Plays one piece from its start, and nothing after it. */
  playAlone = (key: string) => {
    const index = this.items.findIndex((item) => item.key === key);
    if (index < 0) return;
    this.set({ ...this.partOf(key), playing: true });
    void this.show(index, 0);
  };

  /** The whole reel again, at the same point. */
  playAll = () => {
    this.pause();
    this.set(this.partOf(null));
  };

  /** To any point of the part that plays. Goes on playing if it was. `rough` is for while a finger slides. */
  seek = (atMs: number, rough = false) => {
    if (this.items.length === 0) return;
    const { startMs, endMs, solo } = this.state;
    const to = Math.min(endMs, Math.max(startMs, atMs));
    let index = this.items.findIndex(({ key }) => key === solo);
    if (index < 0) {
      index = 0;
      while (index < this.items.length - 1 && startOf(this.items, index + 1) <= to) index += 1;
    }
    void this.show(index, to - startOf(this.items, index), rough);
  };

  /** Shows any point of the clip in front, also one that is cut off, while its end is being dragged. */
  peek = (clipMs: number) => {
    if (this.state.playing) this.pause();
    this.send(this.slots[this.state.front], clipMs / 1000, true);
  };

  /** Other pieces, or the same ones changed. Without a `point` the picture stays where it is, if that is still there. */
  setItems(items: Items, point: Point | null = this.point()) {
    if (items === this.items) return;
    this.pause();
    const { index: before, solo } = this.state;
    const old = this.items;
    const clip = old.find(({ key }) => key === point?.key)?.clip;
    this.items = items;
    const has = (key: string | null) => items.some((item) => item.key === key);
    this.slots.forEach((slot) => {
      if (!has(slot.key)) slot.key = null;
    });
    // After Undo of a split, the point is in the whole piece again.
    const holds = (item: ReelItem) =>
      !old.includes(item) && clip?.id === item.clip.id && !!point && item.fromMs < point.clipMs && point.clipMs < item.toMs;
    const exact = items.findIndex(({ key }) => key === point?.key);
    const index = exact < 0 ? items.findIndex(holds) : exact;
    // A split leaves its second part chosen.
    const next = index < 0 ? solo : items[index].key;
    this.set(this.partOf(solo !== null && has(next) ? next : null));
    if (items.length === 0) return this.set({ index: 0, atMs: 0 });
    if (!point || index < 0) return void this.show(Math.min(before, items.length - 1), 0);
    const item = items[index];
    void this.show(index, Math.min(lengthOf(item), Math.max(0, point.clipMs - item.fromMs)));
  }

  close = () => {
    if (this.closed) return;
    this.closed = true;
    this.listeners.clear();
    this.slots.forEach(({ player }) => player.release());
  };

  private partOf(solo: string | null) {
    const at = this.items.findIndex(({ key }) => key === solo);
    const startMs = at < 0 ? 0 : startOf(this.items, at);
    return { solo, startMs, endMs: at < 0 ? totalMs(this.items) : startMs + lengthOf(this.items[at]) };
  }

  private set(change: Partial<PlayerState>) {
    if (this.closed) return;
    const { turns: before } = this.state;
    const now = this.slots.map(({ key }, at) => this.items.find((item) => item.key === key)?.turns ?? before[at]);
    const turns = now.every((turn, at) => turn === before[at]) ? before : now;
    this.state = { ...this.state, ...change, turns };
    this.listeners.forEach((listener) => listener());
  }

  private makeSlot(at: 0 | 1): Slot<P> {
    const player = this.makePlayer();
    const slot: Slot<P> = { player, key: null, fileName: null, load: 0, loading: false, sent: null, rough: false };
    player.timeUpdateEventInterval = TICK_SECONDS;
    player.addListener('timeUpdate', ({ currentTime }) => this.moved(at, currentTime * 1000));
    player.addListener('playToEnd', () => {
      if (at === this.state.front && this.state.playing && !slot.loading && !slot.sent) this.next();
    });
    player.addListener('statusChange', ({ status }) => {
      if (status === 'error') this.failed(at);
    });
    return slot;
  }

  private failed(at: 0 | 1) {
    // Empty again, so that coming back to this clip tries once more.
    this.slots[at].key = null;
    this.slots[at].fileName = null;
    if (at === this.state.front) this.set({ broken: true, playing: false });
    else this.alone = true;
  }

  private moved(at: 0 | 1, clipMs: number) {
    const { front, index, playing } = this.state;
    const item = this.items[index];
    const slot = this.slots[at];
    if (this.closed || at !== front || !playing || !item || slot.key !== item.key || slot.loading) return;
    if (slot.sent) {
      const there = Math.abs(clipMs - slot.sent.toMs) < 400;
      if (!there && Date.now() - slot.sent.at < LONGEST_JUMP_MS) return;
      slot.sent = null;
    }
    if (clipMs >= item.toMs - TICK_SECONDS * 500) return this.next();
    this.set({ atMs: startOf(this.items, index) + Math.max(0, clipMs - item.fromMs) });
  }

  private next() {
    const { index, solo } = this.state;
    if (solo === null && index < this.items.length - 1) return void this.show(index + 1, 0);
    this.pause();
    this.set({ atMs: this.state.endMs });
  }

  private async show(index: number, offsetMs: number, rough = false) {
    const item = this.items[index];
    const before = this.state.front;
    const waiting = this.holding(item, before);
    const front = (waiting >= 0 ? waiting : before) as 0 | 1;
    if (front !== before) this.slots[before].player.pause();
    const loading = this.fill(front, item, offsetMs, rough);
    this.set({ index, front, broken: false, atMs: startOf(this.items, index) + offsetMs });

    if (waiting < 0) await loading;
    const { front: nowFront, index: nowIndex, playing } = this.state;
    if (this.closed || nowFront !== front || this.items[nowIndex]?.key !== item.key) return;
    if (playing) this.slots[front].player.play();
    if (!rough) this.prepare(nowIndex + 1);
  }

  /** The player that needs no loading for this piece, or -1. */
  private holding(item: ReelItem, front: 0 | 1) {
    const exact = this.slots.findIndex(({ key }) => key === item.key);
    return exact < 0 && this.slots[front].fileName === item.clip.fileName ? front : exact;
  }

  private prepare(index: number) {
    const back = (1 - this.state.front) as 0 | 1;
    const item = this.items[index];
    if (!this.alone && item) void this.fill(back, item, 0);
  }

  private send(slot: Slot<P>, seconds: number, rough = false) {
    slot.sent = { toMs: seconds * 1000, at: Date.now() };
    if (slot.loading) return;
    slot.rough = rough;
    const tolerance = rough ? ROUGH_SECONDS : 0;
    slot.player.seekTolerance = { toleranceBefore: tolerance, toleranceAfter: tolerance };
    slot.player.currentTime = seconds;
  }

  private async fill(at: 0 | 1, { key, clip, fromMs }: ReelItem, offsetMs: number, rough = false) {
    const slot = this.slots[at];
    const seconds = (fromMs + offsetMs) / 1000;
    slot.key = key;
    if (slot.fileName === clip.fileName) {
      // Waiting at the right place already: another jump would only cost time.
      const near = !slot.loading && !slot.rough && Math.abs(slot.player.currentTime - seconds) <= 0.02;
      if (!near) this.send(slot, seconds, rough);
      return;
    }
    slot.fileName = clip.fileName;
    slot.load += 1;
    slot.loading = true;
    slot.sent = { toMs: seconds * 1000, at: 0 };
    const { load } = slot;
    slot.player.pause();
    try {
      await slot.player.replaceAsync(videoFile(clip.fileName).uri);
    } catch {
      if (!this.closed && load === slot.load) this.failed(at);
      return;
    }
    if (this.closed || load !== slot.load) return;
    slot.loading = false;
    // It may have been sent elsewhere while it was loading.
    this.send(slot, slot.sent.toMs / 1000);
    this.set({});
  }
}
