import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deal } from './share.mjs';

/** The smallest phone, a larger one, a small phone on its side and a short computer window. */
const quick = ['320x540', '360x780', '667x375', '1280x600'];
/** As an app on Apple's screens: one phone each way up, and a tablet. */
const cutouts = ['375x812', '812x375', '744x1133'];

// Only narrow iteration for components with known consumers. Shared styles,
// game rules, new files and incomplete Git history all get every scene.
const routes = [
  ['ShopPanel.tsx ShopBoss.tsx shop.css', 'shop bench first_shop crate crate_long'],
  ['CrateRoom.tsx crate-room.css', 'crate crate_long'],
  ['ReagentBench.tsx reagent-bench.css', 'shop bench'],
  ['ShopArt.tsx', 'shop first_shop crate fight'],
  ['EventPanel.tsx EventArt.tsx event.css', 'furnace tailor library collector salt alchemist dice duelist trophy'],
  ['TrophyPanel.tsx trophy.css', 'trophy'],
  ['CollectionDialog.tsx CollectionShelves.tsx CollectionHeld.tsx collection.css', 'collection ledger dealt first'],
  ['CollectionLedger.tsx', 'collection ledger dealt'],
  ['CabinetPiece.tsx cabinetPieces.tsx CabinetCloseup.tsx cabinet-closeup.css CurioRooms.tsx cabinet-room.css', 'collection end end_many end_mixed lost lost_many lost_bare'],
  ['dealt.css', 'title fight setup setup_first'],
  ['DealtMenu.tsx DealtMoments.tsx HowToPlay.tsx how-to-play.css Options.tsx RunScreen.tsx run-screen.css', 'title fight'],
  ['RunSetup.tsx', 'setup setup_first'],
  ['run-setup.css DeckBack.tsx', 'setup setup_first daily daily_long'],
  ['DailySetup.tsx daily.css', 'daily daily_long'],
  ['DeckDialog.tsx', 'fight deck'],
  ['EnemyInspectDialog.tsx enemy-held.css', 'fight golem'],
  ['EndScreen.tsx', 'end end_many end_mixed lost lost_many lost_bare'],
  ['BossPainting.tsx boss-painting.css', 'idle-stone-titan idle-seraph idle-iron-bear idle-blood-countess idle-forge-golem idle-frostwarden idle-blight-treant'],
];
const consumers = new Map(routes.flatMap(([files, scenes]) =>
  files.split(' ').map(file => ['src/components/' + file, scenes.split(' ')])));
consumers.set('src/styles/end-screen.css', ['end', 'end_many', 'end_mixed', 'lost', 'lost_many', 'lost_bare']);
consumers.set('src/findPieces.ts', ['collection', 'dealt', 'first']);
consumers.set('src/collectionSets.ts', ['collection', 'dealt', 'first']);
consumers.set('src/styles/deck.css', ['fight', 'deck']);
consumers.set('src/useShopDrag.ts', ['shop', 'first_shop', 'crate', 'crate_long']);

/** Screens without the table. Any scene not named here shows it, so a new opponent is covered from the start. */
const elsewhere = new Set(('title dealt setup setup_first daily daily_long collection ledger deck bench first_shop crate crate_long trophy furnace tailor ' +
  'library collector salt alchemist dice duelist end end_many end_mixed').split(' '));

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
const seconds = {
  collection: 11, fight: 6, title: 4.5, 'mire-toad': 3.5, shop: 2.7, first: 2.7, lost_many: 2.5, setup: 2.5, lost_bare: 2.2, lost: 2.1,
  'molten-crawler': 2.1, 'iron-spider': 1.9, 'frost-jelly': 1.8, dealt: 1.8, 'stone-angel': 1.8, 'ghost-bride': 1.8,
  ...Object.fromEntries('trophy boss first_boss end end_many end_mixed daily daily_long furnace tailor library collector salt alchemist dice duelist first_ability first_ability_long'
    .split(' ').map((scene) => [scene, 0.8])),
};

/** The widest screens take about twice as long to draw without a graphics card. */
const cost = ({ size, scene }) => {
  const [width, height] = size.split('x').map(Number);
  return (seconds[scene] ?? 1.5) * (width * height > 4e6 ? 2 : 1);
};

/** Every scene at every size, dealt into even parts. */
const share = (sizes, scenes, part, parts) =>
  deal(scenes.flatMap(scene => sizes.map(size => ({ size, scene }))), cost, part, parts);

/** The sizes CI plays again with Larger Text and High Contrast on. */
const enlarged = ['320x540', '360x780', '768x1024', '1280x600'];

/**
 * Everything CI plays, dealt into even parts: every scene at every size, again with larger text, and again as an app on
 * Apple's screens. One pile, because a machine for each kind left the others waiting on whichever had most to do.
 */
export function everyPlay(sizes, apple, scenes, piece = '1/1') {
  const [part, parts] = piece.split('/').map(Number);
  const plays = [['', sizes], ['large', enlarged], ['cutout', apple]]
    .flatMap(([as, sizes]) => scenes.flatMap(scene => sizes.map(size => ({ size, scene, as }))));
  if (!/^\d+\/\d+$/.test(piece) || part < 1 || part > parts || parts > plays.length) throw new Error('Invalid --part');
  return deal(plays, cost, part, parts);
}

/** Why a pass is refused here, before it waits for a place. CI plays everything, so doing it here too only loads the Mac. */
export const leftToCI = (args) => ('check' in args || 'full' in args || ('every' in args && !args.part)) && 'CI plays every scene at every size on each push. Here, run the affected scenes, or name some with --only and --size.';

export function plan(args, sizes, all, ci = Boolean(process.env.CI), changes = changedFiles) {
  const modes = ['quick', 'full', 'size', 'part', 'table'].filter(key => key in args);
  const refused = !ci && leftToCI(args);
  if (refused) throw new Error(refused);
  if (modes.length > 1) throw new Error('Choose one layout mode.');
  const mode = modes[0] ?? (ci ? 'full' : 'quick');
  if (ci && (mode === 'quick' || mode === 'table' || 'only' in args)) throw new Error('CI must cover every scene in its shard.');
  const [part, parts] = (args.part ?? '1/1').split('/').map(Number);
  if (mode === 'part' && (!/^\d+\/\d+$/.test(args.part) || part < 1 || part > parts || parts > sizes.length * all.length)) throw new Error('Invalid --part');
  const selected = mode === 'size' ? args.size?.split(',') :
    mode !== 'quick' ? sizes : 'cutout' in args ? cutouts : quick;
  const scenes = 'only' in args ? args.only?.split(',') :
    mode === 'table' ? all.filter(scene => !elsewhere.has(scene)) :
    mode === 'quick' && !ci ? affected(changes(), all) : all;
  if (!selected?.length || selected.some(size => !/^[1-9]\d*x[1-9]\d*$/.test(size)) ||
      !scenes?.length || scenes.some(scene => !all.includes(scene))) throw new Error('Invalid or empty layout selection.');
  return { mode, sizes: selected, scenes, work: share(selected, scenes, part, parts) };
}
