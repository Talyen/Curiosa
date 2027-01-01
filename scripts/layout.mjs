// Opens every screen of the production build at the sizes people play at, and fails if the page scrolls, a control or a
// line of text is cut off, or one control covers another. It runs in a hidden Chrome of its own.
//
//   npm run build && npm run layout            affected scenes at four sizes
//                                              CI plays every scene at all 21 sizes on each push
//   npm run layout -- --table                  every scene with the table at every size, after changing its shared styles
//   npm run layout -- --timings                show every measured scene
//   npm run layout -- --fresh                 replay even unchanged passing local checks
//   npm run layout -- --size=390x844,1440x900   only these sizes
//   npm run layout -- --only=shop,end           only these scenes
//   npm run layout -- --part=1/4                a quarter of the plays, to share the work between machines
//   npm run layout -- --every --part=1/12      a twelfth of all CI plays: every size, larger text and Apple's screens
//   npm run layout -- --tabs=3                  override concurrent viewport tabs (default: 3 local, 4 CI)
//   npm run layout -- --large                  with Larger Text and High Contrast on
//   npm run layout -- --cutout                  as an app on Apple's phones and tablets, clear of the camera and corners
//   npm run layout -- --base=/Curiosa/          check the Pages build
//   npm run layout -- --failures=review/layout  save just the failures
//   npm run layout -- --shots=/tmp/shots        keep a picture of every step, to look at
//   npm run layout -- --art                    with the real paintings, not flat stand-ins of the same size
//
// Set CHROME to the browser's path if it isn't found.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { everyPlay, leftToCI, plan } from './layout-plan.mjs';
import { enterGate } from './heavy-gate.mjs';
import { report } from './layout-timings.mjs';
import { plainArt } from './plain-art.mjs';
import { layoutCache } from './layout-cache.mjs';
import { serializeRun } from '../src/storage.ts';
import { locate, stable, inspect, MAY_SCROLL } from './layout-page.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The windows the game must fit. Docs/InteractionDesign.md says who has them. */
const SIZES = [
  // Phones held upright. Modern ones set to larger text are 320 wide.
  '320x540', '360x640', '360x780', '360x800', '384x832', '390x844', '414x896', '440x956',
  // Phones on their side: the screen, and what a browser's bars leave of a smaller one.
  '844x390', '740x340',
  // Tablets, either way up.
  '601x962', '768x1024', '800x1280', '1180x820',
  // Computer windows, from the smallest the desktop game allows to the widest screens.
  '1280x600', '1366x650', '1440x900', '1920x1080', '2560x1440', '3440x1440', '3840x2160',
];

/**
 * What Apple's screens keep for the clock, the camera and the home bar, as an app that fills the screen meets them:
 * above, below and at each side. The smallest and largest of each kind.
 */
const CUTOUTS = {
  '320x693': [51, 28, 0], '375x667': [20, 0, 0], '375x812': [50, 34, 0], '420x912': [68, 34, 0], '440x956': [62, 34, 0],
  '667x375': [0, 0, 0], '812x375': [0, 21, 50], '912x420': [0, 21, 68],
  '744x1133': [24, 20, 0], '1133x744': [24, 20, 0], '1032x1376': [32, 20, 0],
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Run `npm run build` first.');
  process.exit(1);
}
if (!process.env.CI && leftToCI(args)) {
  console.error(leftToCI(args));
  process.exit(1);
}
await enterGate();

/* ---- Saves ---- */

const { BOSSES, ROSTER } = await import('../src/game/enemies.ts');
const { OPENERS, RELIC_POOL } = await import('../src/game/data.ts');
const { completeProfile, newProfile } = await import('../src/game/progress.ts');
const { openShop, startFight, startRun } = await import('../src/game/run.ts');
const { withFinish } = await import('../src/game/finishes.ts');
const { REAGENT_LIST } = await import('../src/game/reagents.ts');

const everything = completeProfile();
const veteran = { ...everything, stats: { ...everything.stats, runs: 31, wins: 12, deckWins: { vellum: 5, lodestone: 4 }, deckBestOmen: { vellum: 3 } } };
const seeker = { ...newProfile(), omen: 2, mechanics: ['apothecary', 'tomes', 'omens'], stats: { ...newProfile().stats, runs: 9, finished: 9, wins: 2, curioBestOmen: { 'ember-signet': 0, 'glacial-prism': 2, 'sovereign-crown': 6 } } };
/** The same, with a deck, a reagent and some tables beyond the first ones. */
const collector = { ...seeker, tables: ['velvet', 'midnight', 'walnut'], decks: ['vellum', 'iron'], enemies: everything.enemies.slice(0, 14), reagents: [...seeker.reagents, 'iron-pin'] };
/** The longest descriptions, since those are what run out of room. */
const longest = RELIC_POOL.toSorted((a, b) => b.description.length - a.description.length);
const curios = longest.slice(0, 6)
  .map((r, i) => (i ? r : { ...r, finish: 'weightless' }));

/** Everything a run can gather that lasts. */
const lasting = { extraCurioSlots: 1, handSizeMod: -1, discardPenalty: 1, pokerLevels: { flush: 6, full_house: 3, pair: 2, straight: 2, three_of_a_kind: 4 } };
function fight(index, more = {}) {
  const run = startRun({ deck: 'vellum', omen: 6, seed: 'LAYOUT' });
  // A secret hand is named wherever the hand it shares a level with is.
  run.runStats.hands = { full_house: 2, flush_house: 1 };
  return { ...startFight({ ...run, gold: 88, relics: curios, satchel: REAGENT_LIST.slice(0, 2).map((r) => r.id) }, index), ...more };
}
/** The last boss, as this one. */
function against(id) {
  const run = fight(8);
  const foe = BOSSES.find((e) => e.id === id);
  const encounters = run.encounters.map((e, i) => (i === 8 ? { ...e, ...foe, traits: [foe.signatureTrait], stages: id === 'forge-golem' ? 1 : 3 } : e));
  return startFight({ ...run, relics: [...curios.slice(1), RELIC_POOL.find((r) => r.id === 'gilded-coinpurse')], encounters }, 8);
}
/** Act II's second fight against one of a boss's family, with every kind of changed card in the hand. */
function family(id) {
  const run = fight(4);
  const foe = ROSTER.find((e) => e.id === id);
  const encounters = run.encounters.map((e, i) => (i === 4 ? { ...e, ...foe, traits: [], stages: undefined, maxHp: 1e6 } : e));
  const changed = ['gilded', 'etched', 'runed', 'crystal', 'fossil', 'chimera', 'talisman'];
  const pins = ['brass', 'copper', 'silver'];
  const template = run.template.map((c, i) => ({ ...c, treatment: id === 'crystal-scorpion' && i % 2 ? undefined : changed[i % 9], ...(i % 4 ? {} : { pin: pins[i % 3] }) }));
  // What takes a Curio only takes one that adds to the score, so there is always one of those.
  const relics = [...curios.slice(0, 3), longest.find((r) => r.evaluate && !curios.slice(0, 3).includes(r))];
  const next = startFight({ ...run, relics, template, encounters }, 4);
  // The Stalker's fire needs a Frost card to put it out.
  return id === 'hearth-stalker' ? { ...next, hand: next.hand.map((c, i) => (i ? c : { ...c, element: 'frost', treatment: undefined })) } : next;
}
/** A first run's opening fight against one of a boss's family. */
function firstFoe(id) {
  const run = startRun({ deck: 'vellum', omen: 0, seed: 'LAYOUT' });
  const foe = ROSTER.find((e) => e.id === id);
  return startFight({ ...run, relics: curios.slice(0, 1), encounters: run.encounters.map((e, i) => (i ? e : { ...e, ...foe, traits: [], stages: undefined })) }, 0);
}
/** A run about to begin, with the longest rules laid out. */
const first3 = (deck) => ({ ...startRun({ deck, omen: 0, seed: 'LAYOUT', opening: true }), opening: longest.filter((r) => OPENERS.includes(r.id)).slice(0, 3).map((r) => r.id) });
const PREPARED = { id: 'specimen', card: { element: 'arcane', rank: 14, treatment: 'crystal', pin: 'brass' }, cost: 0, purchased: false };
/** The fullest shelves there can be: a crate as well as everything else. */
const TOMES = ['full_house', 'pair', 'three_of_a_kind', 'straight_flush'].map((patternKey) => ({ id: `tome-${patternKey}`, patternKey, cost: 4, purchased: false }));
/** Names at their longest, each with a finish before it. A Weightless one always fits, so it isn't the first, which a full shelf refuses. */
const FINISHED = RELIC_POOL.toSorted((a, b) => b.name.length - a.name.length).slice(0, 3).map((r, i) => withFinish(r, ['lustrous', 'weightless', 'radiant'][i]));
const stocked = (at) => ({ ...openShop(fight(at, { enemyHp: 0 }), everything).run, shopRelics: FINISHED, apothecary: REAGENT_LIST.toSorted((a, b) => b.name.length - a.name.length).slice(0, 2).map((r) => ({ id: `jar-${r.id}`, reagent: r.id, cost: 3, purchased: false })), shrineOffers: TOMES.slice(0, 2), event: null, trophy: null, specimen: PREPARED, shopCharter: 'deep-tomes', crate: { cost: 0, items: null } });
/** A boss's shop as most runs meet it, with a crate. */
const usual = () => ({ ...stocked(5), shopRelics: FINISHED, shrineOffers: TOMES.slice(0, 1), specimen: null });
/** The last shop before a boss, the one whose name is longest on the way forward. */
const shop = () => {
  const run = stocked(4);
  const boss = BOSSES.find((e) => e.id === 'blood-countess');
  return { ...run, encounters: run.encounters.map((e, i) => (i === 5 ? { ...e, ...boss, traits: [boss.signatureTrait] } : e)) };
};
const meeting = (id) => () => ({ ...stocked(5), event: id, gold: 88 });
function ended(phase) {
  const run = fight(phase === 'victory' ? 8 : 4, { phase });
  return {
    ...run,
    runStats: { ...run.runStats, bestDamage: 128400, hands: { full_house: 9 } },
    winningHand: phase === 'victory' ? { kind: 'full_house', damage: 128400, cards: run.hand.slice(0, 5).map((card, i) => ({ ...card, rank: run.hand[i < 3 ? 0 : 3].rank })) } : undefined,
    unlocks: phase === 'victory' ? [
      ...RELIC_POOL.slice(20, 28).map((r) => ({ kind: 'curio', id: r.id, name: r.name })),
      { kind: 'table', id: 'midnight', name: 'Midnight Velvet' },
    ] : [],
  };
}

