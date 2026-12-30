import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { sfx } from '../audio';
import { CURIO_SETS } from '../collectionSets';
import { FIND_ALL, type Finding, findPieces } from '../components/CollectionFinder';
import type { LabPiece } from './CollectionLab';

const SHOW = [['all', 'All'], ['found', 'Found'], ['missing', 'Missing']] as const;
const ORDER = [['set', 'Sets'], ['name', 'Name'], ['rarity', 'Rarity'], ['newest', 'Newest']] as const;

function Choice<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: string; onPick: (to: T) => void }) {
  return (
    <div className="lab-choice" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => { sfx.uiClick(); onPick(id); }}>{name}</button>)}
    </div>
  );
}

interface NameIndexProps { list: LabPiece[]; at: number; foundInOrder: readonly string[]; onAt: (at: number) => void; onDone: () => void }

/** Every Curio by name. Pointing at one brings it out, where there is room to show it alongside. */
export function NameIndex({ list, at, foundInOrder, onAt, onDone }: NameIndexProps) {
  const [finding, setFinding] = useState<Finding>(FIND_ALL);
  const input = useRef<HTMLInputElement>(null);
  const wait = useRef(0);
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
    return () => clearTimeout(wait.current);
  }, []);
  const kept = findPieces(list, finding, foundInOrder);
  const groups = finding.order === 'set'
    ? CURIO_SETS.map((s) => ({ id: s.id as string, name: s.name, pieces: kept.filter((p) => (p as LabPiece).set === s.id) })).filter((g) => g.pieces.length)
    : [{ id: 'all', name: '', pieces: kept }];
  const indexOf = (id: string) => list.findIndex((p) => p.id === id);
  return (
    <section className="lab-index" aria-label="Find a Curio">
      <label className="lab-words">
        <Search size={18} aria-hidden="true" />
        <input ref={input} type="text" value={finding.words} placeholder="Name or effect" aria-label="Name or effect" autoComplete="off" spellCheck={false} maxLength={40} onChange={(e) => setFinding({ ...finding, words: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && kept[0]) { onAt(indexOf(kept[0].id)); onDone(); } }} />
      </label>
      <div className="lab-choices">
        <Choice label="Show" options={SHOW} value={finding.show} onPick={(show) => setFinding({ ...finding, show })} />
        <Choice label="Order" options={ORDER} value={finding.order} onPick={(order) => setFinding({ ...finding, order })} />
      </div>
      <div className="lab-names"><div className="lab-list">
        {groups.map((g) => (
          <div key={g.id} className={g.name ? 'lab-group' : undefined}>
            {g.name && <h2>{g.name}</h2>}
            {g.pieces.map((p) => (
              <button
                key={p.id}
                type="button"
                className={p.found ? '' : 'is-missing'}
                aria-current={list[at]?.id === p.id || undefined}
                aria-label={p.found ? undefined : `${p.name}, not yet found`}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  clearTimeout(wait.current);
                  wait.current = window.setTimeout(() => onAt(indexOf(p.id)), 90);
                }}
                onClick={() => { onAt(indexOf(p.id)); onDone(); }}
              >{p.name}</button>
            ))}
          </div>
        ))}
        {!kept.length && <p className="lab-none">Nothing here</p>}
      </div></div>
    </section>
  );
}
