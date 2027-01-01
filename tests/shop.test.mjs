import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDS, OPENERS, pickRandomShopRelics, STARTERS, RELIC_POOL } from '../src/game/data.ts';
import { STARTING_CURIOS } from '../src/game/progress.ts';
import { REAGENTS } from '../src/game/reagents.ts';
import { affinityRates } from '../src/game/traits.ts';
import {
  applyFromSatchel, applyShopReagent, bitterAhead, buyCurio, buyReagent, buySpecimen,
  curioStanding, enemyOf, fightRulesOf, interestFor, keepOpening, leaveCrate, openCrate, openShop, openingPicks, playCards,
  reagentPrice, reagentSellValue, raisedBetween, rerollShop, sellCurio, sellReagent, sellValue, startFight, startRun, studyTome, takeBack,
} from '../src/game/run.ts';
import { begin, first, seeded, unlocked, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

test('a win pays the bounty and unused plays, then the shop trades fairly', () => {
  const won = win(begin());
  const { run: shop, bounty } = openShop(won.run, unlocked, seeded());
  assert.equal(shop.gold, bounty.from + enemyOf(shop).rewardGold + 3);
  assert.deepEqual([shop.shopRelics.length, shop.shrineOffers.length, shop.apothecary.length], [3, 1, 2]);
  const bare = openShop(won.run, { ...unlocked, mechanics: [] }, seeded()).run;
  assert.deepEqual([bare.shrineOffers.length, bare.apothecary.length, bare.specimen], [0, 0, null]);

  const relic = shop.shopRelics[0];
  assert.equal(buyCurio({ ...shop, gold: 0 }, relic.id).run.relics.length, 0);
  const bought = buyCurio({ ...shop, gold: 20 }, relic.id).run;
  assert.deepEqual([bought.gold, bought.relics.length, bought.shopRelics[0]], [20 - relic.cost, 1, null]);
  assert.equal(sellCurio(bought, relic.id).run.gold, 20, 'what was just bought goes back for what it cost');
  assert.equal(sellCurio({ ...bought, paid: undefined }, relic.id).run.gold, bought.gold + Math.max(1, Math.floor(relic.cost / 2)));

  const [tome] = shop.shrineOffers;
  const studied = studyTome({ ...shop, gold: 20 }, tome.id).run;
  assert.equal(studied.pokerLevels[tome.patternKey], 2);
  assert.deepEqual(raisedBetween(shop, studied), { kind: tome.patternKey, from: 1, to: 2 });
  assert.equal(raisedBetween(studied, shop), null, 'taking a deal back raises nothing');
  assert.equal(studyTome(studied, tome.id).run, studied, 'a Tome is studied once');

  const rerolled = rerollShop({ ...shop, gold: 20 }, unlocked, seeded(9)).run;
  assert.deepEqual([rerolled.gold, rerolled.rerollCost, rerolled.restocked], [18, 3, 1]);
  assert.equal(rerolled.shrineOffers.length, 1);
  assert.notDeepEqual(rerolled.shrineOffers, shop.shrineOffers, 'Tomes restock too');
  const again = rerollShop(rerolled, unlocked, seeded(10)).run;
  assert.deepEqual([again.gold, again.rerollCost, again.restocked], [15, 4, 2]);
});

test('a reagent bought in the shop changes cards in the next fight, for good', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 20 };
  const offer = { id: 'x', reagent: 'gold-leaf', cost: 3, purchased: false };
  const carried = buyReagent({ ...shop, apothecary: [offer] }, 'x').run;
  assert.deepEqual([carried.gold, carried.satchel.length], [17, 1]);
  assert.equal(buyReagent({ ...shop, apothecary: [offer], satchel: ['brimstone', 'brimstone'] }, 'x').run.satchel.length, 2);

  const fight = startFight(carried, undefined, seeded(5));
  assert.equal(fight.encounterIndex, 1);
  const used = applyFromSatchel(fight, 0, first(fight, 2), seeded()).run;
  assert.equal(used.satchel.length, 0);
  assert.equal(used.template.filter((c) => c.treatment === 'gilded').length, 2);
  assert.equal(startFight(used, undefined, seeded()).encounterIndex, 2);
  assert.equal(playCards(used, first(used), seeded()).run.gold, used.gold + 1);
});

