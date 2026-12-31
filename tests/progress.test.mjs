import test from 'node:test';
import assert from 'node:assert/strict';
import { RELIC_POOL } from '../src/game/data.ts';
import { BOSSES } from '../src/game/enemies.ts';
import {
  CURIO_CONDITIONS, DECK_CONDITIONS, REAGENT_CONDITIONS, STARTING_CURIOS, TURNS, applyEvent, completeProfile, exportProfileCode, hasFinishedRun,
  hasRunChoices, howToFind, importProfileCode, newProfile, omenReward, parseProfile, TABLES,
  unlockNote,
} from '../src/game/progress.ts';
import { STARTING_REAGENTS } from '../src/game/reagents.ts';
import { ROMAN } from '../src/game/rules.ts';
import { discardCards, openShop, playCards, scoreCards, sellCurio } from '../src/game/run.ts';
import { begin, first, seeded, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

/** A profile that has finished enough runs for every deed to count. */
const seasoned = () => ({ ...newProfile(), tables: ['midnight'], stats: { ...newProfile().stats, finished: TURNS.length } });
/** A profile as it was saved before tables and finished runs were kept. */
const before = ({ tables: _, stats: { finished: __, ...stats }, ...profile }) => ({ ...profile, stats });

test('play unlocks the Apothecary and the reagents it teaches', () => {
  const fight = { type: 'fight-won', tier: 'normal', second: true, lethalCards: 5, playsLeft: 1, discardsLeft: 3 };
  const { profile, unlocked: won } = applyEvent(seasoned(), { ...fight, lethalKind: 'flush', heldFaces: 3 });
  assert.deepEqual(won.map((u) => u.id), ['ward-breaker', 'apothecary', 'chimera-blood', 'warding-thread']);
  assert.ok(applyEvent(seasoned(), { type: 'holdings', curios: 0, gold: 20, tomes: 0 }).profile.curios.includes('minting-die'));
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const older = parseProfile({ ...newProfile(), reagents: undefined, mechanics: ['tomes'] });
  assert.deepEqual([older.reagents, older.mechanics], [STARTING_REAGENTS, ['apothecary', 'tomes']]);
});

test('playing one kind of hand repeatedly unlocks the Echo Pin', () => {
  let run = { ...begin(), enemyHp: 9999 };
  const again = { type: 'play', kind: 'pair', cardsPlayed: 2, elementCount: 1, straightsThisRun: 0, streak: 4 };
  assert.ok(!applyEvent(seasoned(), again).profile.reagents.includes('brass-pin'), 'no reagent before its shelf');
  let profile = { ...seasoned(), mechanics: ['apothecary'] };
  for (let i = 0; i < 4; i++) {
    assert.ok(!profile.reagents.includes('brass-pin'));
    run = { ...run, turnsLeft: 4 };
    const play = playCards(run, first(run), seeded());
    run = play.run;
    for (const e of play.events) ({ profile } = applyEvent(profile, e));
  }
  assert.ok(profile.reagents.includes('brass-pin'));
});

test('early Curios wait for the play they reward, not for one that happens by itself', () => {
  const run = { ...begin(), relics: [] };
  const ids = (cards, change = {}) => {
    const hand = run.hand.map((c, i) => ({ ...c, ...cards[i] }));
    const { events } = playCards({ ...run, ...change, hand }, hand.slice(0, cards.length).map((c) => c.id), seeded());
    return events.reduce(({ profile, got }, e) => {
      const next = applyEvent(profile, e);
      return { profile: next.profile, got: [...got, ...next.unlocked.map((u) => u.id)] };
    }, { profile: seasoned(), got: [] }).got;
  };
  const cards = (ranks, elements, more) => ranks.map((rank, i) => ({ rank, element: elements[i % elements.length], ...more }));
  const mixed = ['fire', 'frost', 'nature', 'arcane'];
  const [lasting, falls] = [{ enemyHp: 1e6 }, { enemyHp: 1 }];

  assert.ok(ids(cards([14, 5, 7, 9, 3], ['fire']), falls).includes('mimics-tooth'));
  assert.ok(!ids(cards([13, 5, 7, 9, 3], ['fire']), falls).includes('mimics-tooth'), 'no Ace');
  assert.ok(!ids(cards([14, 14, 14], mixed), falls).includes('mimics-tooth'), 'three cards');
  assert.ok(!ids(cards([14, 5, 7, 9, 3], ['fire']), lasting).includes('mimics-tooth'), 'the enemy still stands');

  assert.ok(ids(cards([9, 9, 4, 4], mixed), { ...falls, encounterIndex: 2 }).includes('prismatic-lens'));
  assert.ok(!ids(cards([9, 9, 4, 4], mixed), falls).includes('prismatic-lens'), 'not a boss');
  assert.ok(!ids(cards([9, 9, 4, 4], ['fire', 'frost']), { ...falls, encounterIndex: 2 }).includes('prismatic-lens'), 'two elements');

  assert.ok(ids(cards([9, 9], mixed, { treatment: 'gilded' }), lasting).includes('assayers-scale'));
  assert.ok(!ids(cards([9, 9, 4, 4], mixed), lasting).includes('assayers-scale'), 'nothing gilded');

  assert.ok(ids(cards([12, 12, 11, 11], mixed), lasting).includes('court-mirror'));
  assert.ok(!ids(cards([12, 12, 12], mixed), lasting).includes('court-mirror'), 'three Faces');

  const won = (event) => applyEvent(seasoned(), { type: 'fight-won', tier: 'boss', lethalCards: 1, playsLeft: 0, discardsLeft: 0, ...event }).profile;
  assert.ok(won({ goldOnWin: 1 }).curios.includes('beggars-bowl'));
  assert.ok(!won({ goldOnWin: 1, tier: 'normal' }).curios.includes('beggars-bowl'));
  assert.ok(!won({ goldOnWin: 2 }).curios.includes('beggars-bowl'));
  const shelved = { ...seasoned(), mechanics: ['apothecary'] };
  assert.ok(applyEvent(shelved, { type: 'fight-won', tier: 'boss', discarded: 0 }).profile.reagents.includes('iron-pin'));
});

test('a harder deed never takes back what an older profile has', () => {
  const earned = ['assayers-scale', 'beggars-bowl', 'curators-seal', 'court-mirror', 'herbarium', 'mimics-tooth', 'prismatic-lens', 'siphon-vial'];
  const old = { ...newProfile(), curios: [...STARTING_CURIOS, ...earned], reagents: [...STARTING_REAGENTS, 'brass-pin', 'iron-pin'], decks: ['vellum', 'porcelain'], table: 'peacock' };
  const now = parseProfile(JSON.parse(JSON.stringify(before(old))));
  assert.deepEqual([now.curios, now.reagents, now.decks, now.table], [old.curios, old.reagents, old.decks, old.table]);
});

test('Mimic’s Tooth copies the highest scoring card’s Power onto all scoring cards', () => {
  const flush = [2, 4, 6, 8, 14].map((rank, i) => ({ id: `m${i}`, uid: `m${i}`, rank, element: 'fire' }));
  const dealt = begin();
  const base = { ...dealt, enemyHp: 1e6, hand: flush, template: [...dealt.template, ...flush] };
  const plain = playCards({ ...base, relics: [] }, flush.map((c) => c.id), seeded());
  const mimic = playCards({ ...base, relics: RELIC_POOL.filter((r) => r.id === 'mimics-tooth') }, flush.map((c) => c.id), seeded());
  assert.equal(mimic.score.cardPower, 11 * 5);
  assert.ok(mimic.score.cardPower > plain.score.cardPower);
  assert.ok(mimic.score.scoringCurios.includes('mimics-tooth'));
});

test('gold is reported however it is earned', () => {
  const earns = ({ events }) =>
    events.some((e) => e.type === 'holdings' && e.gold >= 20);
  const run = { ...begin(), enemyHp: 9999, gold: 19 };
  const changed = (change) => ({ ...run, hand: run.hand.map((c) => ({ ...c, ...change })) });
  assert.ok(!earns(playCards(run, first(run), seeded())));
  assert.ok(earns(playCards(changed({ treatment: 'gilded' }), first(run), seeded())));
  assert.ok(earns(discardCards(changed({ pin: 'copper' }), first(run), seeded())));
  const relic = RELIC_POOL[0];
  assert.ok(earns(sellCurio({ ...run, phase: 'shop', relics: [relic] }, relic.id)));
});

test('Lone Wolf needs a single card played, not just one that scores', () => {
  const run = { ...begin(), relics: RELIC_POOL.filter((r) => r.id === 'lone-wolf') };
  const king = { ...run.hand[0], rank: 13 };
  const triggers = (...cards) => scoreCards(run, cards).relicTriggers.length;
  assert.equal(triggers(king), 1);
  assert.equal(triggers({ ...king, treatment: 'fossil' }), 1);
  assert.equal(triggers(king, { ...run.hand[1], rank: 2 }), 0);
});

test('profile backup export and import round-trip cleanly and reject garbage', () => {
  let profile = applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0, seed: 'ABCD-1234' }).profile;
  const code = exportProfileCode(profile);
  assert.ok(code.startsWith('CURIOSA1:'));
  assert.deepEqual(importProfileCode(code), profile);
  for (const broken of [{ version: 1 }, { ...profile, stats: {} }, { ...profile, decks: null }, { ...profile, curios: [null] }]) {
    assert.equal(importProfileCode(exportProfileCode(broken)), null);
  }
  assert.equal(importProfileCode('not-a-code'), null);
  assert.equal(importProfileCode('CURIOSA1:!!!invalid!!!'), null);
});

