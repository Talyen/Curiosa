import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { loadGameAssets } from '../preload';
import { markRehearsed, rehearsedBefore } from '../rehearsal';
import { Rehearsal } from './Rehearsal';

/** The longest a slow connection holds up the title. Whatever is still missing then arrives as it can. */
const ART_WAIT_MS = 12000;
const LEAVE_MS = 170;

/**
 * Opens the game. The first launch of each build waits behind a loading screen until every effect has been drawn
 * once and the artwork is in, so nothing has to be built in the middle of a hand. Later launches go straight in.
 */
export function Launch({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<'checking' | 'fetching' | 'rehearsing' | 'over' | 'ready'>('checking');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let left = false;
    void rehearsedBefore().then((yes) => { if (!left) setStage(yes ? 'ready' : 'fetching'); });
    return () => { left = true; };
  }, []);

  useEffect(() => {
    if (stage === 'fetching') {
      let left = false;
      void loadGameAssets(ART_WAIT_MS).then(() => { if (!left) setStage('rehearsing'); });
      return () => { left = true; };
    }
    if (stage === 'over') {
      const t = window.setTimeout(() => setStage('ready'), LEAVE_MS);
      return () => window.clearTimeout(t);
    }
  }, [stage]);

  const finish = useCallback(async () => {
    await markRehearsed();
    setProgress(1);
    setStage('over');
  }, []);

  if (stage === 'ready') return children;
  return (
    <>
      <div className="game-viewport">
        <main className="felt-table is-proportional">
          <div className="felt-cloth"><div className="felt-layer" /></div>
          {stage !== 'checking' && (
            <div className={`launch-screen ${stage === 'over' ? 'is-over' : ''}`}>
              <h1 className="title-wordmark">Curiosa</h1>
              <div className="launch-line" role="progressbar" aria-label="Loading" aria-valuenow={Math.round(progress * 100)}>
                <span style={{ transform: `scaleX(${progress})` }} />
              </div>
              <p className="launch-note">Setting the table</p>
            </div>
          )}
        </main>
      </div>
      {stage === 'rehearsing' && <Rehearsal onProgress={setProgress} onDone={finish} />}
    </>
  );
}
