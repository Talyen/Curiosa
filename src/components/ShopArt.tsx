import curio from '../assets/shop/crate-curio.webp';
import apothecary from '../assets/shop/crate-apothecary.webp';
import tome from '../assets/shop/crate-tome.webp';

const CRATES = { curio, apothecary, tome };

/** A roped box with something looking out of it. The color of its wax names what kind of goods lie inside. */
export function CrateArt({ kind = 'curio' }: { kind?: keyof typeof CRATES }) {
  return <img className="crate-art" src={CRATES[kind]} alt="" decoding="sync" draggable={false} />;
}
