import { type CSSProperties, useState } from 'react';
import type { Relic } from '../game/types';
import { RelicIcon } from './RelicIcon';

// Stable game IDs predate several of the Curios' current names.
const portraits: Partial<Record<string, string>> = {
  'ember-signet': new URL('../assets/curios/pyre-heart.webp', import.meta.url).href,
  'glacial-prism': new URL('../assets/curios/frostbite-prism.webp', import.meta.url).href,
  'thornwood-idol': new URL('../assets/curios/overgrowth-idol.webp', import.meta.url).href,
  'astral-astrolabe': new URL('../assets/curios/astral-astrolabe.webp', import.meta.url).href,
  'dragonscale-brooch': new URL('../assets/curios/archmages-signet.webp', import.meta.url).href,
  'sovereign-crown': new URL('../assets/curios/royal-decree.webp', import.meta.url).href,
  'twin-fang-dagger': new URL('../assets/curios/twin-fang.webp', import.meta.url).href,
  'runic-compass': new URL('../assets/curios/wayfarer-compass.webp', import.meta.url).href,
  'elemental-chalice': new URL('../assets/curios/elemental-chalice.webp', import.meta.url).href,
  'prismatic-lens': new URL('../assets/curios/prismatic-lens.webp', import.meta.url).href,
  'alchemist-flask': new URL('../assets/curios/hoarders-satchel.webp', import.meta.url).href,
  'empty-quiver': new URL('../assets/curios/lightened-pack.webp', import.meta.url).href,
  'obsidian-hourglass': new URL('../assets/curios/hourglass.webp', import.meta.url).href,
  'gilded-coinpurse': new URL('../assets/curios/gilded-purse.webp', import.meta.url).href,
  'bloodstone-ring': new URL('../assets/curios/bane-signet.webp', import.meta.url).href,
  'lone-wolf': new URL('../assets/curios/lone-wolf.webp', import.meta.url).href,
  'ward-breaker': new URL('../assets/curios/ward-breaker.webp', import.meta.url).href,
  'hunters-ledger': new URL('../assets/curios/hunters-ledger.webp', import.meta.url).href,
  'winnowing-fan': new URL('../assets/curios/winnowing-fan.webp', import.meta.url).href,
  'sundial': new URL('../assets/curios/sundial.webp', import.meta.url).href,
  'mimics-tooth': new URL('../assets/curios/mimics-tooth.webp', import.meta.url).href,
  'collectors-loupe': new URL('../assets/curios/collectors-loupe.webp', import.meta.url).href,
  'curators-seal': new URL('../assets/curios/curators-seal.webp', import.meta.url).href,
  'pincushion': new URL('../assets/curios/pincushion.webp', import.meta.url).href,
  'assayers-scale': new URL('../assets/curios/assayers-scale.webp', import.meta.url).href,
  'glaziers-kiln': new URL('../assets/curios/glaziers-kiln.webp', import.meta.url).href,
  'amber-matrix': new URL('../assets/curios/amber-matrix.webp', import.meta.url).href,
  'chimera-crest': new URL('../assets/curios/chimera-crest.webp', import.meta.url).href,
  'velvet-cord': new URL('../assets/curios/velvet-cord.webp', import.meta.url).href,
  'harlequin-mask': new URL('../assets/curios/harlequin-mask.webp', import.meta.url).href,
  'gamblers-sleeve': new URL('../assets/curios/gamblers-sleeve.webp', import.meta.url).href,
  'lingering-censer': new URL('../assets/curios/lingering-censer.webp', import.meta.url).href,
  'scholars-quill': new URL('../assets/curios/scholars-quill.webp', import.meta.url).href,
  'cinder-urn': new URL('../assets/curios/cinder-urn.webp', import.meta.url).href,
  'unbroken-seal': new URL('../assets/curios/unbroken-seal.webp', import.meta.url).href,
  'mirror-frame': new URL('../assets/curios/mirror-frame.webp', import.meta.url).href,
  'four-pointed-star': new URL('../assets/curios/four-pointed-star.webp', import.meta.url).href,
  'gilded-tray': new URL('../assets/curios/gilded-tray.webp', import.meta.url).href,
  'twin-prism': new URL('../assets/curios/twin-prism.webp', import.meta.url).href,
  'minting-die': new URL('../assets/curios/minting-die.webp', import.meta.url).href,
  'gilded-egg': new URL('../assets/curios/gilded-egg.webp', import.meta.url).href,
  'metronome': new URL('../assets/curios/brass-metronome.webp', import.meta.url).href,
  'court-mirror': new URL('../assets/curios/courtly-bell.webp', import.meta.url).href,
  'silver-thimble': new URL('../assets/curios/silver-thimble.webp', import.meta.url).href,
  'prism-shard': new URL('../assets/curios/prism-shard.webp', import.meta.url).href,
  'alchemists-mortar': new URL('../assets/curios/alchemists-mortar.webp', import.meta.url).href,
  'wager-coin': new URL('../assets/curios/gamblers-mark.webp', import.meta.url).href,
  'resonant-tuning-fork': new URL('../assets/curios/resonant-fork.webp', import.meta.url).href,
  'null-prism': new URL('../assets/curios/null-prism.webp', import.meta.url).href,
  'weathervane': new URL('../assets/curios/brass-vane.webp', import.meta.url).href,
  'carving-knife': new URL('../assets/curios/carving-knife.webp', import.meta.url).href,
  'wax-seal': new URL('../assets/curios/wax-seal.webp', import.meta.url).href,
  'herbarium': new URL('../assets/curios/field-press.webp', import.meta.url).href,
  'siphon-vial': new URL('../assets/curios/siphon-vial.webp', import.meta.url).href,
  'clockwork-key': new URL('../assets/curios/clockwork-key.webp', import.meta.url).href,
  'lead-plummet': new URL('../assets/curios/lead-plummet.webp', import.meta.url).href,
  'tally-stick': new URL('../assets/curios/tally-stick.webp', import.meta.url).href,
  'beggars-bowl': new URL('../assets/curios/beggars-bowl.webp', import.meta.url).href,
  'usurper': new URL('../assets/curios/usurper.webp', import.meta.url).href,
  'good-neighbors': new URL('../assets/curios/good-neighbors.webp', import.meta.url).href,
  'humble-pie': new URL('../assets/curios/humble-pie.webp', import.meta.url).href,
  'bone-garden': new URL('../assets/curios/bone-garden.webp', import.meta.url).href,
  'mourning-locket': new URL('../assets/curios/mourning-locket.webp', import.meta.url).href,
};

export function curioArtOf(id: string): string | undefined {
  return portraits[id];
}

export function CurioArt({ relic }: { relic: Relic }) {
  // A finish keeps the time of the page, so a Curio that is drawn anew as it acts or moves doesn't skip.
  const [at] = useState(() => ({ '--finish-at': `${-performance.now()}ms` }) as CSSProperties);
  const art = portraits[relic.id];
  const finish = relic.finish && (
    <span className={`curio-finish is-${relic.finish}`} style={at}>
      {relic.finish === 'weightless' && art && (
        <>
          <img src={art} alt="" decoding="sync" draggable={false} />
          <img className="is-rising" src={art} alt="" decoding="sync" draggable={false} />
        </>
      )}
    </span>
  );
  if (art) return <><img className="card-illustration" src={art} alt="" decoding="sync" draggable={false} />{finish}</>;
  return (
    <>
      <div className="relic-art-frame">
        <RelicIcon name={relic.icon} size={44} />
      </div>
      {finish}
    </>
  );
}
