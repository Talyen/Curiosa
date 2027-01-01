import type { CardRank, ElementType, HandKind } from './game/types';

export type Example = [rank: CardRank, element: ElementType, idle?: boolean];

/** One hand of each kind. Cards that would not score are marked idle. */
export const HAND_EXAMPLES: Record<HandKind, readonly Example[]> = {
  flush_five: [[14, 'fire'], [14, 'fire'], [14, 'fire'], [14, 'fire'], [14, 'fire']],
  flush_house: [[12, 'arcane'], [12, 'arcane'], [12, 'arcane'], [8, 'arcane'], [8, 'arcane']],
  five_of_a_kind: [[14, 'fire'], [14, 'frost'], [14, 'nature'], [14, 'arcane'], [14, 'fire']],
  straight_flush: [[9, 'frost'], [8, 'frost'], [7, 'frost'], [6, 'frost'], [5, 'frost']],
  four_of_a_kind: [[13, 'fire'], [13, 'frost'], [13, 'nature'], [13, 'arcane'], [4, 'fire', true]],
  full_house: [[12, 'fire'], [12, 'nature'], [12, 'arcane'], [8, 'frost'], [8, 'fire']],
  flush: [[14, 'nature'], [11, 'nature'], [8, 'nature'], [6, 'nature'], [3, 'nature']],
  straight: [[10, 'fire'], [9, 'arcane'], [8, 'frost'], [7, 'nature'], [6, 'fire']],
  three_of_a_kind: [[9, 'fire'], [9, 'frost'], [9, 'arcane'], [6, 'nature', true], [2, 'fire', true]],
  two_pair: [[11, 'frost'], [11, 'arcane'], [5, 'fire'], [5, 'nature'], [3, 'frost', true]],
  pair: [[7, 'fire'], [7, 'frost'], [12, 'nature', true], [8, 'arcane', true], [3, 'fire', true]],
  high_card: [[14, 'arcane'], [10, 'fire', true], [7, 'nature', true], [5, 'frost', true], [2, 'fire', true]],
};
