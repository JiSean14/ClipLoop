import { cardsOf, depthOf, isTile, nextStop, placeInPile } from './pile-places';

test('the deck goes round without an end, both ways, also with two or three sessions', () => {
  expect(cardsOf(0)).toEqual([]);
  expect(cardsOf(1)).toEqual([0]);
  for (const sessions of [2, 3, 6, 10]) {
    const cards = cardsOf(sessions);
    const front = (at: number) => cards[cards.findIndex((_, card) => depthOf(card, at, cards.length) === 0)];
    for (let at = -25; at <= 25; at++) expect(front(at)).toBe((((at % sessions) + sessions) % sessions));
  }
});

test('nothing on the screen jumps while flipping', () => {
  for (const sessions of [2, 3, 7]) {
    const cards = cardsOf(sessions);
    for (let at = -8; at < 8; at += 0.01) {
      cards.forEach((_, card) => {
        const [now, next] = [at, at + 0.01].map((time) => placeInPile(depthOf(card, time, cards.length), 337));
        // Only a card that is not seen, or beside the screen, may move elsewhere.
        const away = [now, next].some(({ seen, x }) => seen < 0.02 || x < -380);
        if (!away) expect(Math.abs(now.x - next.x) + Math.abs(now.y - next.y)).toBeLessThan(5);
      });
    }
  }
});

test('a flick moves one card, a slow drag to the nearest', () => {
  expect(nextStop(4, 4.1, 2)).toBe(5);
  expect(nextStop(4, 3.9, -2)).toBe(3);
  expect(nextStop(4, 4.3, 0.1)).toBe(4);
  expect(nextStop(4, 4.7, 0.1)).toBe(5);
});

test('whichever card is in front, each session goes to the grid once', () => {
  for (const sessions of [1, 2, 3, 4, 8]) {
    const cards = cardsOf(sessions);
    for (let at = -9; at <= 9; at += 0.25) {
      const depths = cards.map((_, card) => depthOf(card, at, cards.length));
      const tiles = cards.filter((_, card) => isTile(depths[card], sessions, cards.length));
      expect([...tiles].sort()).toEqual(Array.from({ length: sessions }, (_, session) => session));
    }
  }
});