test('every unlock says how it was earned', () => {
  const won = applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0 });
  for (const u of won.unlocked) assert.ok(unlockNote(u), u.name);
  assert.equal(unlockNote({ kind: 'curio', id: 'obsidian-hourglass' }), 'Finish a fight on your final play.');
});

test('the title screen adds choices only once there are some', () => {
  const fresh = newProfile();
  assert.deepEqual([hasFinishedRun(fresh), hasRunChoices(fresh)], [false, false]);
  const begun = { ...fresh, stats: { ...fresh.stats, runs: 1 } };
  assert.equal(hasFinishedRun(begun), false, 'starting a run is not finishing one');

  const ahead = applyEvent(begun, { type: 'fight-won', act: 1, tier: 'normal', enemyId: 'spore-cap', enemyTraits: [] }).profile;
  assert.equal(ahead.stats.bestAct, 1);
  assert.equal(hasFinishedRun(ahead), false, 'winning a fight is not finishing a run');
  assert.equal(hasFinishedRun(completeProfile()), true);

  const lost = applyEvent(fresh, { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 40 }).profile;
  assert.deepEqual([hasFinishedRun(lost), hasRunChoices(lost)], [true, false]);
  const won = applyEvent(fresh, { type: 'run-won', deck: 'vellum', omen: 0 }).profile;
  assert.deepEqual([hasFinishedRun(won), hasRunChoices(won)], [true, true]);
});