test('a specimen joins the deck as it was sold', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 10 };
  const specimen = { id: 's', card: { rank: 9, element: 'frost', treatment: 'runed' }, cost: 4, purchased: false };
  const { run: bought, events } = buySpecimen({ ...shop, specimen });
  assert.deepEqual([bought.gold, bought.template.length, bought.specimen.purchased], [6, 53, true]);
  assert.equal(new Set(bought.template.map((c) => c.uid)).size, 53);
  assert.equal(events[0].changed, 1);
  assert.equal(buySpecimen(bought).run, bought, 'it is sold once');
  assert.equal(buySpecimen({ ...shop, deck: 'nacre', specimen }).run.template.at(-1).infused, true);
});

test('shop purchases are refused outside the shop phase', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 99 };
  const fighting = { ...shop, phase: 'playing' };
  const relic = shop.shopRelics.find(Boolean);
  const tome = shop.shrineOffers[0];
  const reagent = shop.apothecary[0];
  const specimen = { id: 'sp-1', card: { rank: 7, element: 'fire', treatment: 'gilded' }, cost: 3, purchased: false };
  const withSpecimen = { ...fighting, specimen };

  assert.equal(buyCurio(fighting, relic.id).run, fighting);
  assert.equal(studyTome(fighting, tome.id).run, fighting);
  assert.equal(buyReagent(fighting, reagent.id).run, fighting);
  assert.equal(buySpecimen(withSpecimen).run, withSpecimen);
});

test('a carried reagent sells for half its price, and only in the shop', () => {
  const run = { ...begin(), satchel: ['rune-ink', 'molten-glass'] };
  assert.equal(sellReagent(run, 0).run, run, 'nobody buys during a fight');
  const shop = { ...run, phase: 'shop' };
  const sold = sellReagent(shop, 0).run;
  assert.deepEqual(sold.satchel, ['molten-glass']);
  assert.equal(sold.gold, shop.gold + reagentSellValue('rune-ink'));
  assert.equal(sellReagent(shop, 2).run, shop);
  for (const r of Object.values(REAGENTS)) assert.ok(reagentSellValue(r.id) < r.cost, `${r.id} never sells for a profit`);
});

test('a full shelf has no room until something is sold', () => {
  const [give, want] = [curio('lone-wolf'), curio('mimics-tooth')];
  const full = [give, ...RELIC_POOL.filter((r) => r !== give && r !== want).slice(0, 4)];
  const shop = { ...begin(), phase: 'shop', relics: full, shopRelics: [want], gold: want.cost - sellValue(give) };
  assert.equal(buyCurio({ ...shop, gold: 50 }, want.id).run.relics.length, 5, 'there is no room for a sixth');
  const bought = buyCurio(sellCurio(shop, give.id).run, want.id).run;
  assert.equal(bought.gold, 0, 'the sale helps to pay');
  assert.deepEqual(bought.relics.map((r) => r.id), [...full.slice(1), want].map((r) => r.id));
});

test('a reroll with few Curios unlocked never leaves a gap or a repeat', () => {
  const few = { ...unlocked, curios: STARTING_CURIOS.slice(0, 4) };
  let run = { ...openShop(win(begin()).run, few, seeded(2)).run, gold: 200 };
  for (let i = 0; i < 8; i++) {
    run = rerollShop(run, few, seeded(i + 3)).run;
    const ids = run.shopRelics.map((r) => r.id);
    assert.equal(ids.length, 3);
    assert.equal(new Set(ids).size, 3);
  }
});

test('Bottomless Purse shop standing reflects gold remaining after purchase', () => {
  const purse = curio('gilded-coinpurse');
  const shop = { ...begin(), phase: 'shop', relics: [], gold: purse.cost };
  assert.equal(curioStanding(shop, purse), 'Extra interest: {g:$0}');
  assert.equal(curioStanding({ ...shop, gold: purse.cost + 5 }, purse), 'Extra interest: {g:$1}');
});

