import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deal } from './share.mjs';

/** The smallest phone, and a small one on its side, where most faults start. */
const quick = ['320x540', '667x375'];
/** As an app on Apple's screens: one phone each way up, and a tablet. */
const cutouts = ['375x812', '812x375', '744x1133'];

// Which scenes show each component, to suggest when none are named. Shared styles,
// game rules, new files and incomplete Git history all get every scene.
const routes = [
  ['ShopPanel.tsx ShopBoss.tsx PursePile.tsx purse-pile.css shop.css', 'shop shop_few bench first_shop crate crate_long'],
  ['CrateRoom.tsx crate-room.css', 'crate crate_long'],
  ['OpeningRoom.tsx opening.css', 'opening opening_two setup_first'],
  ['KeeperPainting.tsx keepers.css', 'shop first_shop opening'],
  ['ReagentBench.tsx reagent-bench.css', 'shop bench'],
  ['ShopArt.tsx', 'shop first_shop crate fight'],
  ['EventPanel.tsx EventArt.tsx event.css', 'furnace tailor library collector salt alchemist dice duelist trophy'],
  ['Dice.tsx dice.css', 'dice'],
  ['ActTurn.tsx act-turn.css', 'first_shop'],
  ['HandLevel.tsx hand-level.css', 'shop library duelist'],
  ['TrophyPanel.tsx trophy.css', 'trophy'],
  ['CollectionDialog.tsx CollectionShelves.tsx CollectionHeld.tsx collection.css', 'collection ledger first'],
  ['CollectionLedger.tsx', 'collection ledger'],
  ['CabinetPiece.tsx cabinetPieces.tsx CabinetCloseup.tsx cabinet-closeup.css CurioRooms.tsx cabinet-room.css', 'collection end end_many end_mixed lost lost_many lost_bare'],
  ['dealt.css', 'title fight setup setup_first desktop'],
  ['DealtMenu.tsx DealtMoments.tsx HowToPlay.tsx how-to-play.css Options.tsx RunScreen.tsx run-screen.css', 'title fight desktop'],
  ['Bindings.tsx', 'title desktop'],
  ['MainMenu.tsx title.css', 'title desktop'],
  ['Crash.tsx crash.css', 'crash'],
  ['RunSetup.tsx', 'setup setup_first'],
  ['run-setup.css DeckBack.tsx', 'setup setup_first'],
  ['DeckDialog.tsx', 'fight deck'],
  ['EnemyInspectDialog.tsx enemy-held.css', 'fight golem'],
  ['EndScreen.tsx', 'end end_many end_mixed lost lost_many lost_bare'],
  ['BossPainting.tsx boss-painting.css', 'idle-stone-titan idle-seraph idle-iron-bear idle-blood-countess idle-forge-golem idle-frostwarden idle-blight-treant'],
];
export const consumers = new Map(routes.flatMap(([files, scenes]) =>
  files.split(' ').map(file => ['src/components/' + file, scenes.split(' ')])));
consumers.set('src/styles/end-screen.css', ['end', 'end_many', 'end_mixed', 'lost', 'lost_many', 'lost_bare']);
consumers.set('src/findPieces.ts', ['collection', 'first']);
consumers.set('src/collectionSets.ts', ['collection', 'first']);
consumers.set('src/styles/deck.css', ['fight', 'deck']);
consumers.set('src/keepers.ts', ['shop', 'first_shop', 'opening']);
consumers.set('src/useShopDrag.ts', ['shop', 'shop_few', 'first_shop', 'crate', 'crate_long']);

export function changedFiles(root = fileURLToPath(new URL('../', import.meta.url))) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    // Compare commits separately so local edits that undo a branch change
    // cannot hide it. Disable rename detection to include both paths.
    const branch = git('diff', '--name-only', '--no-renames', '-z', 'origin/main...HEAD', '--');
    const local = git('status', '--porcelain=v1', '--no-renames', '-z', '-uall');
    return [...new Set([...branch.split('\0'), ...local.split('\0').map(entry => entry.slice(3))].filter(Boolean))];
  } catch {
    return [];
  }
}

export function affected(files, all) {
  const wanted = new Set();
  for (const file of files) {
    if (/^(\.claude\/worktrees\/|node_modules$|Docs\/|tests\/|README\.md$|AGENTS\.md$)/.test(file)) continue;
    const scenes = consumers.get(file);
    if (!scenes || scenes.some(scene => !all.includes(scene))) return all;
    for (const scene of scenes) wanted.add(scene);
  }
  return wanted.size ? all.filter(scene => wanted.has(scene)) : all;
}