test('the first win at each Omen opens one thing, and nothing else opens it', () => {
  const rewards = [['deck', 'marginalia'], ['curio', 'mirror-frame'], ['curio', 'weathervane'], ['curio', 'clockwork-key'], ['curio', 'null-prism'], ['deck', 'reliquary']];
  const earned = (r) => r.unlocked.filter((u) => u.kind === 'curio' || u.kind === 'deck').map((u) => [u.kind, u.id]);
  const win = (omen) => ({ type: 'run-won', deck: 'vellum', omen });
  let profile = { ...newProfile(), mechanics: ['apothecary', 'tomes', 'omens'], decks: ['vellum', 'lodestone'], omen: 1 };
  assert.deepEqual(earned(applyEvent(profile, win(0))), [], 'a win with no Omen');
  assert.deepEqual(earned(applyEvent(profile, { type: 'run-lost', deck: 'vellum', omen: 1, act: 3, bestDamage: 90 })), [], 'a loss');
  assert.deepEqual(earned(applyEvent(newProfile(), win(2))), [['deck', 'lodestone']], 'an Omen before any are open');
  rewards.forEach((reward, i) => {
    const won = applyEvent(profile, win(i + 1));
    assert.deepEqual(earned(won), [reward]);
    assert.equal(unlockNote({ kind: reward[0], id: reward[1] }), `Win a run at Omen ${ROMAN[i + 1]}.`);
    assert.deepEqual(earned(applyEvent(won.profile, win(i + 1))), [], 'only once');
    profile = won.profile;
  });
});

