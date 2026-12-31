import test from 'node:test';
import assert from 'node:assert/strict';
import { RELIC_POOL } from '../src/game/data.ts';
import {
  STARTING_CURIOS, applyEvent, completeProfile, dailyStreak, exportProfileCode, hasFinishedRun,
  hasRunChoices, importProfileCode, newProfile, omenReward, parseProfile,
  unlockNote,
} from '../src/game/progress.ts';
import { STARTING_REAGENTS } from '../src/game/reagents.ts';
import { ROMAN } from '../src/game/rules.ts';
import { discardCards, openShop, playCards, scoreCards, sellCurio } from '../src/game/run.ts';
import { catalogue } from '../src/game/runState.ts';
import { begin, first, seeded, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

test('play unlocks the Apothecary and the reagents it teaches', () => {
  const fight = { type: 'fight-won', tier: 'normal', second: true, lethalCards: 5, playsLeft: 1, discardsLeft: 3 };
  const { profile, unlocked: won } = applyEvent(newProfile(), { ...fight, lethalKind: 'flush', heldFaces: 3 });
  assert.deepEqual(won.map((u) => u.id), ['ward-breaker', 'apothecary', 'chimera-blood', 'warding-thread']);
  assert.ok(applyEvent(newProfile(), { type: 'holdings', curios: 0, gold: 20, tomes: 0 }).profile.curios.includes('minting-die'));
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const older = parseProfile({ ...newProfile(), reagents: undefined, mechanics: ['tomes'] });
  assert.deepEqual([older.reagents, older.mechanics], [STARTING_REAGENTS, ['apothecary', 'tomes']]);
});

test('playing one kind of hand repeatedly unlocks the Echo Pin', () => {
  let run = { ...begin(), enemyHp: 9999 };
  const again = { type: 'play', kind: 'pair', cardsPlayed: 2, elementCount: 1, straightsThisRun: 0, streak: 4 };
  assert.ok(!applyEvent(newProfile(), again).profile.reagents.includes('brass-pin'), 'no reagent before its shelf');
  let profile = { ...newProfile(), mechanics: ['apothecary'] };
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
    }, { profile: newProfile(), got: [] }).got;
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

  const won = (event) => applyEvent(newProfile(), { type: 'fight-won', tier: 'boss', lethalCards: 1, playsLeft: 0, discardsLeft: 0, ...event }).profile;
  assert.ok(won({ goldOnWin: 1 }).curios.includes('beggars-bowl'));
  assert.ok(!won({ goldOnWin: 1, tier: 'normal' }).curios.includes('beggars-bowl'));
  assert.ok(!won({ goldOnWin: 2 }).curios.includes('beggars-bowl'));
  const shelved = { ...newProfile(), mechanics: ['apothecary'] };
  assert.ok(applyEvent(shelved, { type: 'fight-won', tier: 'boss', discarded: 0 }).profile.reagents.includes('iron-pin'));
});

test('a harder deed never takes back what an older profile has', () => {
  const earned = ['assayers-scale', 'beggars-bowl', 'curators-seal', 'court-mirror', 'herbarium', 'mimics-tooth', 'prismatic-lens', 'siphon-vial'];
  const old = { ...newProfile(), curios: [...STARTING_CURIOS, ...earned], reagents: [...STARTING_REAGENTS, 'brass-pin', 'iron-pin'], decks: ['vellum', 'porcelain'], table: 'peacock' };
  const now = parseProfile(JSON.parse(JSON.stringify(old)));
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
  const rewards = [['curio', 'weathervane'], ['curio', 'mirror-frame'], ['deck', 'marginalia'], ['curio', 'clockwork-key'], ['curio', 'null-prism'], ['deck', 'reliquary']];
  const earned = (r) => r.unlocked.filter((u) => u.kind === 'curio' || u.kind === 'deck').map((u) => [u.kind, u.id]);
  const win = (omen, more) => ({ type: 'run-won', deck: 'vellum', omen, ...more });
  let profile = { ...newProfile(), mechanics: ['apothecary', 'tomes', 'traits', 'omens'], decks: ['vellum', 'lodestone'], omen: 1 };
  assert.deepEqual(earned(applyEvent(profile, win(0))), [], 'a win with no Omen');
  assert.deepEqual(earned(applyEvent(profile, { type: 'run-lost', deck: 'vellum', omen: 1, act: 3, bestDamage: 90 })), [], 'a loss');
  assert.deepEqual(earned(applyEvent(newProfile(), win(2, { dailyDate: '2026-04-06' }))), [['deck', 'lodestone']], 'a Daily Deal before Omens are open');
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
  assert.ok(catalogue(begin(), won.profile).curios.includes('wager-coin'));
});