// Roughly how many seconds each scene takes on CI, where it isn't about 1.5. Only the sharing out depends on these,
// so a stale figure makes a run a little longer and never skips anything.
export const seconds = {
  collection: 12.8, fight: 7.0, title: 5.2, 'mire-toad': 4.1, shop: 3.0, lost_many: 2.5, first: 2.5, lost_bare: 2.4,
  setup: 2.3, bench: 2.3, 'blight-heron': 2.2, lost: 2.1, 'toll-keeper': 2.0, 'stone-angel': 1.9, 'canyon-wyrm': 1.9,
  setup_first: 1.9, 'haunted-cage': 1.9, 'stone-idol': 1.8, brander: 1.8, 'gorge-angler': 1.8, 'cloister-statue': 1.8,
  'frost-jelly': 1.8, 'fen-ferryman': 1.8,
  ...Object.fromEntries('trophy boss first_boss end end_many end_mixed furnace tailor library collector salt alchemist dice duelist first_ability first_ability_long opening_two first_triple threat-sap threat-steal trait-blood-countess trait-frostwarden trait-iron-bear trait-stone-titan idle-blight-treant idle-seraph idle-blood-countess idle-iron-bear'
    .split(' ').map((scene) => [scene, 0.9])),
};

/** The widest screens take over twice as long to draw without a graphics card. */
const cost = ({ size, scene }) => {
  const [width, height] = size.split('x').map(Number);
  const area = width * height;
  return (seconds[scene] ?? 1.5) * (area > 6e6 ? 2.5 : area > 3.5e6 ? 1.8 : 1);
};

/** Every scene at every size, dealt into even parts. */
const share = (sizes, scenes, part, parts) =>
  deal(scenes.flatMap(scene => sizes.map(size => ({ size, scene }))), cost, part, parts);

/** The sizes CI plays again with Larger Text and High Contrast on. */
const enlarged = ['320x540', '360x780', '768x1024', '1280x600'];

/** Representative breakpoint viewports for combat-enemy variants that share the core fight table layout. */
const variantSets = (sizes, apple) => {
  const pick = (pool, wanted) => {
    const found = wanted.filter((s) => pool.includes(s));
    return found.length ? found : pool.slice(0, 1);
  };
  return [
    ['', pick(sizes, ['320x540', '390x844', '740x340', '768x1024', '1280x600'])],
    ['large', ['320x540']],
    ['cutout', pick(apple, ['375x812'])],
  ];
};

/**
 * Everything CI plays, dealt into even parts: every core scene at every size, again with larger text, and again as an
 * app on Apple's screens; combat-enemy variants at representative breakpoints across every layout regime.
 */
export function everyPlay(sizes, apple, scenes, piece = '1/1', variants = new Set()) {
  const [part, parts] = piece.split('/').map(Number);
  const full = [['', sizes], ['large', enlarged], ['cutout', apple]];
  const tiered = variantSets(sizes, apple);
  const plays = scenes.flatMap((scene) =>
    (variants.has(scene) ? tiered : full).flatMap(([as, list]) => list.map((size) => ({ size, scene, as }))),
  );
  if (!/^\d+\/\d+$/.test(piece) || part < 1 || part > parts || parts > plays.length) throw new Error('Invalid --part');
  return deal(plays, cost, part, parts);
}

/** Why a pass is refused here, before it waits for a place. CI plays everything, so doing it here too only loads the Mac. */
export function leftToCI(args, changes = changedFiles) {
  const whole = ['check', 'full', 'every', 'part', 'table'].some(key => key in args);
  if (args.only && !whole) return '';
  const known = [...new Set([...consumers.values()].flat())];
  const touched = affected(changes(), known);
  return 'CI plays every scene at every size. Here, name the few you are working on with --only, and --size for other screens.\n' +
    (touched === known ? 'These changes may show in any scene.' : `These changes show in: ${touched.join(', ')}`);
}

export function plan(args, sizes, all, ci = Boolean(process.env.CI), changes = changedFiles) {
  const refused = !ci && leftToCI(args, changes);
  if (refused) throw new Error(refused);
  const modes = ['quick', 'full', 'size', 'part'].filter(key => key in args);
  if (modes.length > 1) throw new Error('Choose one layout mode.');
  const mode = modes[0] ?? (ci ? 'full' : 'quick');
  if (ci && (mode === 'quick' || 'only' in args)) throw new Error('CI must cover every scene in its shard.');
  const [part, parts] = (args.part ?? '1/1').split('/').map(Number);
  if (mode === 'part' && (!/^\d+\/\d+$/.test(args.part) || part < 1 || part > parts || parts > sizes.length * all.length)) throw new Error('Invalid --part');
  const selected = mode === 'size' ? args.size?.split(',') :
    mode !== 'quick' ? sizes : 'cutout' in args ? cutouts : quick;
  const scenes = ci ? all : args.only.split(',');
  if (!selected?.length || selected.some(size => !/^[1-9]\d*x[1-9]\d*$/.test(size)) ||
      scenes.some(scene => !all.includes(scene))) throw new Error('Invalid or empty layout selection.');
  return { mode, sizes: selected, scenes, work: share(selected, scenes, part, parts) };
}