test('Gambler’s Mark comes from All In, and is then sold in any run', () => {
  const won = applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0, challenge: 'all-in' });
  assert.ok(won.profile.curios.includes('wager-coin'));
  assert.ok(!applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0, challenge: 'minimalist' }).profile.curios.includes('wager-coin'));
  });

test('anyone who had won before Omens opened with a first win has them now', () => {
  const old = { ...newProfile(), mechanics: ['apothecary', 'tomes', 'traits'], stats: { ...newProfile().stats, wins: 1 } };
  const now = parseProfile(old);
  assert.deepEqual([now.mechanics, now.omen], [['apothecary', 'tomes', 'omens'], 1]);
  assert.equal(parseProfile(newProfile()).omen, 0);
});

test('Omens advance one at a time, and Porcelain opens the Apothecary', () => {
  const atOmen1 = { ...newProfile(), mechanics: ['omens'], omen: 1 };
  const ahead = applyEvent(atOmen1, { type: 'run-won', deck: 'vellum', omen: 2 });
  assert.equal(ahead.profile.omen, 2, 'Omen II is not skipped');
  assert.deepEqual(ahead.unlocked.filter((u) => u.kind === 'omen').map((u) => u.id), ['2']);

  const porcelain = begin({ deck: 'porcelain' });
  const shop = openShop(win(porcelain).run, { curios: STARTING_CURIOS, mechanics: [], reagents: STARTING_REAGENTS }, seeded()).run;
  assert.ok(shop.specimen, 'Porcelain still offers a specimen before Apothecary is unlocked');
});

test('parseProfile sanitizes malformed omen, deckWins, bestHand, and history fields', () => {
  const dirty = parseProfile({
    version: 1,
    omen: 2.7,
    stats: {
      runs: 3,
      wins: 1,
      deckWins: ['bad'],
      bestHand: { damage: 500, kind: 'not_a_hand', deck: 'not_a_deck' },
      history: [null, { deck: 'bad', omen: 0, won: true, act: 3, bestDamage: 10 }, { deck: 'vellum', omen: 1.9, won: true, act: 3, bestDamage: 250 }],
    },
  });
  assert.equal(dirty.omen, 2);
  assert.deepEqual(dirty.stats.deckWins, {});
  assert.equal(dirty.stats.bestHand, undefined);
  assert.equal(dirty.stats.history.length, 1);
  assert.equal(dirty.stats.history[0].omen, 1);
});

test('parseProfile drops names every object carries', () => {
  for (const name of ['constructor', 'toString', 'valueOf']) {
    const dirty = parseProfile({
      version: 1,
      decks: [name],
      reagents: [name],
      challengeClears: [name],
      stats: {
        deckWins: { [name]: 2 },
        bestHand: { damage: 500, kind: name, deck: name },
        history: [{ deck: name, omen: 0, won: true, act: 3, bestDamage: 10 }, { deck: 'vellum', challenge: name, omen: 0, won: true, act: 3, bestDamage: 10 }],
      },
    });
    assert.ok(!JSON.stringify(dirty).includes(name), name);
    assert.ok(!Object.hasOwn(dirty.stats.deckWins, name));
  }
});

test('Lingering Censer is earned by the discard it rewards', () => {
  const ids = (event) => applyEvent(seasoned(), event).unlocked.map((u) => u.id);
  assert.ok(ids({ type: 'discard', count: 4, oneElement: true }).includes('lingering-censer'));
  assert.ok(!ids({ type: 'discard', count: 4, oneElement: false }).includes('lingering-censer'));
});

