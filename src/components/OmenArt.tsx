import type { OmenDef } from '../game/rules';

const portraits = import.meta.glob<string>('../assets/omens/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export function OmenArt({ omen }: { omen: OmenDef }) {
  const slug = omen.name.toLowerCase().replaceAll(' ', '-');
  const portrait = portraits[`../assets/omens/${slug}.webp`];
  return portrait ? <img className="omen-art" src={portrait} alt="" decoding="sync" draggable={false} /> : null;
}
