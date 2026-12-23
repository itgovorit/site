// Flashcard pages count as done once every card has been on screen. There is
// nothing to get wrong, so they report no mistakes (and never earn "Сапёр").
//
//   const markSeen = cardsSeen("state-task1", CARDS.length);
//   markSeen(index);   // whenever a card is shown, the first one included

import { track } from "./track.js";

export function cardsSeen(task, total) {
  const seen = new Set();
  let reported = false;
  return (index) => {
    if (reported) return;
    seen.add(index);
    if (seen.size < total) return;
    reported = true;
    track.complete(task, { score: total, max: total, mistakes: null });
  };
}