test('a Curio keeps the highest Omen it has been carried to a win at', () => {
  const carried = { ...begin(), omen: 2, encounterIndex: 8, relics: [curio('ember-signet'), curio('metronome')] };
  const event = win(carried).events.at(-1);
  assert.deepEqual(event.curios, ['ember-signet', 'metronome']);
  let { profile } = applyEvent(newProfile(), event);
  ({ profile } = applyEvent(profile, { ...event, omen: 0, curios: ['ember-signet', 'sundial'] }));
  assert.deepEqual(profile.stats.curioBestOmen, { 'ember-signet': 2, metronome: 2, sundial: 0 });
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const odd = { ...profile, stats: { ...profile.stats, curioBestOmen: { 'ember-signet': 99, nonsense: 3, sundial: 'x' } } };
  assert.deepEqual(parseProfile(odd).stats.curioBestOmen, { 'ember-signet': 6 });
  assert.equal(newProfile().stats.curioBestOmen, undefined);
});

test('the ledger keeps which challenge a run was, so a replay deals the same one', () => {
  const lost = { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9, seed: 'THIN-1', challenge: 'minimalist' };
  const { profile } = applyEvent(newProfile(), lost);
  assert.equal(parseProfile(JSON.parse(JSON.stringify(profile))).stats.history[0].challenge, 'minimalist');
  profile.stats.history[0].challenge = 'unknown';
  assert.equal(parseProfile(profile).stats.history[0].challenge, undefined);
});

test('New Run deals straight away until there is a deck or an Omen to choose', () => {
  const reachedAct3 = applyEvent(newProfile(), { type: 'run-lost', deck: 'vellum', omen: 0, act: 3, bestDamage: 120 }).profile;
  assert.equal(hasRunChoices(reachedAct3), false);
  assert.equal(hasRunChoices({ ...newProfile(), decks: ['vellum', 'iron'] }), true);
  assert.equal(hasRunChoices({ ...newProfile(), omen: 1 }), true);
});

test('each Omen names what its first win opens', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((level) => omenReward(level).id), ['marginalia', 'mirror-frame', 'weathervane', 'clockwork-key', 'null-prism', 'reliquary']);
  assert.equal(omenReward(1).kind, 'deck');
});

test('the ledger preserves a final hand across backups and reads older entries', () => {
  const run = begin();
  const lost = playCards({ ...run, turnsLeft: 1, enemyHp: 5000 }, first(run));
  const loss = lost.events.find(e => e.type === 'run-lost');
  assert.equal(loss.finalHand, 'high_card');
  const profile = applyEvent(newProfile(), loss).profile;
  const record = profile.stats.history[0];
  assert.equal(parseProfile(profile).stats.history[0].finalHand, 'high_card');
  for (const value of [undefined, 'missing', 'constructor']) {
    const older = parseProfile({ ...profile, stats: { ...profile.stats, history: [{ ...record, finalHand: value }] } });
    assert.equal(older.stats.history[0].finalHand, undefined);
    assert.equal(older.stats.history[0].seed, record.seed);
  }
});

test('a deed counts only once its turn has come, and says so until then', () => {
  const deeds = [...CURIO_CONDITIONS, ...REAGENT_CONDITIONS, ...DECK_CONDITIONS].map((c) => c.id);
  assert.deepEqual(TURNS.flat().filter((id) => !deeds.includes(id)), [], 'every turn belongs to a deed');
  assert.equal(new Set(TURNS.flat()).size, TURNS.flat().length, 'one turn each');
  assert.ok(TURNS.every((ids) => ids.length <= 3), 'no run opens many at once');

  const fork = CURIO_CONDITIONS.find((c) => c.id === 'resonant-tuning-fork');
  const turn = TURNS.findIndex((ids) => ids.includes(fork.id));
  const after = (finished) => ({ ...newProfile(), stats: { ...newProfile().stats, runs: 40, finished } });
  const four = { type: 'play', kind: 'four_of_a_kind', cardsPlayed: 4 };
  assert.ok(!applyEvent(after(turn - 1), four).profile.curios.includes(fork.id), 'starting runs over does not hurry it');
  assert.ok(applyEvent(after(turn), four).profile.curios.includes(fork.id));
  assert.equal(howToFind(fork, after(turn - 1)), 'Can be found after 1 more finished run.');
  assert.equal(howToFind(fork, after(turn)), fork.condition);
  assert.equal(howToFind(CURIO_CONDITIONS.find((c) => c.id === 'mimics-tooth'), newProfile()), 'Can be found after 1 more finished run.');
  assert.equal(howToFind(fork, newProfile()), `Can be found after ${turn} more finished runs.`);
});