test('interest, Coin Carp, and Golden Egg reward economic play', () => {
  assert.deepEqual([interestFor(0), interestFor(4), interestFor(5), interestFor(19), interestFor(25)], [0, 0, 1, 3, 4]);
  const die = curio('minting-die');
  const egg = curio('gilded-egg');
  const won = win({ ...begin(), gold: 15, discardsLeft: 3, relics: [die, egg] });
  const { run: shop, bounty } = openShop(won.run, unlocked, seeded());
  assert.equal(bounty.interest, 3);
  assert.equal(shop.gold, 15 + bounty.reward + bounty.unusedPlays + 3);
  assert.equal(sellValue(egg, shop), 5, 'Golden Egg grows by +$3 after a win');
  assert.equal(curioStanding(shop, egg), 'Now sells for $5');
  const sold = sellCurio(shop, egg.id);
  assert.equal(sold.run.gold, shop.gold + 5);
  assert.ok(sold.events.some((e) => e.type === 'curio-sold'));
});

test('a carried reagent can be used on the shop sample', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 20 };
  assert.equal(shop.shopSample.length, 7);
  const burnOffer = { id: 'burn-1', reagent: 'brimstone', cost: 3, purchased: false };
  const withBurn = { ...shop, apothecary: [burnOffer] };
  const packed = buyReagent({ ...withBurn, satchel: [] }, 'burn-1').run;
  assert.equal(applyShopReagent(packed, 1, [shop.shopSample[0].uid]).run, packed, 'an empty slot does nothing');
  const applied = applyShopReagent(packed, 0, [shop.shopSample[0].uid, shop.shopSample[1].uid], seeded(3)).run;
  assert.equal(applied.template.length, 50);
  assert.equal(applied.runStats.cardsLost, 2);
  assert.equal(applied.apothecary[0].purchased, true);
  assert.deepEqual(applied.satchel, []);
  assert.equal(applied.gold, 17);
});

test('a boss leaves a crate, free to open', () => {
  // Defeating an Act I Boss leaves a crate, free to open.
  const bossWin = win({ ...begin(), encounterIndex: 2 }).run;
  const bossShop = openShop(bossWin, unlocked, seeded(4)).run;
  assert.equal(bossShop.apothecary.length, 2);
  assert.equal(bossShop.crate.cost, 0);
  assert.equal(bossShop.specimen, null);
  assert.equal(rerollShop({ ...bossShop, crate: null, event: null, gold: 50 }, unlocked, seeded(5)).run.apothecary.length, 2, 'a reroll restocks both');
});

test('a crate is paid for once, and gives up one of three Curios', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded(31)).run, event: null, crate: { cost: 6, items: null }, relics: [], gold: 6 };
  assert.equal(openCrate({ ...shop, gold: 5 }, unlocked).run.crate.items, null);
  const open = openCrate(shop, unlocked, seeded()).run;
  assert.equal(open.gold, 0);
  assert.equal(open.crate.items.length, 3);
  assert.equal(rerollShop({ ...open, gold: 9 }, unlocked).run.gold, 9, 'nothing is restocked while it is open');
  const taken = buyCurio(open, open.crate.items[1].id).run;
  assert.deepEqual([taken.relics.length, taken.crate, taken.gold], [1, null, 0]);
  assert.deepEqual(taken.shopRelics, open.shopRelics);
  assert.equal(leaveCrate(open).run.crate, null);
  assert.equal(leaveCrate(shop).run, shop, 'a sealed one stays');
});

test('apothecary and tome crates unpack and resolve cleanly', () => {
  const base = openShop(win(begin()).run, unlocked, seeded(31)).run;
  const apothShop = { ...base, event: null, crate: { kind: 'apothecary', cost: 4, items: null }, satchel: [], gold: 4 };
  const apothOpen = openCrate(apothShop, unlocked, seeded(7)).run;
  assert.equal(apothOpen.crate.reagents.length, 3);
  const packed = buyReagent(apothOpen, 'crate-reagent-0').run;
  assert.deepEqual([packed.satchel.length, packed.crate, packed.gold], [1, null, 0]);

  const tomeShop = { ...base, event: null, crate: { kind: 'tome', cost: 4, items: null }, gold: 4 };
  const tomeOpen = openCrate(tomeShop, unlocked, seeded(9)).run;
  assert.equal(tomeOpen.crate.tomes.length, 3);
  const studied = studyTome(tomeOpen, 'crate-tome-1').run;
  assert.equal(studied.crate, null);
  assert.equal(studied.pokerLevels[tomeOpen.crate.tomes[1]], 2);
});

