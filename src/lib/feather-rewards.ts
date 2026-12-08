// What every game pays in feathers, in one place.
//
// The rule: a minute of good play earns about the same whichever game it is,
// roughly FEATHERS_A_MINUTE. Prizes cost 100 to 250 feathers, so a prize is
// twenty minutes to an hour of play, sooner with the daily gift, the spin
// wheel and Park Hunt.
//
// Before this file each game had its own number: Letter Pop gave one feather
// for five words (about one a minute), Feather Match up to five for a
// fifteen-second level, and Feather Run counted every feather caught on the
// road (sixty or more in a minute).

/** What a minute of good play is worth. The numbers below are set from this. */
export const FEATHERS_A_MINUTE = 5;

/** Letter Pop: a feather for each word. A two-minute round is about 6 to 12 words. */
export const LETTER_POP_WORDS_PER_FEATHER = 1;

/**
 * Feather Match: paid for winning a level. A level is 15 to 30 seconds of
 * sorting plus choosing it and the cheer after (about 35 to 45 seconds all
 * in); the harder ones are lost more often, so they pay more.
 */
export const FEATHER_MATCH_REWARD = { easy: 2, medium: 3, hard: 4, expert: 6 } as const;

/** Feather Pile: the first time a level is cleared (a level is about a minute; every fifth is a big one). */
export function pileReward(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return Math.min(6, 3 + Math.floor((l - 1) / 5)) + (l % 5 === 0 ? 3 : 0);
}
/** Feather Pile: clearing a level again. */
export const PILE_REPLAY_REWARD = 2;

/** Feather Run: how many feathers caught on the road make one feather to keep. */
export const RUN_CAUGHT_PER_FEATHER = 15;
/** Feather Run: the most one run can pay (a run is a minute or two). */
export const RUN_MAX_REWARD = 10;
/** Feather Run: what a run pays, from the feathers caught on the road (spelling a word adds to that count). */
export function runReward(caught: number): number {
  if (!Number.isFinite(caught) || caught <= 0) return 0;
  return Math.min(RUN_MAX_REWARD, Math.max(1, Math.round(caught / RUN_CAUGHT_PER_FEATHER)));
}

/** The most a game may add in one go. Anything larger is not a game result. */
export const MAX_GAME_AWARD = 40;