test('runs count as finished when they end, once each, and older profiles count every run begun', () => {
  const end = { deck: 'vellum', omen: 0, act: 1, bestDamage: 9 };
  let { profile } = applyEvent(newProfile(), { type: 'run-started', deck: 'vellum' });
  assert.equal(profile.stats.finished, 0);
  ({ profile } = applyEvent(profile, { type: 'run-lost', ...end }));
  ({ profile } = applyEvent(profile, { type: 'run-won', ...end }));
  ({ profile } = applyEvent(profile, { type: 'run-lost', ...end, endless: true }));
  assert.equal(profile.stats.finished, 2);
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const old = { ...newProfile(), stats: { ...newProfile().stats, runs: 23 } };
  assert.equal(parseProfile(before(old)).stats.finished, 23);
});

test('a profile from before tables were kept has every table its deeds had earned', () => {
  const all = completeProfile();
  const old = before({ ...newProfile(), enemies: all.enemies.slice(0, 15), mechanics: ['apothecary', 'tomes', 'omens'], omen: 1, table: 'garnet',
    curios: [...new Set([...STARTING_CURIOS, ...all.curios])].slice(0, 30), stats: { ...newProfile().stats, runs: 2, wins: 1, bestAct: 3, history: [] } });
  const now = parseProfile(old);
  assert.deepEqual([...now.tables].sort(), ['garnet', 'hearth', 'imperial', 'midnight', 'moth', 'oak', 'peacock', 'velvet', 'walnut']);
  assert.equal(now.table, 'garnet');
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(now))), now, 'and keeps them from then on');
  assert.deepEqual(importProfileCode(exportProfileCode(old)), now, 'as an old backup does');
});

test('tables survive backups and never equip a locked board', () => {
  const profile = { ...newProfile(), tables: ['midnight', 'missing'] };
  assert.deepEqual(parseProfile(profile).tables, ['midnight']);
  assert.equal(parseProfile({ ...profile, table: 'moth' }).table, undefined);
  assert.equal(parseProfile({ ...profile, table: 'missing' }).table, undefined);
  for (const { id } of TABLES) assert.equal(parseProfile({ ...completeProfile(), table: id }).table, id);
  assert.equal(importProfileCode(exportProfileCode({ ...profile, table: 'midnight' })).table, 'midnight');
});

