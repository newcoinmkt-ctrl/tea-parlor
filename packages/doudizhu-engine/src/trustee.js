import { sortCards } from './card.js';
import { canBeat, parseHand } from './rules.js';

/** A human on trustee leads the smallest single, passes when following, and
 * finishes immediately if their last single can legally beat the table. */
export function chooseTrusteeCards(hand, previous, canFinish = (cards, target) => canBeat(target, parseHand(cards))) {
  if (!hand.length) return [];
  if (!previous) return [sortCards(hand, true)[0]];
  return hand.length === 1 && canFinish(hand, previous) ? [hand[0]] : [];
}