const finds = (count, from = 20) => RELIC_POOL.slice(from, from + count).map((r) => ({ kind: 'curio', id: r.id, name: r.name }));
const EVERY_KIND = [
  { kind: 'mechanic', id: 'tomes', name: 'Tomes' }, { kind: 'omen', id: '2', name: 'Omen II' }, { kind: 'deck', id: 'iron', name: 'Iron Deck' },
  { kind: 'reagent', id: 'ember-salts', name: 'Ember Salts' }, { kind: 'reagent', id: 'gold-leaf', name: 'Gold Leaf' }, { kind: 'table', id: 'midnight', name: 'Midnight Velvet' }, ...finds(3),
];
/** One play from losing. */
function lastPlay(index, unlocks) {
  const run = fight(index, { turnsLeft: 1, ailing: undefined });
  return { ...run, enemyHp: run.enemyHp - 1, unlocks };
}
const lose = (name) => async ({ look, press, choose }) => {
  await press('.menu-item', 'Continue');
  await look('last play', '.card-fan [data-card]:enabled');
  await choose(5);
  await press('.arcade-btn.is-play');
  await look(name, '.is-defeat .end-way');
};

/* ---- What each scene does. `look` checks the screen as it stands. ---- */

const SCENES = {
  title: { profile: veteran, run: () => fight(7), async play({ look, press, close, show }) {
    await look('title');
    await press('.menu-item', 'How to Play');
    for await (const tab of press.each('dialog[open] .dialog-tab')) {
      await look(`guide ${tab}`);
      if (tab !== 'Stagger') continue;
      await show('.practice .card-fan [aria-pressed=true]', 5);
      await press('.practice .arcade-btn.is-play:enabled');
      await show('.practice-hp .hp-notch.is-broken');
      await look('guide, the notch broken');
    }
    await close();
    await press('.menu-item', 'Options');
    for await (const tab of press.each('dialog[open] .dialog-tab')) await look(`options ${tab}`);
    await press('#opt-tab-data');
    await press('.option-action', 'Enter Code');
    await look('restore collection', '.option-backup-input');
    await press('.option-action', 'Cancel');
    await press('.option-action', 'Reset');
    await look('reset progress', '.option-panel .is-danger');
    await press('#opt-tab-gameplay');
    await press('.option-switch', 'Sandbox');
    await look('sandbox', '.option-switch[aria-checked=true]', 'Sandbox');
    await close();
    await look('sandbox menu', '.title-screen .menu-item.is-lead', 'New Run');
  } },
  // The desktop window, which can be quit, with a controller connected.
  desktop: { profile: veteran, run: () => fight(7), before: `
    window.curiosaDesktop = { read: async () => null, write() {}, quit() {}, isFullscreen: async () => false, setFullscreen() {}, onFullscreen: () => () => {} };
    const pad = { id: 'Xbox 360 Controller', index: 0, connected: true, mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad];
  `, async play({ look, press, run }) {
    await look('title with Quit', '.menu-item', 'Quit');
    await press('.menu-item', 'Options');
    await press('#opt-tab-controls');
    await look('controller', '.shortcut-kbd', 'Menu');
    // A phone with a controller has no keys to change.
    if (await run(`matchMedia('(any-hover: hover)').matches`)) {
      await press('.bindings .opt-seg-btn', 'Keyboard');
      await look('keyboard', '.shortcut-kbd', 'Right click');
    }
    await press('button.shortcut-kbd');
    await look('waiting for a new one', 'button.shortcut-kbd[aria-pressed=true]');
  } },
  // A fault while the table is being drawn.
  crash: { profile: veteran, run: () => fight(7), async play({ look, press, run }) {
    await run(`Number.prototype.toLocaleString = () => { throw new Error('a fault to recover from'); }; true`);
    await press('.menu-item', 'Continue');
    await look('the game stopped', '.crash .menu-item', 'Reload');
  } },
  setup: { profile: veteran, run: () => fight(7), async play({ look, press }) {
    await press('.menu-item', 'New Run');
    await look('new run, ending another', '.nr-do[aria-describedby=setup-replace]');
    // The longest rules, with an Omen's name beside Begin.
    for (const name of ['Porcelain Deck', 'Reliquary Deck', 'Lodestone Deck']) {
      await press(`.nr-row [aria-label="${name}"]`);
      await look(`new run, ${name}`, `.nr-row [aria-label="${name}"][aria-pressed=true]`);
    }
    await press('.nr-omen');
    await press('.nr-row button:first-child');
    await look('no Omen', '.on-omens .nr-row button:first-child[aria-pressed=true]');
    for (const level of [2, 6, 7]) {
      await press(`.nr-row button:nth-child(${level})`);
      await look(`Omen ${level - 1}`, `.nr-row button:nth-child(${level})[aria-pressed=true]`);
    }
    await press('.nr-do');
    await look('new run with six Omens', '.on-deck .nr-omen', 'Iron Binding');
    await press('.nr-home');
    await look('title after New Run', '.title-screen');
  } },
  // Two decks, and the first Omens with what each would open.
  setup_first: { profile: { ...veteran, decks: ['vellum', 'lodestone'], curios: newProfile().curios, omen: 3 }, async play({ look, press }) {
    await press('.menu-item', 'New Run');
    await look('new run, two decks', '.new-run .nr-row button:nth-child(2)');
    await press('.nr-omen');
    for (const level of [3, 4]) {
      await press(`.nr-row button:nth-child(${level})`);
      await look(`Omen ${level - 1}, still to win`, '.nr-opens');
    }
    await press('.nr-do');
    await press('.nr-do');
    await look('the first Curio of a chosen deck', '.opening-thing');
    await press('.opening-thing');
    await look('first fight of a chosen deck', '.card-fan .p-card');
  } },
  // The longest rules there are to open with. One is kept, or two of the Reliquary Deck's.
  opening: { profile: veteran, run: () => first3('vellum'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('the first Curio', '.opening-thing:nth-child(3)');
    await press('[data-deck]');
    await look('the deck before a hand is dealt', '.deck-title-number');
    await press('dialog[open] .way-out');
    await press('.opening-thing:nth-child(3)');
    await look('first fight with a Curio', '.card-fan .p-card');
  } },
  opening_two: { profile: veteran, run: () => first3('reliquary'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await press('.opening-thing:nth-child(1)');
    await look('the first two Curios, one chosen', '.opening-thing[aria-pressed=true]');
    await press('.opening-thing:nth-child(2)');
    await look('first fight with two Curios', '.card-fan .p-card');
  } },
  // A deck much changed by its run: copies of a card, more than one 2, some gone and a row for Chimeras and Fossils.
  deck: { profile: veteran, run: () => {
    const run = fight(4, lasting);
    const kept = run.template.filter((c) => !(c.element === 'nature' && c.rank < 7));
    const again = (element, rank, times) => Array.from({ length: times }, (_, i) => ({ ...run.template.find((c) => c.element === element && c.rank === rank), uid: `again-${element}-${rank}-${i}` }));
    const changed = kept.map((c, i) => (c.element === 'arcane' && c.rank > 9 ? { ...c, treatment: ['gilded', 'crystal', 'runed'][i % 3] } : i % 11 === 4 ? { ...c, treatment: i % 2 ? 'fossil' : 'chimera' } : i % 13 === 5 ? { ...c, pin: 'brass' } : c));
    return startFight({ ...run, template: [...changed, ...again('frost', 13, 3), ...again('fire', 12, 2), ...again('fire', 2, 1).map((c) => ({ ...c, treatment: 'crystal' }))] }, 4);
  }, async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await press('[data-deck]');
    await look('deck, much changed', 'dialog.deck-cards-dialog[open]');
  } },
  // The longest name and rule a reagent has, with a boss next, and then what it did.
  bench: { profile: veteran, run: () => ({ ...shop(), satchel: [REAGENT_LIST.toSorted((a, b) => b.name.length - a.name.length)[0].id, REAGENT_LIST.toSorted((a, b) => b.rule.length - a.rule.length)[0].id, 'ember-salts', 'brimstone'] }), async play({ look, press, show }) {
    await press('.menu-item', 'Continue');
    await press.spread('.shop-carried > .satchel');
    await press('.satchel-slot');
    await look('reagent with the longest name', '.bench-card');
    await press('.shop-put-back');
    await show('.shop-detail', 0);
    await press.spread('.shop-carried > .satchel');
    await press('.satchel > :nth-child(2) .satchel-slot');
    await look('reagent with the longest rule', '.bench-card');
    await press('.shop-put-back');
    await show('.shop-detail', 0);
    await press.spread('.shop-carried > .satchel');
    await press('.satchel > :nth-child(3) .satchel-slot');
    await press('.bench-card:enabled[aria-pressed=false]');
    await press('.bench-card:enabled[aria-pressed=false]');
    await look('reagent, cards chosen', '.bench-card[aria-pressed=true]');
    await press('.bench-do.is-next');
    await show('.shop-detail', 0);
    await look('reagent used', '.shop-offer');
  } },
  ledger: { profile: { ...collector, stats: { ...collector.stats, runs: 141, wins: 39, bestHand: { kind: 'four_of_a_kind', damage: 12840000, deck: 'lodestone' }, bestStreak: 13, history: ['lodestone', 'vellum', 'porcelain', 'marginalia', 'iron', 'reliquary', 'vellum', 'nacre', 'vellum', 'vellum'].map((deck, i) => ({
    deck, omen: 6 - (i % 7), won: i % 3 === 0, act: i % 3 ? i % 3 + 1 : 3, bestDamage: 12840000 / (i * i * 3 + 1) | 0, finalHand: 'full_house', seed: `LEDGER${i}`, ...(i === 1 || i === 3 ? { seed: 'DAILY-20260101', dailyDate: '2026-01-01' } : {}),
  })) } }, run: () => fight(7), async play({ look, press }) {
    await press('.menu-item', 'Collection');
    await press('.coll-name[data-name=ledger]');
    await look('full Ledger', '.cabinet-history-row');
  } },
  collection: { profile: { ...collector, stats: { ...collector.stats, bestHand: { kind: 'full_house', damage: 128400 }, bestStreak: 3, history: [{ deck: 'vellum', omen: 2, won: false, act: 3, bestDamage: 128400, seed: 'DAILY-20260101', dailyDate: '2026-01-01', finalHand: 'three_of_a_kind' }] } }, run: () => fight(7), async play({ look, press, type, show, escape, run }) {
    /** Opens a collection and lets the last one go. */
    const lay = async (id) => {
      await press(`.coll-name[data-name=${id}][aria-expanded=false]`);
      await show(`.coll-name[data-name=${id}][aria-expanded=true]`);
      await show('.coll-grid.is-leaving', 0);
    };
    const hold = async (selector) => {
      await press(selector);
      await show('.coll-held', 1);
    };
    await press('.menu-item', 'Collection');
    await look('collection', '.coll-tile');
    await hold('.coll-tile:not(.is-locked):not(.is-away)');
    await look('collection, the next one', '.coll .closeup-words');
    await hold('.coll-tile.is-locked');
    await look('collection, not yet found', '.coll .closeup-words.is-locked');
    for (const id of ['road', 'court', 'hunt', 'time', 'workshop', 'luck', 'decks', 'tables', 'apothecary', 'treatments', 'pins', 'bestiary', 'omens', 'ledger']) {
      await lay(id);
      await look(`collection ${id}`);
      // The longest deed there is to do.
      if (id === 'court') {
        await hold('.coll-tile[data-id$="mimics-tooth"]');
        await look('collection, the longest deed', '.coll .closeup-words.is-locked');
      }
      if (id === 'workshop') {
        await hold('.coll-tile[data-id$="pincushion"]');
        await look('collection, not to be found yet', '.coll .closeup-words.is-locked');
      }
      if (id === 'luck') {
        await hold('.coll-tile[data-id$="wager-coin"]');
        await look('collection, a challenge to play', '.closeup-challenge');
      }
      // One of each kind, since they differ in shape and in what they say.
      if (['decks', 'apothecary', 'treatments', 'pins', 'bestiary', 'omens'].includes(id)) {
        await hold('.coll-tile:not(.is-away)');
        await look(`collection ${id}, in hand`, '.coll .closeup-words');
      }
      // The longest rule a challenge has, on a deck.
      if (id === 'decks') {
        await hold('.coll-tile[data-id$="nacre"]');
        await look('collection, a deck a challenge opens', '.closeup-challenge');
      }
    }
    await lay('tables');
    await hold('.coll-tile:not(.is-locked):not([data-active])');
    await look('collection, a table in hand', '.coll button.closeup-use');
    await press('.coll button.closeup-use');
    await look('collection, changed table', '.coll .closeup-in-use');
    await hold('.coll-tile[data-id="tables/felt"]');
    await press('.coll button.closeup-use');
    await press('.coll-search');
    await look('collection, looking', '.coll-words');
    await type('.coll-words', 'fire');
    // Beside the results, the first of them comes to hand once the typing stops.
    if (await run('innerWidth >= innerHeight')) await show('.coll-tile.is-away');
    await look('collection, found', '.coll-tile');
    await type('.coll-words', 'zzz');
    await look('collection, nothing found', '.coll-none');
    await escape();
    await show('.coll-words', 0);
    await escape();
    await show('.coll-dialog[open]', 0);
  } },
  // A first hand with a long name and both Power and Mult labels.
  first_triple: { profile: newProfile(), run: () => startFight(startRun({
    deck: 'vellum', omen: 0, seed: 'THREE1478',
  }), 0), async play({ press, choose, look }) {
    await press('.menu-item', 'Continue');
    await choose(5);
    await look('first triple', '.hand-name-whisper .whisper-name', 'Three of a Kind');
  } },
  // The same first opponent every time: one that webs or freezes cards would lift them in its own way.
  first: { profile: newProfile(), random: 0.5, async play({ look, press, choose, show }) {
    await press('.menu-item', 'Collection');
    await press('.coll-name[data-name=tables]');
    await look('tables, first visit', '.coll-tile[data-id^=tables].is-locked');
    await press('.coll-home');
    await press('.menu-item', 'New Run');
    await look('first fight', '.card-fan .p-card');
    await choose(5);
    await look('first hand chosen', '.hand-name-whisper .whisper-name');
    await press('.arcade-btn.is-discard');
    await show('.arcade-btn.is-discard[aria-label="Discard, 2 left"]:disabled');
    await show('.card-fan [data-card]:enabled[aria-pressed=false]', 8);
    await look('first discard refilled');
  } },
  fight: { profile: { ...veteran, table: 'moth' }, run: () => fight(7, lasting), async play({ look, press, buy, choose, close, show }) {
    await press('.menu-item', 'Continue');
    await look('fight', '.card-fan .p-card');
    if (await press.hover('.monster-card')) await look('a look at the opponent', '.curiosa-tooltip-next');
    await buy.carry('.curio-shelf [data-curio]', '.curio-shelf');
    await choose(5);
    await look('hand chosen', '.arcade-btn.is-play:enabled');
    await press('.run-progress-pill');
    await look('run overview', 'dialog[open]');
    await close();
    await press('.monster-card');
    await look('opponent', 'dialog.enemy-plate[open]');
    await close();
    await press('[data-deck]');
    await look('deck', 'dialog.deck-cards-dialog[open]');
    await close();
    await show('.card-fan [aria-pressed=true]', 5);
    await buy.carry('.card-fan [data-card]', '.card-fan');
    await press('[data-pause]');
    await look('paused', '.dealt-menu[open] .dealt-names');
    // It is the same screen the pill opens, so only the way there and back is new.
    for (const [name, screen] of [['This Run', 'run'], ['How to Play', 'guide'], ['Options', 'options']]) {
      await press('.dealt-names button', name);
      await look(`paused, ${name}`, `.dealt-screen.is-${screen}`);
      await press('.dealt-back');
      await show('.dealt-names:not([inert])');
    }
    await press('.dealt-names button', 'Main Menu');
    await look('main menu from a pause', '.title-screen');
  } },
  // The tallest a chosen card stands, under the hand's name, and the shortest beside it.
  met: { profile: veteran, run: () => {
    const run = fight(7);
    // The three that score stand in the middle of the hand.
    const faces = [[7, 'fire'], [7, 'nature'], [7, 'fire'], [14, 'frost'], [13, 'arcane'], [5, 'frost'], [3, 'arcane'], [2, 'frost']];
    const hand = run.hand.map((c, i) => ({ ...c, rank: faces[i][0], element: faces[i][1], treatment: undefined }));
    return { ...run, hand, encounters: run.encounters.map((e, i) => (i === 7 ? { ...e, weakness: 'fire', resistance: 'nature' } : e)) };
  }, async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('fight', '.card-fan .p-card');
    for (const element of ['Fire', 'Fire', 'Nature']) await press(`.card-fan [aria-label^="7 of ${element}"][aria-pressed=false]`);
    await look('weakness and resistance chosen', '.card-fan:has(.meets-strikes) .meets-resisted');
  } },
  satchel: { profile: { ...veteran, table: 'wishes' }, run: () => {
    const relics = ['alchemist-flask', 'winnowing-fan', 'mourning-locket', 'clockwork-key', 'herbarium']
      .map(id => RELIC_POOL.find(r => r.id === id));
    return startFight({ ...fight(0), relics, satchel: REAGENT_LIST.slice(0, 3).map(r => r.id), handSizeMod: 1 }, 0);
  }, async play({ look, press, choose }) {
    await press('.menu-item', 'Continue');
    await look('expanded hand', '.card-fan[data-expanded]');
    await press('.satchel-slot');
    await look('reagent ready', '.satchel-slot.is-active');
    await press('.dock-buttons button', 'Cancel');
    await choose(5);
    await press('.arcade-btn.is-discard');
    await look('expanded refill', '.card-fan [data-card]:nth-child(13), .card-fan > :nth-child(13)');
  } },
  boss: { profile: veteran, run: () => fight(8), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('boss', '.card-fan .p-card');
  } },
  // Two bosses at their busiest: roots in the hand with another card marked, and a heated Curio.
  treant: { profile: veteran, run: () => { const run = against('blight-treant'); return { ...run, turnsLeft: 2, rooted: run.hand.slice(0, 2).map((c) => c.id) }; }, async play({ look, press, choose }) {
    await press('.menu-item', 'Continue');
    await look('roots', '.p-card.is-rooted');
    await choose(1);
    await look('a card chosen among roots', '.hand-name-whisper.is-visible');
  } },
  golem: { profile: veteran, run: () => against('forge-golem'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('heated Curio', '.curio-seat.is-heated');
    await press('.monster-card');
    await look('Forge Golem', 'dialog.enemy-plate[open]');
  } },
  // The longest notes a card can have, under an opponent's Weakness and resistance.
  notes: { profile: veteran, run: () => {
    const run = family('hearth-stalker');
    const longest = [['chimera', 'silver'], ['fossil', 'brass'], ['chimera', 'brass'], ['chimera']];
    const as = (c, [treatment, pin]) => ({ ...c, treatment, pin });
    const kinds = new Map(run.hand.slice(0, 4).map((c, i) => [c.uid, longest[i]]));
    const change = (c) => (kinds.has(c.uid) ? as(c, kinds.get(c.uid)) : c);
    return { ...run, hand: run.hand.map(change), template: run.template.map(change) };
  }, async play({ look, press }) {
    await press('.menu-item', 'Continue');
    for (const card of ["Scribe's-pinned Chimera", 'Echo-pinned Fossil', 'Echo-pinned Chimera']) {
      await press(`.card-fan .p-card[aria-label^="${card}"]`);
      await look(`the note on ${card}`, '.whisper-note > span + span');
      await press('.card-fan .p-card[aria-pressed=true]');
    }
    await press('.card-fan .p-card[aria-label^="Chimera"]');
    await look('the note on a Chimera', '.whisper-note');
  } },
  // The bosses whose paintings move in layers.
  ...Object.fromEntries(['stone-titan', 'seraph', 'iron-bear', 'blood-countess', 'forge-golem', 'frostwarden', 'blight-treant'].map((id) => [`idle-${id}`, { profile: veteran, run: () => against(id), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look(`idle ${id}`, '.boss-painting');
  } }])),
  // Every family with abilities, each enemy on a hand of already changed cards.
  ...Object.fromEntries([
    ['molten-crawler', '.card-ailment.is-burning'], ['haunted-cage', '.card-ailment.is-caged'], ['iron-spider', '.card-ailment.is-webbed'],
    ['brander', '.p-card.is-marked'], ['hook-hunter', '.curio-effect.is-grip'], ['smoke-wraith', '.curio-effect.is-smoke'],
    ['icicle-lurker', '.card-ailment.is-frozen'], ['cave-stalker', '.monster-camouflage'], ['frozen-duelist', '.duel-card'],
    ['frost-jelly', '.card-ailment.is-tangled'], ['frost-moth', '.monster-full-art'], ['blizzard', '.card-fan.is-windswept'],
    ['spore-cap', '.card-ailment.is-spored'], ['blight-heron', '.p-card.is-marked'], ['wicker-sentinel', '.monster-full-art'],
    ['mire-toad', '.p-card.is-marked'], ['blight-beetle', '.card-illustration.is-pale'], ['fen-ferryman', '.p-card.is-marked'],
    ['blood-serpent', '.p-card.is-marked'], ['stone-angel', '.monster-full-art[data-near]'], ['ghost-bride', '.card-ailment.is-wedded'],
    ['death-moth', '.curio-effect.is-smoke'], ['tomb-knight', '.hp-ahead.is-reserve'], ['belfry-owl', '.p-card.is-marked'],
    ['log-reaver', '.p-card.is-marked'], ['ridge-scout', '.p-card.is-marked'], ['briar-hound', '.arcade-btn.is-discard .reach'],
    ['hearth-stalker', '.hearth-glow'], ['gorge-angler', '.card-ailment.is-netted'], ['toll-keeper', '.curio-lock'],
    ['veiled-cantor', '.cantor-call'], ['gilded-templar', '.p-card.is-marked'], ['flame-inquisitor', '.accusing-flame'],
    ['hymnal-wraith', '.card-effect.is-seep'], ['reliquary-archivist', '.loan-tag'], ['cloister-statue', '.p-card.is-rubble'],
    ['canyon-wyrm', '.wyrm:not(.is-under)'], ['stone-idol', '.p-card.is-marked'], ['crystal-scorpion', '.p-card.is-marked'],
    ['jade-sentinel', '.sentinel-blade'], ['lapis-cobra', '.is-charmed[aria-pressed=true]'], ['marble-orchid', '.card-ailment.is-blooming'],
  ].map(([id, mark]) => [id, { profile: veteran, run: () => ({ ...family(id), ...(id === 'stone-angel' && { steps: 1 }), ...(id === 'veiled-cantor' && { called: 'three_of_a_kind' }) }), async play({ look, press, show }) {
    const playOne = async (element) => {
      await press(`.card-fan:not(.is-casting) .p-card[aria-label*="of ${element}"]:not(.is-marked):not(:disabled)`);
      await press('.arcade-btn.is-play');
    };
    await press('.menu-item', 'Continue');
    await look(`${id}, as it arrives`, mark);
    if (id === 'iron-spider') {
      await press('.card-fan .p-card.is-webbed');
      await look('one webbed card lifted, and the other tugged', '.card-fan .is-webbed.is-tugged');
      await press('.card-fan .p-card.is-webbed');
    }
    if (id === 'blight-heron') {
      await press('.card-fan .p-card:not(.is-marked)');
      await press('.arcade-btn.is-discard');
      await show('.curio-seat-badge', 0);
      await look('a card speared', '.card-fan:not(:has(.is-discarding)):not(:has(> :nth-child(8))) .p-card');
    }
    if (id === 'stone-angel') {
      await press('.card-fan .p-card');
      await press('.arcade-btn.is-discard');
      await show('.curio-seat-badge', 0);
      await look('the angel about to take cards', '.arcade-btn.is-discard .reach');
    }
    if (id === 'briar-hound') {
      await press('.card-fan .p-card');
      await press('.arcade-btn.is-discard');
      await look('a card fetched back', '.p-card.is-chewed');
    }
    if (id === 'hearth-stalker') {
      await press('.card-fan .p-card:not([aria-label*="of Frost"])');
      await press('.arcade-btn.is-discard');
      await look('a Held card set alight', '.card-ailment.is-burning');
      await press('.card-fan .p-card[aria-label*="of Frost"]:not(:disabled)');
      await press('.arcade-btn.is-discard');
      await look('the fire put out', '.hearth-dark');
    }
    if (id === 'cloister-statue') {
      await press('.card-fan .p-card.is-rubble');
      await look('Rubble chosen, which cannot be played', '.arcade-btn.is-play:disabled');
      await press('.arcade-btn.is-discard');
      await show('.p-card.is-rubble', 0);
    }
    if (id === 'stone-idol') {
      await press('.card-fan .p-card');
      await look('the Idol wants an offering', '.idol-brow');
      await press('.card-fan .p-card[aria-pressed=true]');
    }
    if (id === 'canyon-wyrm') {
      await playOne('Arcane');
      await look('the Wyrm under the sand', '.wyrm.is-under');
      await press('.card-fan:not(.is-casting) .p-card:not(:disabled)');
      await look('no hand can reach it', '.arcade-btn.is-play:disabled');
      await press('.arcade-btn.is-discard');
      await look('the Wyrm back up', '.wyrm:not(.is-under)');
      return;
    }
    if (id === 'toll-keeper') {
      await press('.curio-lock');
      await show('.curio-lock', 1);
      await look('one Curio unlocked');
    }
    if (id === 'ghost-bride') {
      await press('.card-fan .p-card.is-wedded');
      await look('one of a couple lifted', '.card-fan .is-wedded[aria-pressed=true]');
      await press('.card-fan .p-card.is-wedded[aria-pressed=true]');
    }
    if (id === 'fen-ferryman') {
      await press('.card-fan .p-card:not(.is-marked)');
      await press('.arcade-btn.is-play');
      await look('cards in the boat', '.boat-seats > span:nth-child(2)');
    }
    if (id === 'mire-toad' || id === 'wicker-sentinel') {
      // Fire sets one alight. The other swallows two cards, then Frost empties it.
      if (id === 'mire-toad') {
        await playOne('Arcane');
        // On a slow machine the hand is still on its way back up here, and a press would miss the card.
        await look('a card in the toad', '.toad-belly > span');
      }
      await playOne('Fire');
      if (id === 'mire-toad') await look('cards in the toad', '.toad-belly > span:nth-child(2)');
      else await look('the Sentinel alight', '.wicker-fire');
      if (id === 'mire-toad') { await playOne('Frost'); await look('cards spat back', '.card-fan[data-expanded]'); }
      return;
    }
    if (id === 'frost-jelly') {
      await press('.card-fan .p-card.is-tangled');
      await press('.arcade-btn.is-discard');
      await look('one tangled card lifted, which will not be discarded', '.card-fan .is-tangled[aria-pressed=true]');
      await press('.card-fan .p-card.is-tangled');
    }
    await press('.card-fan .p-card:not(.is-caged, .is-webbed, .is-marked, .is-burning, .is-frozen, .is-tangled, .is-cocooned, .is-wedded, .is-netted, .is-charmed)');
    await press('.arcade-btn.is-play');
    await look(`${id}, after a play`, '.card-fan:not(.is-casting) .p-card:not(:disabled)');
  } }])),
  // What an opponent does to itself, to the purse and to the Discard button.
  ...Object.fromEntries([['steal', '.run-progress-gold .reach'], ['sap', '.arcade-btn.is-discard .reach']]
    .map(([id, mark]) => [`threat-${id}`, { profile: veteran, run: () => { const run = against('stone-titan'); return { ...run, enemyHp: run.enemyHp * 0.8, threat: id, marked: undefined }; }, async play({ look, press }) {
      await press('.menu-item', 'Continue');
      await look(`threat ${id}`, mark);
    } }])),
  // What each boss's trait has done to the hand after a play.
  ...Object.fromEntries([['blood-countess', '.card-effect.is-seep'], ['frostwarden', '.card-fan .p-card[aria-label*="of Frost"]'], ['iron-bear', '.p-card.is-marked'], ['stone-titan', '.p-card.is-rubble']]
    .map(([id, mark]) => [`trait-${id}`, { profile: veteran, run: () => { const run = against(id); return { ...run, threat: 'steal', marked: undefined }; }, async play({ look, press, show }) {
      await press('.menu-item', 'Continue');
      await press('.card-fan:not(.is-casting) .p-card:not(:disabled)');
      await press('.arcade-btn.is-play');
      await look(`${id}, after its trait`, `.card-fan:not(.is-casting) :is(${mark})`);
      if (id === 'iron-bear') {
        await press('.card-fan:not(.is-casting) .p-card:is([aria-label*="Jack"], [aria-label*="Queen"], [aria-label*="King"]):not(:disabled)');
        await press('.arcade-btn.is-discard');
        await look('the Bear fed, and its claws gone', '.enemy-deed');
        await show('.p-card.is-marked', 0);
      }
    } }])),
  // The longest warning any opponent gives.
  first_boss: { profile: newProfile(), run: () => {
    const run = startRun({ deck: 'vellum', omen: 0, seed: 'LAYOUT' });
    const foe = BOSSES.find((e) => e.id === 'blood-countess');
    return { ...startFight({ ...run, encounters: run.encounters.map((e, i) => (i === 2 ? { ...e, ...foe, traits: [], stages: 2 } : e)) }, 2), threat: 'thirst' };
  }, async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('a first boss, with its phases and its move said', '.card-fan .p-card');
  } },
  frostwarden: { profile: veteran, run: () => against('frostwarden'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('a hand about to be frozen', '.reach.is-rime');
    await press('.card-fan .p-card[aria-label*="of Nature"]');
    await look('the cards that would freeze', '.card-effect.is-ice.is-owed');
    await press('.card-fan .p-card[aria-pressed=true]');
    await press('.monster-card');
    await look('Frostwarden', 'dialog.enemy-plate[open]');
  } },
  shop: { profile: veteran, run: shop, async play({ look, press, buy, show }) {
    await press('.menu-item', 'Continue');
    await look('shop', '.shop-offer');
    if (await press.hover('.reagent-offer')) await look('a reagent read', '.reagent-cards');
    if (await buy.reads('.curio-row .shop-offer')) await look('shop, goods read by a tap', '.curiosa-tooltip');
    await buy('.curio-row .shop-offer');
    await look('shop, no room for a Curio', '[data-full=shelf] .curio-shelf');
    await press('[data-full=shelf] .curio-shelf button.sell-tag');
    await show('.shop-carried [data-curio]', curios.length - 1);
    await look('shop, a Curio sold', '[data-undo]:enabled');
    await press('[data-undo]');
    await show('.shop-carried [data-curio]', curios.length);
    await look('shop, the sale undone');
    await press.spread('.shop-carried > .curio-shelf');
    await look('shop, the pile spread');
    if (await buy.carry('.shop-carried .carried-spot:nth-child(2) [data-curio]', '.shop-display')) {
      await show('.shop-carried [data-curio]', curios.length - 1);
      await press('[data-undo]');
      await show('.shop-carried [data-curio]', curios.length);
    }
    // Picked, it shows what it would sell for, and a press on that sells it.
    await press.spread('.shop-carried > .curio-shelf');
    if (await buy.reads('.shop-carried .carried-spot:nth-child(2) [data-curio]')) {
      await look('shop, a carried Curio picked', '.curiosa-tooltip');
      await press('.carried-spot:nth-child(2) button.sell-tag');
      await show('.shop-carried [data-curio]', curios.length - 1);
      await press('[data-undo]');
      await show('.shop-carried [data-curio]', curios.length);
    }
    await buy('.curio-row .shop-offer');
    await press('[data-full] .curio-shelf button.sell-tag');
    await show('.shop-carried [data-curio]', curios.length - 1);
    await press.spread('.shop-carried > .satchel');
    await press('.shop-carried .satchel-slot');
    await look('shop, a reagent in use', '.shop-detail');
    await press('.shop-put-back');
    await show('.shop-detail', 0);
    await buy('.shop-offer.tome');
    await look('a hand gains a level', '.hand-level');
    await show('.hand-level', 0);
    await look('shop, a Tome bought', '.goods-spot:has(.tome:disabled)');
    await buy('.shop-offer.is-specimen');
    await look('shop, a specimen bought', '.goods-spot:has(.is-specimen:disabled)');
  } },
  // The longest abilities, met on a first run: no reagents, and the portrait at its largest.
  first_ability: { profile: newProfile(), run: () => firstFoe('spore-cap'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('an ability in a first run', '.monster-card');
  } },
  first_ability_long: { profile: newProfile(), run: () => firstFoe('wicker-sentinel'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('the longest ability in a first run', '.monster-card');
  } },
  first_shop: { profile: newProfile(), run: () => {
    const run = startFight(startRun({ deck: 'vellum', omen: 0, seed: 'LAYOUT' }), 0);
    const open = openShop({ ...run, enemyHp: 0 }, newProfile()).run;
    // The longest rules there are.
    return { ...open, gold: 60, event: null, shopRelics: longest.slice(0, 3) };
  }, async play({ look, press, buy, show }) {
    await press('.menu-item', 'Continue');
    await look('first shop', '.shop-offer');
    if (await buy.reads('.curio-row .shop-offer')) await look('first shop, goods read by a tap', '.curiosa-tooltip');
    await buy('.curio-row .shop-offer');
    await show('.shop-carried [data-curio]', 1);
    await show('.curio-row .shop-offer', 2);
    await look('first shop, a Curio bought');
    await press('.shop-next');
    await show('.card-fan [data-card]:enabled');
    await look('bought Curio in the next fight', `.curio-shelf [data-curio="${curios[0].id}"]`);
  } },
  trophy: { profile: veteran, run: () => ({ ...stocked(4), trophy: ['molten-glass', 'silver-pin', 'warding-thread'] }), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('trophy, three offers', '.trophy-offer');
    await press('.trophy-offer');
    await press('.trophy-card:enabled');
    await look('trophy, a card chosen', '.trophy-card[aria-pressed=true]');
    await press('.trophy-actions .is-next');
    await look('trophy, cards changed', '.trophy-card.is-changed');
  } },
  // The fewest goods there are: one Tome beside the Reliquary Deck's two Curios.
  shop_few: { profile: veteran, run: () => ({ ...usual(), shopRelics: FINISHED.slice(0, 2), apothecary: [], crate: null }), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('shop with little in it', '.shop-offer.tome');
  } },
  crate: { profile: veteran, run: usual, async play({ look, press, buy, show }) {
    await press('.menu-item', 'Continue');
    await show('.shop-offer.crate');
    await look('usual shop');
    await buy('.shop-offer.crate');
    await show('.crate-room .shop-offer', 3);
    await look('shop, a crate opened', '.shop-next:disabled');
    // A Weightless one always fits, so it would not be refused, and selling the first of these frees no room.
    await buy('.crate-room .shop-offer:not(:has(.is-weightless))');
    await press('[data-full=shelf] .carried-spot:nth-child(2) button.sell-tag');
    await show('.shop-carried [data-curio]', curios.length - 1);
    // Its rule is already read, so a tap takes it.
    await press('.crate-room .shop-offer');
    await show('.shop-carried [data-curio]', curios.length);
    await look('shop, a Curio taken from the crate', '.shop-felt:not([data-unpacking]) .curio-row .shop-offer');
  } },
  // The three longest rules there are, each with a finish's own line under it.
  crate_long: { profile: veteran, run: () => ({ ...usual(), crate: { kind: 'curio', cost: 0, items: longest.slice(0, 3).map((r, i) => withFinish(r, ['lustrous', 'weightless', 'radiant'][i])) } }), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('shop, a crate of long rules', '.crate-leave');
    await press('.crate-leave');
    await look('shop, a crate left', '.shop-felt:not([data-unpacking]) .shop-next:enabled');
  } },
  // One with cards and one with two choices are the tallest there are.
  furnace: { profile: veteran, run: meeting('crucible'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('someone met, with cards', '.event-choice');
    await press('.event-choice');
    await look('someone met, answered', '.event-felt[data-answered]');
  } },
  tailor: { profile: veteran, run: meeting('aether-vellum'), async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await press('.event-choice');
    await look('someone met, pocket sewn', '.event-pockets');
  } },
  library: { profile: veteran, run: meeting('library'), async play({ look, press, show }) {
    await press('.menu-item', 'Continue');
    await look('someone met, two choices', '.event-choice');
    await press('.event-choice');
    await show('.hand-level');
    await show('.hand-level', 0);
    await look('someone met, studied', '.event-felt[data-answered]');
  } },
  // Naming the Curio it asks for and both finishes makes this the longest offer anyone makes.
  collector: { profile: veteran, run: () => {
    const run = meeting('collector')();
    return { ...run, relics: [FINISHED[0], ...run.relics.slice(1)] };
  }, async play({ look, press }) {
    await press('.menu-item', 'Continue');
    await look('someone met, asking for a Curio', '.event-choice');
    await press('.event-choice');
    await look('someone met, a Curio traded', '.event-felt[data-answered]');
  } },
  ...Object.fromEntries([['salt', 'philosophers-salt'], ['alchemist', 'transmutation'], ['dice', 'dice-table'], ['duelist', 'duelist']].map(([scene, id]) => [scene, {
    profile: veteran, run: meeting(id), async play({ look, press, show }) {
      await press('.menu-item', 'Continue');
      await look(`someone met, ${scene}`, '.event-choice');
      await press('.event-choice');
      if (scene === 'duelist') {
        await show('.hand-level');
        await show('.hand-level', 0);
      }
      await look(`someone met, ${scene} answered`, '.event-felt[data-answered]');
    },
  }])),
  end: { profile: veteran, run: () => ended('victory'), async play({ look, press, show }) {
    await press('.menu-item', 'Continue');
    await show('.end-earned .cabinet-item', 9);
    await look('victory', '.is-victory .end-way');
    await press('.end-earned button');
    await look('victory, a find up close', '.closeup-words .end-deed');
    await press('.closeup-close');
    await show('.cabinet-item.is-held', 0);
  } },
  // A first win, which can add two dozen things at once.
  end_many: { profile: veteran, run: () => ({ ...ended('victory'), unlocks: RELIC_POOL.slice(20, 44).map((r) => ({ kind: 'curio', id: r.id, name: r.name })) }), async play({ look, press, show }) {
    await press('.menu-item', 'Continue');
    await show('.end-earned .cabinet-item', 24);
    await look('first victory', '.is-victory .end-way');
  } },
  // One of every kind of find, with a new system above them.
  end_mixed: { profile: veteran, run: () => ({ ...ended('victory'), unlocks: EVERY_KIND }), async play({ look, press, show }) {
    await press('.menu-item', 'Continue');
    await show('.end-earned .cabinet-item', EVERY_KIND.length - 1);
    await look('mixed victory', '.is-victory .end-way');
  } },
  // A hand of five and the most a loss can say: a new system, and three finds beneath it.
  lost: { profile: seeker, run: () => lastPlay(4, [{ kind: 'mechanic', id: 'tomes', name: 'Tomes' }, ...finds(3)]), play: lose('defeat') },
  // A boss fills the table with a wider painting.
  lost_many: { profile: seeker, run: () => lastPlay(5, [...EVERY_KIND, ...finds(8, 24)]), play: lose('defeat, many finds') },
  lost_bare: { profile: seeker, run: () => lastPlay(5, []), play: lose('defeat, nothing found') },
};