test('the shop quotes the resistance the next fight will use', () => {
  const run = begin({ omen: 5 });
  for (let i = 0; i + 1 < run.encounters.length; i++) {
    const shop = { ...run, encounterIndex: i };
    const next = fightRulesOf({ ...run, encounterIndex: i + 1 });
    assert.equal(bitterAhead(shop), next.bitterResistance, `after fight ${i + 1}`);
  }
  assert.deepEqual([affinityRates(true), affinityRates()], [{ weak: '+25%', resist: '−50%' }, { weak: '+25%', resist: '−25%' }]);
});

test('Iron Binding prevents selling a Bound Curio', () => {
  const omen6 = startRun({ deck: 'vellum', omen: 6 }, seeded(30));
  const act1Won = win({ ...omen6, encounterIndex: 0, gold: 50 }).run;
  const boundShop = openShop(act1Won, unlocked, () => 0.2).run;
  const boundId = boundShop.shopBoundCurios[0];
  const bought = buyCurio(boundShop, boundId).run;
  assert.ok(bought.boundCurios?.includes(boundId));
  const refuseSell = sellCurio(bought, boundId);
  assert.equal(refuseSell.run, bought, 'Bound Curios cannot be sold');
});

test('Tomes can offer High Card, and Five of a Kind only once played', () => {
  const won = win(begin()).run;
  const tomes = hands => {
    const run = { ...won, runStats: { ...won.runStats, hands } };
    return Array.from({ length: 60 }, (_, i) => openShop(run, unlocked, seeded(i)).run.shrineOffers.map(o => o.patternKey)).flat();
  };
  const before = tomes({ high_card: 1 });
  assert.ok(before.includes('high_card'));
  assert.ok(!before.includes('five_of_a_kind'));
  assert.ok(tomes({ high_card: 1, five_of_a_kind: 2 }).includes('five_of_a_kind'));
});

/** Everything about a run except how it got there. */
const standing = ({ takeBacks: _takeBacks, ...run }) => run;

test('every deal in a shop can be taken back exactly, last first', () => {
  const egg = curio('gilded-egg');
  const opened = openShop(win({ ...begin(), relics: [egg] }).run, unlocked, seeded()).run;
  const shop = {
    ...opened, gold: 99, satchel: ['rune-ink'],
    specimen: { id: 's', card: { rank: 9, element: 'frost', treatment: 'runed' }, cost: 4, purchased: false },
    crate: { kind: 'curio', cost: 0, items: [curio('metronome')] },
  };
  const deals = [
    (r) => buyCurio(r, 'metronome'), (r) => buyCurio(r, shop.shopRelics[0].id), (r) => sellCurio(r, egg.id), (r) => sellReagent(r, 0),
    (r) => buyReagent(r, shop.apothecary[0].id), (r) => studyTome(r, shop.shrineOffers[0].id),
    buySpecimen,
  ];
  const steps = [shop];
  for (const act of deals) {
    const next = act(steps.at(-1)).run;
    assert.notEqual(next, steps.at(-1));
    steps.push(next);
  }
  let run = steps.pop();
  while (steps.length) {
    run = takeBack(run).run;
    assert.deepEqual(standing({ paid: undefined, ...run }), standing({ paid: undefined, ...steps.pop() }));
  }
  assert.equal(takeBack(run).run, run, 'nothing is left to take back');
  const left = leaveCrate(shop).run;
  assert.equal(takeBack(left).run.crate, shop.crate, 'nor is a crate lost to one stray press');
});

test('nothing seen can be carried back: a reroll, a crate, a reagent and the next fight close every deal', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 99 };
  const { id } = shop.shopRelics[0];
  const bought = buyCurio(shop, id).run;
  assert.equal(takeBack(rerollShop(bought, unlocked, seeded(4)).run).run.relics.length, 1);
  const crated = { ...bought, crate: { kind: 'curio', cost: 0, items: null } };
  assert.equal(openCrate(crated, unlocked, seeded(4)).run.takeBacks, undefined);
  const used = applyShopReagent({ ...bought, satchel: ['brimstone'] }, 0, [bought.shopSample[0].uid], seeded(4)).run;
  assert.equal(used.takeBacks, undefined);
  assert.equal(sellValue(used.relics[0], used), used.relics[0].cost, 'it can still be sold for what it cost');
  const fight = startFight(bought, undefined, seeded(4));
  assert.deepEqual([fight.takeBacks, fight.paid], [undefined, undefined]);
  assert.equal(takeBack({ ...bought, phase: 'playing' }).run.relics.length, 1);
});

