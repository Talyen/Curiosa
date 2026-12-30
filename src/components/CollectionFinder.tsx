import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { sfx } from '../audio';
import type { Relic } from '../game/types';
import type { Piece } from './CabinetPiece';
import { GlideRow } from './DialogParts';
import { stripEffectMarkup } from './RichEffectText';

type Show = 'all' | 'found' | 'missing' | 'unwon';
type Order = 'set' | 'newest' | 'rarity' | 'name' | 'omen';
export interface Finding { words: string; show: Show; rarity: Relic['rarity'] | 'any'; order: Order }
export const FIND_ALL: Finding = { words: '', show: 'all', rarity: 'any', order: 'set' };
export const isFinding = (f: Finding) => Boolean(f.words.trim()) || f.show !== 'all' || f.rarity !== 'any' || f.order !== 'set';

const RARITIES = ['common', 'uncommon', 'rare'] as const;
const rank = (p: Piece) => RARITIES.indexOf(p.rarity as (typeof RARITIES)[number]);

/** The Curios asked for, in the order asked for. `newest` lists found ones as they were found. */
export function findPieces(pieces: Piece[], { words, show, rarity, order }: Finding, foundInOrder: readonly string[]): Piece[] {
  const asked = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const kept = pieces.filter((p) => {
    // What it does stays unsaid until it is found, so only its name and what earns it can be looked for.
    const says = `${p.name} ${stripEffectMarkup(p.found ? p.rule : p.condition ?? '')}`.toLowerCase();
    return asked.every((word) => says.includes(word)) && (rarity === 'any' || p.rarity === rarity)
      && (show === 'all' || (show === 'found' ? p.found : show === 'missing' ? !p.found : p.found && p.won === undefined));
  });
  const when = new Map(foundInOrder.map((id, i) => [id, i]));
  const by: Record<Order, (a: Piece, b: Piece) => number> = {
    set: () => 0,
    newest: (a, b) => (when.get(b.id) ?? -1) - (when.get(a.id) ?? -1),
    rarity: (a, b) => rank(b) - rank(a),
    name: (a, b) => a.name.localeCompare(b.name),
    omen: (a, b) => (b.won ?? -1) - (a.won ?? -1),
  };
  return kept.sort(by[order]);
}

interface RowProps<T extends string> { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (value: T) => void }

function Row<T extends string>({ label, value, options, onPick }: RowProps<T>) {
  return (
    <div className="finder-row">
      <span className="finder-label">{label}</span>
      <GlideRow className="finder-seg" label={label} chosen={value}>
        {options.map(([id, name]) => (
          <button key={id} type="button" className={`opt-seg-btn ${value === id ? 'is-active' : ''}`} aria-pressed={value === id} onClick={() => { sfx.uiClick(); onPick(id); }}>{name}</button>
        ))}
      </GlideRow>
    </div>
  );
}

interface FinderProps { finding: Finding; onFind: (next: Finding) => void }

/** A slip of paper for looking through the Curios. It hangs from the top of the book. */
export function CollectionFinder({ finding, onFind }: FinderProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    // A finger opens it to choose from as often as to type, and a keyboard would cover half the book.
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const set = (part: Partial<Finding>) => onFind({ ...finding, ...part });
  const active = isFinding(finding);
  return (
    <div ref={box} className="album-finder">
      <button type="button" className={`icon-close-btn album-find ${active ? 'is-on' : ''}`} aria-label="Find and sort Curios" aria-expanded={open} onClick={() => { sfx.goods(!open); setOpen(!open); }}>
        <Search size={20} />
      </button>
      {open && (
        <div className="finder-slip" role="group" aria-label="Find and sort Curios">
          <div className="finder-words">
            <Search size={17} aria-hidden="true" />
            <input ref={input} type="text" className="finder-input" aria-label="Name or effect" placeholder="Name or effect" autoComplete="off" spellCheck={false} maxLength={40} value={finding.words} onChange={(e) => set({ words: e.target.value })} />
            {active && <button type="button" className="icon-close-btn" aria-label="Clear" onClick={() => { sfx.uiClick(); onFind(FIND_ALL); }}><X size={17} /></button>}
          </div>
          <Row label="Show" value={finding.show} onPick={(show) => set({ show })} options={[['all', 'All'], ['found', 'Found'], ['missing', 'Missing'], ['unwon', 'Not won with']]} />
          <Row label="Rarity" value={finding.rarity} onPick={(rarity) => set({ rarity })} options={[['any', 'Any'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare']]} />
          <Row label="Order" value={finding.order} onPick={(order) => set({ order })} options={[['set', 'Sets'], ['newest', 'Newest'], ['rarity', 'Rarity'], ['name', 'Name'], ['omen', 'Omen']]} />
        </div>
      )}
    </div>
  );
}
