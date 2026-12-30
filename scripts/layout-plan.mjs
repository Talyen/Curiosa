import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const quick = ['320x540', '360x780', '1280x600'];
const check = [...quick, '390x844', '768x1024', '844x390'];

// Only narrow iteration for components with known consumers. Shared styles,
// game rules, new files and incomplete Git history all get every scene.
const routes = [
  ['ShopPanel.tsx ShopBoss.tsx shop.css', 'shop first_shop crate'],
  ['ShopArt.tsx', 'shop first_shop crate fight'],
  ['EventPanel.tsx EventArt.tsx event.css', 'furnace tailor library collector trophy'],
  ['TrophyPanel.tsx trophy.css', 'trophy'],
  ['CollectionDialog.tsx CollectionShelves.tsx CollectionHeld.tsx CollectionLedger.tsx collection.css', 'collection dealt first'],
  ['CabinetPiece.tsx cabinetPieces.tsx CabinetCloseup.tsx cabinet-closeup.css CurioRooms.tsx cabinet-room.css', 'collection end end_many lost'],
  ['dealt.css', 'title fight setup setup_first'],
  ['DealtMenu.tsx DealtMoments.tsx HowToPlay.tsx how-to-play.css Options.tsx RunScreen.tsx run-screen.css', 'title fight'],
  ['RunSetup.tsx run-setup.css', 'setup setup_first'],
  ['DailySetup.tsx', 'daily daily_long'],
  ['SetupParts.tsx', 'daily daily_long'],
  ['DeckDialog.tsx EnemyInspectDialog.tsx', 'fight'],
  ['EndScreen.tsx', 'end end_many lost'],
];
const consumers = new Map(routes.flatMap(([files, scenes]) =>
  files.split(' ').map(file => ['src/components/' + file, scenes.split(' ')])));
consumers.set('src/styles/end-screen.css', ['end', 'end_many', 'lost']);
consumers.set('src/findPieces.ts', ['collection', 'dealt', 'first']);
consumers.set('src/collectionSets.ts', ['collection', 'dealt', 'first']);
consumers.set('src/useShopDrag.ts', ['shop', 'first_shop', 'crate']);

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

// Roughly how many seconds each long scene takes. Anything else counts as one. Only the sharing out depends on
// these, so a stale figure makes a run a little longer and never skips anything.
const seconds = { collection: 10, fight: 8, title: 4, first: 3, setup: 3, shop: 2.5, dealt: 2.5, lost: 2 };

/** The widest screens take about three times as long to draw without a graphics card. */
const cost = ({ size, scene }) => {
  const [width, height] = size.split('x').map(Number);
  return (seconds[scene] ?? 1) * (width * height > 4e6 ? 3 : 1);
};

/** Every scene at every size, dealt into even parts. Longest first, so no part ends waiting on one long scene. */
export function share(sizes, scenes, part = 1, parts = 1) {
  const piles = Array.from({ length: parts }, () => ({ total: 0, work: /** @type {{ size: string, scene: string }[]} */ ([]) }));
  const plays = scenes.flatMap(scene => sizes.map(size => ({ size, scene })));
  for (const play of plays.sort((a, b) => cost(b) - cost(a))) {
    const pile = piles.reduce((least, each) => (each.total < least.total ? each : least));
    pile.total += cost(play);
    pile.work.push(play);
  }
  return piles[part - 1].work;
}

export function plan(args, sizes, all, ci = Boolean(process.env.CI), changes = changedFiles) {
  const modes = ['quick', 'check', 'full', 'size', 'part'].filter(key => key in args);
  if (modes.length > 1 || ('check' in args && 'only' in args)) throw new Error('Choose one layout mode. --check must cover all scenes.');
  const mode = modes[0] ?? (ci ? 'full' : 'quick');
  if (ci && (mode === 'quick' || mode === 'check' || 'only' in args)) throw new Error('CI must cover every scene in its shard.');
  const [part, parts] = (args.part ?? '1/1').split('/').map(Number);
  if (mode === 'part' && (!/^\d+\/\d+$/.test(args.part) || part < 1 || part > parts || parts > sizes.length * all.length)) throw new Error('Invalid --part');
  const selected = mode === 'size' ? args.size?.split(',') :
    mode === 'quick' ? quick : mode === 'check' ? check : sizes;
  const scenes = 'only' in args ? args.only?.split(',') :
    mode === 'quick' && !ci ? affected(changes(), all) : all;
  if (!selected?.length || selected.some(size => !/^[1-9]\d*x[1-9]\d*$/.test(size)) ||
      !scenes?.length || scenes.some(scene => !all.includes(scene))) throw new Error('Invalid or empty layout selection.');
  return { mode, sizes: selected, scenes, work: share(selected, scenes, part, parts) };
}