test('a reroll ends the full price, so goods cannot be held over it for nothing', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 99 };
  const { id, cost } = shop.shopRelics[0];
  const bought = buyCurio(shop, id).run;
  assert.equal(sellCurio(bought, id).run.gold, 99);
  const rerolled = rerollShop(bought, unlocked, seeded(4)).run;
  assert.equal(sellCurio(rerolled, id).run.gold, rerolled.gold + Math.max(1, Math.floor(cost / 2)));
});

test('of two reagents alike, only the one just bought brings its full price', () => {
  const offer = { id: 'x', reagent: 'brimstone', cost: 3, purchased: false };
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 20, satchel: ['brimstone'], apothecary: [offer] };
  const two = buyReagent(shop, 'x').run;
  assert.deepEqual([0, 1].map((slot) => reagentPrice(two, slot)), [reagentSellValue('brimstone'), 3]);
  const one = sellReagent(two, 1).run;
  assert.deepEqual([one.gold, reagentPrice(one, 0)], [20, reagentSellValue('brimstone')]);
  const uids = [two.shopSample[0].uid];
  const usedNew = applyShopReagent(two, 1, uids, seeded(2)).run;
  assert.equal(sellReagent(usedNew, 0).run.gold, 18, 'the old jar still sells for $1');
  const used = applyShopReagent(two, 0, uids, seeded(2)).run;
  assert.equal(reagentPrice(used, 0), 3);
  const both = applyShopReagent(used, 0, [used.shopSample[0].uid], seeded(2)).run;
  assert.equal(both.paid.length, 0, 'what has been used is never paid back');
});

test('taking a free matching jar from a crate keeps the refund on the purchased jar', () => {
  const shop = openShop(win(begin()).run, unlocked, seeded()).run;
  const offer = { id: 'jar', reagent: 'brimstone', cost: 3 };
  const bought = buyReagent({ ...shop, gold: 20, apothecary: [offer] }, offer.id).run;
  const open = { ...bought, crate: { kind: 'apothecary', cost: 0, items: null, reagents: ['brimstone'] } };
  const both = buyReagent(open, 'crate-reagent-0').run;
  assert.equal(sellReagent(both, 0).run.gold, 20);
  assert.equal(sellReagent(both, 1).run.gold, 18);
  assert.equal(reagentPrice(takeBack(both).run, 0), 3);
});

test('dear Curios are scarcer on an early shelf, and as likely as any by act III', () => {
  const all = RELIC_POOL.map((r) => r.id);
  const share = (act) => {
    const random = seeded(50);
    const picked = Array.from({ length: 2000 }, () => pickRandomShopRelics([], 3, all, random, act)).flat();
    return picked.filter((r) => r.cost >= 7).length / picked.length;
  };
  const even = RELIC_POOL.filter((r) => r.cost >= 7).length / RELIC_POOL.length;
  const [first, second, third] = [0, 1, 2].map(share);
  assert.ok(first > 0 && first < second && second < third);
  assert.ok(Math.abs(third - even) < 0.03);
});

test('every build has a start that every player has and can afford after one fight', () => {
  const purse = openShop(win(begin()).run, unlocked, seeded()).run.gold;
  for (const [build, { starts, follows }] of Object.entries(BUILDS)) {
    const costs = starts.map((id) => curio(id).cost);
    assert.ok(starts.length && starts.every((id) => STARTING_CURIOS.includes(id)), build);
    assert.ok(Math.min(...costs) <= purse, build);
    assert.ok(starts.length >= 2, `${build} has two ways in`);
    assert.ok(follows.length >= 2 && follows.every((id) => RELIC_POOL.some((r) => r.id === id)), build);
  }
  const all = Object.values(BUILDS).flatMap(({ starts, follows }) => [...starts, ...follows]);
  assert.equal(new Set(all).size, all.length, 'no Curio belongs to two builds');
});

