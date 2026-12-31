import { Component, type ReactNode, useState } from 'react';
import { version } from '../../package.json';
import { copyText } from '../clipboard';
import { loadPreferences } from '../preferences';
import { loadRun, playLogText } from '../storage';
import './crash.css';

const wordsOf = (error: unknown) => (error instanceof Error ? error.stack ?? error.message : String(error));

/** One card, dropped. It says only what is true: a run is there to go back to, or it isn't mentioned. */
function CrashScreen({ error }: { error: unknown }) {
  const [copied, setCopied] = useState(false);
  const [kept] = useState(() => loadRun(loadPreferences().unlockAll) !== null);
  const copy = async () => setCopied(await copyText(`Curiosa ${version}\n${wordsOf(error)}\n\n${playLogText()}`));
  return (
    <div className="game-viewport">
      <main className="felt-table is-proportional">
        <section className="crash" role="alert">
          <span className="crash-card deck-back is-vellum" aria-hidden="true" />
          <div className="crash-words">
            <h1>The game stopped</h1>
            {kept && <p>Your run will be where you left it.</p>}
            <nav className="crash-ways" aria-label="What to do">
              <button type="button" className="menu-item is-lead" onClick={() => window.location.reload()}>Reload</button>
              <button type="button" className="menu-item" onClick={() => { void copy(); }}>{copied ? 'Copied' : 'Copy Log'}</button>
            </nav>
          </div>
        </section>
      </main>
    </div>
  );
}

/** Without this, one fault while drawing leaves an empty window. */
export class Crash extends Component<{ children: ReactNode }, { fault: { error: unknown } | null }> {
  override state: { fault: { error: unknown } | null } = { fault: null };

  static getDerivedStateFromError(error: unknown) {
    return { fault: { error } };
  }

  override render() {
    return this.state.fault ? <CrashScreen error={this.state.fault.error} /> : this.props.children;
  }
}
