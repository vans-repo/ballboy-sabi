/**
 * Caption templates for the publish batches (automation step 2). Edit the
 * wording here: one template per batch type per platform.
 *
 * Placeholders, filled in from the site's data:
 *   {md}        matchday number, e.g. 15
 *   {day}       first kick-off day (WAT), e.g. "Sat 5 Dec"
 *   {count}     how many matches are on the cards
 *   {fixtures}  one line per match: "Enyimba v Barau"
 *   {results}   one line per match: "Enyimba 2–1 Barau"
 *   {called}    how many of those results the Ballboy called
 *   {total}     results in the whole matchday (summary only)
 *   {topFan}    "Top fan: Ada with 9 points." or nothing (summary only)
 *
 * Rules (checked before a batch is created; a batch that breaks one fails
 * and you get told):
 *  - no betting words (see lib/publish/banned.ts);
 *  - X: 280 characters at most, and no links (X charges more for posts with one);
 *  - Instagram: "link in bio" for the site, a few hashtags.
 */
export const CAPTIONS = {
  preview: {
    x: "NPFL Matchday {md} starts {day}. The Ballboy's chances for all {count} matches are in. Can you beat the Ballboy? #NPFL",
    ig: "NPFL Matchday {md} starts {day}.\n\nThe Ballboy's chances for every match:\n{fixtures}\n\nThink you know better? Make your picks in Beat the Ballboy before kick-off. Free to play, link in bio.\n\n#NPFL #NigerianFootball #NaijaFootball",
  },
  results: {
    x: "NPFL Matchday {md}: {count} new results in, and the Ballboy called {called} of them. Swipe through the scores. #NPFL",
    ig: "NPFL Matchday {md} results:\n{results}\n\nThe Ballboy called {called} of {count}. How did your picks do? Play Beat the Ballboy, free, link in bio.\n\n#NPFL #NigerianFootball #NaijaFootball",
  },
  summary: {
    x: "Matchday {md} is done. The Ballboy called {called} of {total} results. {topFan} Next matchday, can you beat the Ballboy? #NPFL",
    ig: "Matchday {md} is done: the Ballboy called {called} of {total} results.\n\n{topFan}\n\nThink you can do better next matchday? Beat the Ballboy is free to play, link in bio.\n\n#NPFL #NigerianFootball #NaijaFootball",
  },
} as const;

export const X_MAX = 280;