/* ---- The browser ---- */

const CHROME = [
  process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && fs.existsSync(p));
if (!CHROME) {
  console.error('This check needs Chrome. Set CHROME to its path.');
  process.exit(1);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const fileCache = new Map();
// Serve the actual Pages build under its deployment prefix, or a normal local build at /.
const base = args.base ?? '/';
const server = http.createServer((req, res) => {
  const route = new URL(req.url, 'http://x').pathname;
  if (!route.startsWith(base)) return res.writeHead(404).end();
  const pathname = '/' + (route.slice(base.length) || 'index.html');
  const file = path.join(DIST, pathname);
  if (!file.startsWith(DIST + path.sep)) return res.writeHead(404).end();
  let cached = fileCache.get(file);
  if (!cached) {
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
    cached = { body: fs.readFileSync(file), type: TYPES[path.extname(file)] ?? 'application/octet-stream' };
    // Pictures to look at need the real art. The check itself only needs its size.
    const plain = !args.shots && !('art' in args) && cached.type === 'image/webp' && plainArt(cached.body);
    if (plain) cached = { body: plain, type: TYPES['.svg'] };
    fileCache.set(file, cached);
  }
  const headers = { 'content-type': cached.type, 'content-length': cached.body.length };
  if (pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
  res.writeHead(200, headers).end(cached.body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}${base}`;

const activeChildren = new Set();
async function launchOnce() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-layout-'));
  const browser = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--hide-scrollbars', '--disable-extensions', '--disable-sync', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: 'ignore' });
  const entry = { browser, home };
  activeChildren.add(entry);
  const exited = new Promise((r) => browser.once('exit', r));
  const close = async () => {
    activeChildren.delete(entry);
    if (!browser.killed) browser.kill();
    const stuck = setTimeout(() => browser.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(stuck);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    return { browse: await connect(home), close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function launch() {
  try {
    return await launchOnce();
  } catch {
    return await launchOnce();
  }
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    for (const { browser, home } of activeChildren) {
      try { browser.kill('SIGKILL'); } catch {}
      try { fs.rmSync(home, { recursive: true, force: true }); } catch {}
    }
    server.close();
    process.exit(128 + os.constants.signals[signal]);
  });
}

async function connect(home) {
  const portFile = path.join(home, 'DevToolsActivePort');
  const deadline = Date.now() + 30000;
  let port, address;
  do {
    if (fs.existsSync(portFile)) [port, address] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
    if (port && address) break;
    if (Date.now() > deadline) throw new Error('Chrome did not open its debugging port');
    await wait(40);
  } while (true);
  const socket = new WebSocket(`ws://127.0.0.1:${port}${address}`);
  await new Promise((r, fail) => { socket.onopen = r; socket.onerror = fail; });
  const waiting = new Map();
  const listeners = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) {
      if (m.method) {
        const key = `${m.sessionId ?? ''}:${m.method}`;
        const list = listeners.get(key);
        if (list) {
          listeners.delete(key);
          for (const fn of list) fn(m.params);
        }
      }
      return;
    }
    const entry = waiting.get(m.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    waiting.delete(m.id);
    if (m.error) entry.fail(new Error(m.error.message));
    else entry.done(m.result);
  };
  socket.onclose = () => {
    for (const { timer, fail } of waiting.values()) {
      clearTimeout(timer);
      fail(new Error('Chrome disconnected'));
    }
    waiting.clear();
  };
  const browse = (method, params = {}, sessionId) => new Promise((done, fail) => {
    if (socket.readyState !== WebSocket.OPEN) return fail(new Error('Chrome disconnected'));
    const request = ++id;
    const timer = setTimeout(() => {
      waiting.delete(request);
      fail(new Error(`Chrome timed out on ${method}`));
    }, 30000);
    waiting.set(request, { done, fail, timer });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  browse.once = (method, sessionId, timeoutMs = 15000) => new Promise((resolve) => {
    const key = `${sessionId ?? ''}:${method}`;
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; clearTimeout(timer); resolve(val); } };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const list = listeners.get(key) ?? [];
    list.push(finish);
    listeners.set(key, list);
  });
  return browse;
}

const found = [];
let looked = 0;
const samples = [];
// Keep one warm browser context and tab per worker. Only asset caches carry
// over. A new document receives its fixture before any game code can run.
async function worker(browse) {
  const { browserContextId } = await browse('Target.createBrowserContext');
  const { targetId } = await browse('Target.createTarget', { url: `${url}favicon.svg`, browserContextId });
  const { sessionId } = await browse('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browse(method, params, sessionId);
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    // Chrome's mute flag still mixes audio. Skip that and the speculative
    // idle artwork queue. Visible images still load and decode normally.
    delete window.AudioContext;
    window.requestIdleCallback = () => 0;
    if (sessionStorage.layoutFixture) {
      const state = JSON.parse(sessionStorage.layoutFixture);
      sessionStorage.clear();
      localStorage.clear();
      Object.assign(localStorage, state);
      window.layoutSeeded = true;
    }
    window.layoutErrors = [];
    addEventListener('error', e => layoutErrors.push(e.message));
    addEventListener('unhandledrejection', e => layoutErrors.push(String(e.reason)));
  ` });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await run(`(${locate.toString()})(${JSON.stringify({ selector: 'svg', text: '', timeout: 5000 })})`);
  return { send, run, loaded: () => browse.once('Page.loadEventFired', sessionId, 15000) };
}

async function visit({ send, run, loaded }, { size, scene, as }) {
  const large = as.includes('large');
  const cutout = as.includes('cutout');
  const where = as ? `${size} ${as}` : size;
  let checks = 0;
  const faults = [];
  const [width, height] = size.split('x').map(Number);
  const touch = Math.min(width, height) < 500;
  // Only where things are matters, so a wide screen is painted coarsely. Painting it in full takes most of the time.
  const deviceScaleFactor = args.shots || width * height < 1.5e6 ? 1 : 0.4;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
  const [above, below, aside] = (cutout && CUTOUTS[size]) || [0, 0, 0];
  // The last play in this tab may have left some.
  if (cutout || 'every' in args) await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: above, bottom: below, left: aside, right: aside } });
  const mouse = (type, at, more = {}) => send('Input.dispatchMouseEvent', { type, ...at, ...more });
  // Only a press may scroll its target into reach. Observing a screen must never fix it.
  const find = (selector, { text = '', count, press = false, timeout = 5000 } = {}) =>
    run(`(${locate.toString()})(${JSON.stringify({ selector, text, count, press, timeout })})`);
  const show = (selector, count, text) => find(selector, { count, text });
  const click = async (at) => {
    if (touch) {
      // Sent together. Waiting to hear back first let a busy machine hold the finger down long enough to be a long press.
      await Promise.all([
        send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }),
        send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
      ]);
    } else {
      await mouse('mousePressed', at, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseReleased', at, { button: 'left', clickCount: 1 });
    }
  };
  const press = async (selector, text) => click(await find(selector, { text, press: true }));
  press.maybe = async (selector) => {
    const at = await find(selector, { press: true, timeout: 0 });
    if (at) await click(at);
    return Boolean(at);
  };
  /** A quick flick of a finger, from one thing to the middle of another. */
  const carry = async (selector, to) => {
    const from = await find(selector, { press: true });
    const end = await run(`(() => { const r = document.querySelector(${JSON.stringify(to)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (const part of [0.3, 0.7, 1]) {
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (end.x - from.x) * part, y: from.y + (end.y - from.y) * part }] });
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  /** Goods are pressed with a mouse. A finger carries them to the player's side, since its tap only reads them. */
  const buy = (selector) => (touch ? carry(selector, '.shop-felt .curio-shelf') : press(selector));
  /** Moves something with a finger, where there is one. The next tap has to be heard. */
  buy.carry = async (selector, to) => {
    if (touch) await carry(selector, to);
    return touch;
  };
  /** Taps goods to read them, where a tap does that. */
  buy.reads = async (selector) => {
    if (touch) await press(selector);
    return touch;
  };
  /** What the player carries in the shop lies in a closed pile. The pointer coming to it, or a finger's first tap, spreads it. */
  press.spread = async (pile) => {
    for (let tries = 0; ; tries++) {
      // One still gathering moves out from under the pointer, so it is followed.
      const at = await find(`${pile} > .carried-spot:nth-last-child(1 of .carried-spot) > button:first-child`, { press: true });
      if (touch) await click(at);
      else await mouse('mouseMoved', at);
      if (tries === 3) {
        await show(`${pile}[data-spread]`);
        return;
      }
      if (await find(`${pile}[data-spread]`, { timeout: 400 }).catch(() => null)) return;
    }
  };
  /** Rests a mouse on something, where there is one, until the next look is over. */
  let resting = false;
  press.hover = async (selector) => {
    resting = !touch;
    if (resting) await mouse('mouseMoved', await find(selector, { press: true }));
    return !touch;
  };
  // Use the same mouse/touch path as other controls and verify the selected tab.
  press.each = async function* (selector) {
    await show(selector);
    const tabs = await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el => [el.id, el.textContent])`);
    for (const [id, label] of tabs) {
      await press('#' + id);
      await show('#' + id + '[aria-selected=true]');
      yield label.replace(/\d.*/, '');
    }
  };
  const escape = async () => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: 'Escape', windowsVirtualKeyCode: 27 });
    }
  };
  /** Clears what a field holds and writes this in it. */
  const type = async (selector, text) => {
    await show(selector);
    await run(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select(); return true; })()`);
    await send('Input.insertText', { text });
  };
  const still = () => run(`(${stable.toString()})()`);
  const open = async () => {
    const ready = loaded();
    await send('Page.navigate', { url });
    if (!await ready) throw new Error('page load timed out');
    if (!await run('window.layoutSeeded')) throw new Error('missing layout fixture');
    await find('.menu-item', { timeout: 15000 });
    await run('document.fonts.ready.then(() => true)');
    // locate checks the hit target before pressing. The title itself, like
    // every other measured screen, settles in look().
  };
  let clock;
  const shoot = async (what, failed = false) => {
    const dir = args.shots || (failed && args.failures);
    if (!dir) return;
    fs.mkdirSync(dir, { recursive: true });
    const { data } = await send('Page.captureScreenshot');
    fs.writeFileSync(path.join(dir, `${where.replaceAll(' ', '-')}-${what.replace(/\W+/g, '-')}.png`), Buffer.from(data, 'base64'));
  };
  const hands = {
    buy, press, show, type, escape, run,
    /** As a player would: with its own button where there is one. */
    close: async () => {
      if (!await press.maybe('dialog[open] :is(form[method=dialog] button, .way-out)')) await escape();
      await show('dialog', 0);
    },
    choose: async (count) => {
      for (let i = 1; i <= count; i++) {
        await press('.card-fan [data-card][aria-pressed=false]');
        await show('.card-fan [aria-pressed=true]', i);
      }
    },
    look: async (what, shows, text) => {
      if (shows) await show(shows, undefined, text);
      if (!touch && !resting) await mouse('mouseMoved', { x: 1, y: height - 1 });
      resting = false;
      await still();
      checks++;
      const problems = await run(`(${inspect.toString()})(${JSON.stringify(MAY_SCROLL)}, ${JSON.stringify([above, aside, below])})`);
      for (const problem of problems) faults.push({ size: where, what, problem });
      await shoot(what, problems.length > 0);
    },
  };
  const began = performance.now();
  try {
    const { profile, run: start, random, before, play } = SCENES[scene];
    const state = {
      'curiosa.preferences': JSON.stringify({
        ...(scene !== 'title' && !args.shots && { speed: 'turbo' }),
        ...(large && { largeText: true, highContrast: true }),
      }),
      'curiosa.profile': JSON.stringify(profile),
      ...(start && { 'curiosa.run': serializeRun(start()), 'curiosa.log': JSON.stringify([{ seed: 'LAYOUT', title: 'A run', lines: ['A move'] }]) }),
    };
    const first = [random && `Math.random = () => ${random}`, before && `{ ${before} }`].filter(Boolean).join(';');
    if (first) clock = (await send('Page.addScriptToEvaluateOnNewDocument', { source: first })).identifier;
    await run(`sessionStorage.layoutFixture = JSON.stringify(${JSON.stringify(state)}); true`);
    await open();
    if (large) await show('html[data-large-text][data-high-contrast]');
    await play(hands);
    const errors = await run('window.layoutErrors');
    if (errors.length) throw new Error(errors.join(', '));
  } catch (error) {
    faults.push({ size: where, what: scene, problem: `could not be played: ${error.message.split('\n')[0]}` });
    console.error(where, scene, error.message.split('\n')[0]);
    await shoot(`${scene}-stopped`, true).catch(() => {});
  } finally {
    if (clock) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clock });
    clock = undefined;
  }
  const ms = Math.round(performance.now() - began);
  samples.push({ scene, size: where, ms });
  return { checks, faults };
}

