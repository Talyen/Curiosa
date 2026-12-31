import { type CSSProperties, type ReactNode } from 'react';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { CHARTERS } from '../game/charters';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID } from '../game/decks';
import { EVENTS } from '../game/events';
import { curioName, curioRule, curioTitle } from '../game/finishes';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { actBossOf, bitterAhead, type RunState } from '../game/run';
import { affinityRates, TRAITS } from '../game/traits';
import { CurioArt } from './CurioArt';
import { EventArt } from './EventArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { RichEffectText } from './RichEffectText';
import { CharterArt } from './ShopArt';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import './run-screen.css';

/** What the dragon sees: who has been beaten, who waits, and what is carried. The deck and the hand levels have screens of their own. */

/** A thing carried. Its rule is read on it. A Curio is known by its picture, and the terms of the run by name. */
function Kept({ art, name, title = name, rule, order, named }: { art: ReactNode; name: string; title?: string; rule: string; order: number; named?: boolean }) {
  return (
    <Tooltip triggerMode="inspect" preferred="top" content={<TooltipText title={title} rule={rule} />}>
      <button type="button" className={`run-kept ${named ? 'is-rule' : 'is-curio'}`} style={{ '--i': order } as CSSProperties} aria-label={name}>
        <span className="run-kept-art">{art}</span>
        {named && <span className="run-kept-name">{name}</span>}
      </button>
    </Tooltip>
  );
}

export function RunScreen({ run }: { run: RunState }) {
  const between = run.phase === 'shop';
  const boss = actBossOf(run);
  const rates = boss && affinityRates(boss, bitterAhead(run));
  /** The fight being fought, or the next one. */
  const at = run.encounterIndex + (between ? 1 : 0);
  const acts = [...new Set(run.encounters.map((e) => e.act))];
  // Endless runs on, so the road shows the acts around this one.
  const here = Math.max(0, acts.indexOf(run.encounters[at]?.act ?? acts.at(-1)!));
  const from = Math.max(0, Math.min(here - 1, acts.length - 3));

  const challenge = run.challenge && CHALLENGE_BY_ID[run.challenge];
  const deck = challenge || DECK_BY_ID[run.deck];
  const slots = run.extraCurioSlots ?? 0;
  const sewn = run.handSizeMod ?? 0;
  const tailored = [
    slots > 0 && `Carry ${slots} more Curio${slots === 1 ? '' : 's'}.`,
    sewn !== 0 && `Hand size ${sewn > 0 ? '+' : '−'}${Math.abs(sewn)}.`,
  ].filter(Boolean).join(' ');
  const penalty = run.discardPenalty ?? 0;
  const carried = [
    { id: 'deck', art: <span className={`deck-back is-${run.deck}`} />, name: deck.name, rule: deck.rule },
    ...OMENS.filter((o) => o.level === run.omen).map((o) => ({ id: 'omen', art: <OmenArt omen={o} />, name: `Omen ${ROMAN[o.level]}`, rule: OMENS.filter((x) => x.level <= run.omen).map((x) => x.rule).join('\n') })),
    ...(run.charters ?? []).map((id) => ({ id, art: <CharterArt id={id} />, name: CHARTERS[id].name, rule: CHARTERS[id].rule })),
    ...(tailored ? [{ id: 'pocket', art: <EventArt id="aether-vellum" />, name: EVENTS['aether-vellum'].name, rule: tailored }] : []),
    ...(penalty > 0 ? [{ id: 'salt', art: <EventArt id="philosophers-salt" />, name: EVENTS['philosophers-salt'].name, rule: `${penalty} fewer Discard${penalty === 1 ? '' : 's'} in every fight.` }] : []),
  ];

  return (
    <div className="run-screen">
      <h1>This Run</h1>

      <section className="run-ahead" aria-label="Boss of this act">
        {boss && rates && (
          <>
            <img className="run-ahead-art" src={boss.art} alt="" draggable={false} />
            <div className="run-ahead-words">
              <strong>{boss.name}</strong>
              <span style={{ color: ELEMENTS[boss.weakness].color }}><ElementSvg element={boss.weakness} size={16} /> Weak to {ELEMENTS[boss.weakness].name}, {rates.weak}</span>
              <span style={{ color: ELEMENTS[boss.resistance].color }}><ElementSvg element={boss.resistance} size={16} /> Resists {ELEMENTS[boss.resistance].name}, {rates.resist}</span>
              {boss.traits.map((t) => <p key={t}><b>{TRAITS[t].name}</b> <RichEffectText text={TRAITS[t].rule(boss)} /></p>)}
            </div>
          </>
        )}
      </section>

      <ol className="run-road" aria-label="Opponents">
        {acts.slice(from, from + 3).map((act, order) => (
          <li key={act} style={{ '--act': order } as CSSProperties}>
            <span className="run-road-act">
              {run.encounters.map((enemy, i) => {
                if (enemy.act !== act) return null;
                const beaten = i < at;
                const known = beaten || enemy === boss || (i === at && !between);
                const said = `${known ? enemy.name : TIER_NAMES[enemy.tier]}${beaten ? ', beaten' : i === at ? (between ? ', next' : ', now') : known ? ', ahead' : ', unknown'}`;
                return (
                  <span key={i} role="img" aria-label={said} className={`run-foe ${beaten ? 'is-beaten' : known ? '' : 'is-hidden'} ${i === at ? 'is-here' : ''}`} style={{ '--i': i - from * 3 } as CSSProperties}>
                    {known ? <img src={enemy.art} alt="" draggable={false} /> : <span className={`deck-back is-${run.deck}`} />}
                  </span>
                );
              })}
            </span>
            <span className="run-act">{actName(act)}</span>
          </li>
        ))}
      </ol>

      <section className="run-carried" aria-label="What you carry">
        {run.relics.length > 0 && (
          <div className="run-curios" style={{ '--n': Math.max(5, run.relics.length) } as CSSProperties}>
            {run.relics.map((relic, i) => <Kept key={relic.id} order={i} art={<CurioArt relic={relic} />} name={curioName(relic)} title={curioTitle(relic)} rule={curioRule(relic)} />)}
          </div>
        )}
        <div className="run-rules">
          {carried.map(({ id, ...kept }, i) => <Kept key={id} named order={run.relics.length + i} {...kept} />)}
        </div>
      </section>
    </div>
  );
}