test('each table comes once, with the deed it names', () => {
  const all = completeProfile();
  const got = (profile, event) => {
    const { profile: next, unlocked } = applyEvent(profile, event);
    assert.ok(!applyEvent(next, event).unlocked.some((u) => u.kind === 'table' && unlocked.some((o) => o.id === u.id)), 'only once');
    return unlocked.filter((u) => u.kind === 'table').map((u) => u.id);
  };
  const beat = (enemyId) => ({ type: 'fight-won', tier: 'normal', enemyId });
  const others = all.enemies.filter((id) => !BOSSES.some((b) => b.id === id));
  assert.deepEqual(got(newProfile(), beat(others[0])), ['velvet']);
  const owned = { ...newProfile(), tables: ['velvet'] };
  for (const [table, n] of [['walnut', 10], ['oak', 20], ['garnet', 30], ['ember', 40]]) {
    const tables = ['velvet', 'walnut', 'oak', 'garnet', 'ember'].filter((id) => id !== table);
    assert.deepEqual(got({ ...owned, tables, enemies: others.slice(0, n - 2) }, beat(others[n - 2])), []);
    assert.deepEqual(got({ ...owned, tables, enemies: others.slice(0, n - 1) }, beat(others[n - 1])), [table]);
  }
  assert.deepEqual(got({ ...owned, enemies: BOSSES.slice(0, 4).map((b) => b.id) }, beat(BOSSES[4].id)), ['imperial']);

  const win = { type: 'run-won', deck: 'vellum', omen: 0 };
  assert.deepEqual(got(newProfile(), win), []);
  assert.deepEqual(got({ ...newProfile(), stats: { ...newProfile().stats, wins: 1 } }, win), ['moth']);
  assert.deepEqual(got({ ...newProfile(), tables: ['moth'], stats: { ...newProfile().stats, wins: 3, deckWins: { iron: 2, nacre: 1 } } }, win), ['hearth']);
  assert.deepEqual(got({ ...newProfile(), stats: { ...newProfile().stats, finished: 4 } }, { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9 }), ['midnight']);
  assert.deepEqual(got({ ...newProfile(), decks: ['vellum', 'iron', 'nacre'] }, win), ['birds']);

  const more = all.curios.filter((id) => !STARTING_CURIOS.includes(id) && id !== 'minting-die');
  for (const [table, n] of [['peacock', 32], ['forest', 40], ['orchard', 45], ['stars', 50]]) {
    const tables = ['peacock', 'forest', 'orchard', 'stars'].filter((id) => id !== table);
    const profile = { ...seasoned(), tables: ['midnight', ...tables], curios: [...STARTING_CURIOS, ...more].slice(0, n - 1) };
    assert.deepEqual(got(profile, { type: 'holdings', curios: 0, gold: 20, tomes: 0 }), [table]);
  }
});

test('retired tables fall back to Green Felt without losing the saved collection', () => {
  const profile = completeProfile();
  for (const table of ['fox', 'stag', 'hide', 'wyrm', 'jade']) {
    const restored = importProfileCode(exportProfileCode({ ...profile, table }));
    assert.deepEqual(restored, parseProfile(profile));
    assert.equal(restored.table, undefined);
  }
});

test('decorated tables inherit equipped fabrics on restore and still require the original deed', () => {
  for (const [table, current] of [['chestnut', 'oak'], ['moss', 'forest'], ['mulberry', 'moth']]) {
    assert.equal(importProfileCode(exportProfileCode({ ...completeProfile(), table })).table, current);
    assert.equal(parseProfile({ ...newProfile(), table }).table, undefined);
  }
});

test('a profile from when unlocks waited under covers keeps them, and drops the covers', () => {
  const profile = newProfile();
  const old = { ...profile, curios: [...profile.curios, 'ward-breaker'], covered: ['curio:ward-breaker'] };
  const now = parseProfile(old);
  assert.ok(now.curios.includes('ward-breaker'));
  assert.equal('covered' in now, false);
});

test('Flush House grows the Chalice for Flush Five and both count for Flush rewards', () => {
  const base = begin({ seed: 'CHALICE' });
  const hand = base.hand.map((c, i) => ({ ...c, rank: i < 3 ? 9 : 7, element: 'fire', rubble: undefined, treatment: undefined }));
  // A plain opponent, so nothing it does changes the hand between the two Plays.
  const encounters = base.encounters.map((e, i) => (i ? e : { ...e, id: 'nobody' }));
  const run = { ...base, encounters, threat: null, enemyHp: 9999, hand, relics: [curio('elemental-chalice')] };
  const house = playCards(run, first(run, 5));
  assert.equal(house.score.patternKey, 'flush_house');
  assert.equal(house.score.totalMult, 28);
  const five = { ...house.run, enemyHp: 1, hand: house.run.hand.map(c => ({ ...c, rank: 9, element: 'fire' })) };
  const finish = playCards(five, first(five, 5));
  assert.equal(finish.score.patternKey, 'flush_five');
  assert.equal(finish.score.totalMult, 35.1);
  assert.equal(finish.events.find(e => e.type === 'play').flushesThisFight, 2);
  const profile = { ...seasoned(), mechanics: ['apothecary'] };
  assert.ok(applyEvent(profile, finish.events.find(e => e.type === 'fight-won')).profile.reagents.includes('chimera-blood'));
});