/** More plays than this going wrong is no accident, so they are reported without another look. */
const REPLAYS = 12;

const began = Date.now();
let failed = false;
let browser;
try {
  const every = 'every' in args;
  const as = ['large', 'cutout'].filter((kind) => kind in args).join(' ');
  const { mode, scenes, work } = every
    ? { mode: 'every', scenes: Object.keys(SCENES), work: everyPlay(SIZES, Object.keys(CUTOUTS), Object.keys(SCENES), args.part) }
    : plan(args, 'cutout' in args ? Object.keys(CUTOUTS) : SIZES, Object.keys(SCENES));
  if (!every) for (const play of work) play.as = as;
  const tabs = Math.min(work.length, Number(args.tabs ?? (process.env.CI ? 4 : 3)));
  if (!Number.isInteger(tabs) || tabs < 1) throw new Error('Invalid --tabs');
  console.log(`Layout ${mode}${args.part ? ` ${args.part}` : ''}, ${work.length} plays: ${scenes.join(', ')}`);
  const large = 'large' in args;
  const cache = process.env.CI || args.shots || args.failures || every ? null : layoutCache(CHROME, { base, large, cutout: 'cutout' in args, art: 'art' in args });
  let cached = 0;
  const queue = work.filter(({ size, scene }) => {
    const count = !('fresh' in args) && cache?.read(size, scene);
    if (count) cached += count;
    return !count;
  });
  const total = queue.length;
  let done = 0;
  if (cached) console.log(`  Reused ${cached} passing screens (--fresh to replay)`);
  /** Plays each of these in a browser of its own, and returns what went wrong with each that did. */
  const playAll = async (plays, tabs) => {
    const left = [...plays];
    const wrong = [];
    browser = await launch();
    await Promise.all(Array.from({ length: Math.min(left.length, tabs) }, async () => {
      let tab;
      while (left.length) {
        const play = left.shift();
        const { size, scene } = play;
        let result;
        try {
          tab ??= await worker(browser.browse);
          result = await visit(tab, play);
        } catch (error) {
          // The tab itself broke, so the next play gets a new one.
          tab = undefined;
          result = { checks: 0, faults: [{ size, what: scene, problem: `could not be played: ${error.message.split('\n')[0]}` }] };
        }
        const { checks, faults } = result;
        looked += checks;
        if (faults.length) wrong.push({ ...play, checks, faults });
        cache?.write(size, { [scene]: faults.length ? 0 : checks });
        done++;
        if (!process.env.CI && done <= total && (done % 20 === 0 || done === total)) console.log(`  [${done}/${total}]`);
      }
    }));
    await browser.close();
    browser = undefined;
    return wrong;
  };
  let wrong = queue.length ? await playAll(queue, tabs) : [];
  // A machine that stalls can fail a play by itself. A fault in the game comes back in a new browser with less going on.
  if (wrong.length && wrong.length <= REPLAYS) {
    const first = wrong;
    for (const { checks } of first) looked -= checks;
    console.log(`Playing ${first.length} again: ${first.map(({ size, scene, as }) => [size, as, scene].filter(Boolean).join(' ')).join(', ')}`);
    wrong = await playAll(first, Math.min(tabs, 2));
    for (const { size, scene, as, faults } of first) {
      if (wrong.some((play) => play.size === size && play.scene === scene && play.as === as)) continue;
      console.log(`${process.env.CI ? '::warning title=Layout passed on a second try::' : 'Passed on a second try: '}${size}${as && ` ${as}`} ${faults.map(({ what, problem }) => `${what}: ${problem}`).join('; ')}`);
    }
  }
  found.push(...wrong.flatMap(({ faults }) => faults));
  report(samples, { large, tabs, shots: args.shots, verbose: 'timings' in args, failed: found.length > 0 });
  // The same fault at many sizes is one thing to fix.
  const faults = new Map();
  for (const { size, what, problem } of found) {
    const fault = `${what}: ${problem.replace(/ at [-\d ]+$| by \d+px$/, '')}`;
    faults.set(fault, [...(faults.get(fault) ?? []), `${size}${problem.match(/(?: at| by) ([-\d ]+(?:px)?)$/)?.[1].replace(/^/, ' (') ?? ''}${/(?: at| by) [-\d ]+(px)?$/.test(problem) ? ')' : ''}`]);
  }
  for (const [fault, where] of faults) console.log(`${fault}\n    ${where.join(', ')}`);
  failed = found.length > 0 || !(looked + cached);
  console.log(`${failed ? '\n' : ''}${looked + cached} screens, ${faults.size || 'no'} ${faults.size === 1 ? 'fault' : 'faults'}, in ${Math.round((Date.now() - began) / 1000)}s`);
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await browser?.close();
  server.close();
}
process.exit(failed ? 1 : 0);