test('Daily Deal Omens advance one at a time, lost Dailies keep dailyDate, and Porcelain opens the Apothecary', () => {
  const atOmen1 = { ...newProfile(), mechanics: ['traits', 'omens'], omen: 1 };
  const dailyWin = applyEvent(atOmen1, { type: 'run-won', deck: 'vellum', omen: 2, dailyDate: '2026-04-06' });
  assert.equal(dailyWin.profile.omen, 2, 'Omen II is not skipped');
  assert.deepEqual(dailyWin.unlocked.filter((u) => u.kind === 'omen').map((u) => u.id), ['2']);

  const dailyLoss = applyEvent(newProfile(), {
    type: 'run-lost', deck: 'vellum', omen: 1, act: 2, bestDamage: 120, seed: 'ABCD12', dailyDate: '2026-04-06',
  }).profile;
  assert.equal(dailyLoss.stats.history[0].dailyDate, '2026-04-06');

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
  const ids = (event) => applyEvent(newProfile(), event).unlocked.map((u) => u.id);
  assert.ok(ids({ type: 'discard', count: 4, oneElement: true }).includes('lingering-censer'));
  assert.ok(!ids({ type: 'discard', count: 4, oneElement: false }).includes('lingering-censer'));
});

test('a Daily Deal streak outlasts the thirty detailed records, including after restore', () => {
  let profile = newProfile();
  for (let day = 1; day <= 31; day++) {
    const dailyDate = `2027-01-${String(day).padStart(2, '0')}`;
    profile = applyEvent(profile, { type: 'run-won', deck: 'vellum', omen: 0, dailyDate }).profile;
  }
  assert.equal(profile.stats.dailies.length, 30);
  assert.equal(dailyStreak(profile, '2027-01-31'), 31);
  assert.equal(dailyStreak(importProfileCode(exportProfileCode(profile)), '2027-02-01'), 31);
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
  const lost = { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9, traits: true, seed: 'THIN-1', challenge: 'minimalist' };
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
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((level) => omenReward(level).id), ['weathervane', 'mirror-frame', 'marginalia', 'clockwork-key', 'null-prism', 'reliquary']);
  assert.equal(omenReward(3).kind, 'deck');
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

test('tables credit previous milestones, survive backups and never equip a locked board', () => {
  const lost = { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9 };
  const { profile, unlocked } = applyEvent(newProfile(), lost);
  assert.deepEqual(unlocked.filter(u => u.kind === 'table').map(u => u.id), ['midnight']);
  assert.equal(profile.table, undefined);
  assert.equal(parseProfile({ ...profile, table: 'moth' }).table, undefined);
  assert.equal(parseProfile({ ...profile, table: 'missing' }).table, undefined);
  for (const table of ['felt', 'velvet', 'midnight', 'imperial', 'walnut', 'peacock', 'hearth', 'oak', 'forest', 'birds', 'moth', 'wishes', 'garnet', 'orchard', 'keep', 'ember', 'stars']) {
    assert.equal(parseProfile({ ...completeProfile(), table }).table, table);
  }
  const restored = importProfileCode(exportProfileCode({ ...profile, table: 'midnight' }));
  assert.equal(restored.table, 'midnight');
  const again = applyEvent(restored, lost);
  assert.equal(again.profile.table, 'midnight');
  assert.ok(!again.unlocked.some(u => u.kind === 'table'));
});

test('miniature tables require their own collection milestone even after a restore', () => {
  const all = completeProfile();
  for (const [table, field, count] of [
    ['wishes', 'reagents', 15], ['garnet', 'enemies', 15], ['orchard', 'curios', 45],
    ['keep', 'decks', 5], ['ember', 'enemies', 20], ['stars', 'curios', 50],
  ]) {
    const profile = { ...newProfile(), table };
    const collection = [...new Set([...(profile[field] ?? []), ...all[field]])];
    assert.equal(parseProfile({ ...profile, [field]: collection.slice(0, count - 1) }).table, undefined);
    assert.equal(parseProfile({ ...profile, [field]: collection.slice(0, count) }).table, table);
  }
});

test('plain tables recognize a first defeat of an enemy and a collection of 30 Curios', () => {
  const first = newProfile();
  const event = { type: 'fight-won', tier: 'normal', enemyId: completeProfile().enemies[0] };
  const { profile, unlocked } = applyEvent(first, event);
  assert.ok(unlocked.some(u => u.kind === 'table' && u.id === 'velvet'));
  assert.ok(!applyEvent(profile, event).unlocked.some(u => u.kind === 'table'));
  const rest = completeProfile().curios.filter(id => !first.curios.includes(id) && id !== 'minting-die');
  const almost = { ...profile, curios: [...first.curios, ...rest].slice(0, 29) };
  assert.equal(parseProfile({ ...almost, table: 'peacock' }).table, undefined);
  const earned = applyEvent(almost, { type: 'holdings', curios: 0, gold: 20, tomes: 0 });
  assert.ok(earned.unlocked.some(u => u.kind === 'table' && u.id === 'peacock'));
});

test('retired tables fall back to Green Felt without losing the saved collection', () => {
  const profile = completeProfile();
  for (const table of ['fox', 'stag', 'hide', 'wyrm', 'jade']) {
    const restored = importProfileCode(exportProfileCode({ ...profile, table }));
    assert.deepEqual(restored, parseProfile(profile));
    assert.equal(restored.table, undefined);
  }
});

test('decorated cloths reward Act III, ten distinct enemies and forty Curios', () => {
  const all = completeProfile();
  const profile = { ...newProfile(), enemies: all.enemies.slice(0, 9) };
  for (const table of ['hearth', 'oak', 'forest']) {
    assert.equal(parseProfile({ ...profile, table }).table, undefined);
  }
  const fight = { type: 'fight-won', tier: 'normal', act: 3, enemyId: all.enemies[9] };
  const result = applyEvent(profile, fight);
  assert.deepEqual(result.unlocked.filter(u => u.kind === 'table').map(u => u.id), ['hearth', 'oak']);
  assert.ok(!applyEvent(result.profile, fight).unlocked.some(u => u.kind === 'table'));
  for (const count of [39, 40]) {
    const curios = [...new Set([...profile.curios, ...all.curios])].slice(0, count);
    const restored = parseProfile({ ...profile, curios, table: 'forest' });
    assert.equal(restored.table, count === 40 ? 'forest' : undefined);
  }
});

test('decorated tables inherit equipped fabrics on restore and still require the original deed', () => {
  for (const [table, current] of [['chestnut', 'oak'], ['moss', 'forest'], ['mulberry', 'moth']]) {
    assert.equal(importProfileCode(exportProfileCode({ ...completeProfile(), table })).table, current);
    assert.equal(parseProfile({ ...newProfile(), table }).table, undefined);
  }
});

test('a fourth deck earns Swallow Cloth once', () => {
  const profile = { ...newProfile(), decks: ['vellum', 'iron', 'nacre'] };
  assert.equal(parseProfile({ ...profile, table: 'birds' }).table, undefined);
  const win = { type: 'run-won', deck: 'vellum', omen: 0 };
  const result = applyEvent(profile, win);
  assert.ok(result.unlocked.some(u => u.kind === 'table' && u.id === 'birds'));
  assert.equal(parseProfile({ ...result.profile, table: 'birds' }).table, 'birds');
  assert.ok(!applyEvent(result.profile, win).unlocked.some(u => u.id === 'birds'));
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
  const profile = { ...newProfile(), mechanics: ['apothecary'] };
  assert.ok(applyEvent(profile, finish.events.find(e => e.type === 'fight-won')).profile.reagents.includes('chimera-blood'));
});