test('act I shelves hold the start of two builds until one is under way', () => {
  const buildOf = (id) => Object.keys(BUILDS).find((b) => BUILDS[b].starts.includes(id));
  const everything = { ...unlocked, curios: RELIC_POOL.map((r) => r.id) };
  for (const known of [unlocked, everything]) {
    const met = new Set();
    for (let i = 1; i <= 120; i++) {
      const shop = openShop(win(begin()).run, known, seeded(i)).run;
      const builds = new Set(shop.shopRelics.flatMap((r) => buildOf(r.id) ?? []));
      assert.equal(shop.shopRelics.length, 3);
      assert.ok(builds.size >= 2, shop.shopRelics.map((r) => r.id).join());
      builds.forEach((b) => met.add(b));
    }
    assert.equal(met.size, Object.keys(BUILDS).length, 'every build turns up');
  }
  const begun = { ...win(begin()).run, relics: [curio('runic-compass')] };
  const shelves = Array.from({ length: 60 }, (_, i) => openShop(begun, everything, seeded(i + 1)).run.shopRelics);
  assert.ok(shelves.some((shelf) => shelf.filter((r) => STARTERS.includes(r.id)).length < 2), 'then the shelf is open again');
});

test('a run opens with one of three Curios that every player has and that start different builds', () => {
  for (const id of OPENERS) assert.ok(STARTING_CURIOS.includes(id) && STARTERS.includes(id), id);
  const buildOf = (id) => Object.keys(BUILDS).find((build) => BUILDS[build].starts.includes(id));
  const seen = new Set();
  for (let i = 0; i < 150; i++) {
    const run = startRun({ deck: 'vellum', omen: 0, opening: true, seed: `OPEN-${i}` });
    assert.equal(new Set(run.opening.map(buildOf)).size, 3);
    assert.deepEqual(run.relics, []);
    run.opening.forEach((id) => seen.add(id));
  }
  assert.deepEqual(seen, new Set(OPENERS));
});

test('what is kept is carried into the first fight, and nothing else can be taken', () => {
  const run = startRun({ deck: 'vellum', omen: 0, opening: true, seed: 'OPEN' });
  const bare = startRun({ deck: 'vellum', omen: 0, seed: 'OPEN' });
  assert.deepEqual(run.encounters, bare.encounters, 'the choice changes nobody that will be met');
  const outsider = OPENERS.find((id) => !run.opening.includes(id));
  for (const ids of [[], [outsider], run.opening.slice(0, 2), [run.opening[0], run.opening[0]]]) assert.equal(keepOpening(run, ids).run, run);
  const { run: begun, events } = keepOpening(run, [run.opening[1]]);
  assert.deepEqual([begun.opening, begun.relics.map((r) => r.id), begun.encounterIndex, begun.gold], [undefined, [run.opening[1]], 0, run.gold]);
  assert.deepEqual(events.map((e) => e.type), ['holdings'], 'the run was counted when it was dealt');
  assert.equal(keepOpening(begun, [run.opening[0]]).run, begun, 'it is offered once');
  const ashes = keepOpening({ ...run, opening: ['cinder-urn', 'lone-wolf', 'velvet-cord'] }, ['cinder-urn']).run;
  assert.equal(ashes.hand.find((c) => c.id === ashes.glazed)?.treatment, 'crystal', 'one that changes the first hand still does');
});

test('the Reliquary Deck keeps two, and a challenge lends its own instead', () => {
  const run = startRun({ deck: 'reliquary', omen: 0, opening: true, seed: 'OPEN' });
  assert.equal(openingPicks(run), 2);
  assert.equal(keepOpening(run, run.opening.slice(0, 1)).run, run);
  assert.equal(keepOpening(run, run.opening.slice(0, 2)).run.relics.length, 2);
  assert.equal(startRun({ deck: 'vellum', omen: 0, opening: true, challenge: 'all-in' }).opening, undefined);
});

test('a Curio that works on changed cards waits until the deck has one', () => {
  const all = RELIC_POOL.map((r) => r.id);
  const seen = (deck) => new Set(Array.from({ length: 400 }, (_, i) => pickRandomShopRelics([], 3, all, seeded(i), 2, deck)).flat().map((r) => r.id));
  const plain = begin().template;
  const waiting = ['amber-matrix', 'assayers-scale', 'prism-shard', 'pincushion', 'curators-seal', 'siphon-vial'];
  const shown = (deck) => waiting.filter((id) => seen(deck).has(id));
  const withFirst = (change) => plain.map((c, i) => (i ? c : { ...c, ...change }));
  assert.deepEqual(shown(plain), []);
  assert.deepEqual(shown(withFirst({ treatment: 'fossil' })), ['amber-matrix', 'curators-seal', 'siphon-vial']);
  assert.deepEqual(shown(withFirst({ pin: 'iron' })), ['pincushion']);
});
