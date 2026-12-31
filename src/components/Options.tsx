import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { version } from '../../package.json';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { inApp, shareFile, synced } from '../device';
import { exportProfileCode, hasFinishedRun, importProfileCode, type Profile } from '../game/progress';
import { dateKeyOf } from '../game/rng';
import { canVibrate, haptic, setVibration } from '../haptics';
import { hasConnectedController } from '../input';
import { hasMusic } from '../music';
import type { AnimSpeed, Preferences } from '../preferences';
import { playLogText } from '../storage';
import { Strings } from './DealtMoments';
import { DialogTabs, GlideRow } from './DialogParts';

/** On the website, so the app, the desktop window and the App Store all lead to the same words. */
const SITE = 'https://talyen.github.io/Curiosa/';

type Page = 'gameplay' | 'display' | 'sound' | 'controls' | 'data';
const PAGES: readonly { id: Page; label: string }[] = [
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'display', label: 'Display' },
  { id: 'sound', label: 'Sound' },
  { id: 'controls', label: 'Controls' },
  { id: 'data', label: 'Data' },
];

/** On or off, as one thing to press. The whole row answers. */
function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="option-row option-switch"
      onClick={() => {
        sfx.uiClick();
        onChange(!on);
      }}
    >
      <span className="option-label">{label}</span>
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
    </button>
  );
}

/** One of a few, side by side. */
function Choice<T extends string>({ label, value, choices, onChange }: { label: string; value: T; choices: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <div className="option-row">
      <span className="option-label">{label}</span>
      <GlideRow className="option-segmented" label={label} chosen={value}>
        {choices.map(([id, name]) => (
          <button key={id} type="button" className={`opt-seg-btn ${id === value ? 'is-active' : ''}`} aria-pressed={id === value}
            onClick={() => { sfx.uiClick(); onChange(id); }}>{name}</button>
        ))}
      </GlideRow>
    </div>
  );
}

export interface OptionsProps {
  /** Between runs, when Sandbox can be turned on or off. */
  atTitle: boolean;
  preferences: Preferences;
  onPreferencesChange: (patch: Partial<Preferences>) => void;
  onRestoreDefaults: () => void;
  profile: Profile;
  onImportProfile: (profile: Profile) => void;
  onResetProfile: () => void;
}

const CONTROLLER: { keys: string; label: string }[] = [
  { keys: 'A', label: 'Select' },
  { keys: 'B', label: 'Back, or clear the selection' },
  { keys: 'X', label: 'Play the hand, or speed up scoring' },
  { keys: 'Y', label: 'Discard selected cards' },
  { keys: 'LB / RB', label: 'Sort by rank or element' },
  { keys: 'View', label: 'Open the deck' },
  { keys: 'Menu', label: 'Pause' },
];

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Arrows', label: 'Move around the table' },
  { keys: '1-9', label: 'Select or deselect cards in hand' },
  { keys: 'Shift + Arrows', label: 'Reorder a card or Curio' },
  { keys: 'Enter', label: 'Play the hand, or speed up scoring' },
  { keys: 'D', label: 'Discard selected cards' },
  { keys: 'S', label: 'Sort by rank or element' },
  { keys: 'Z', label: 'Undo a deal in the shop' },
  { keys: 'V', label: 'Look through the deck' },
  { keys: 'H', label: 'How to play' },
  { keys: 'M', label: 'Mute or unmute' },
  { keys: 'Hold R', label: 'Restart the current run' },
  { keys: 'Esc', label: 'Clear the selection, go back or pause' },
  { keys: 'Right click', label: 'Clear the selection' },
];

/** The mantis's strings run out under the settings, a few to a page. */
export function Options({
  pace, atTitle, preferences, onPreferencesChange, onRestoreDefaults, profile, onImportProfile, onResetProfile,
}: OptionsProps & { pace: number }) {
  const { audio, unlockAll } = preferences;
  const previewTimerRef = useRef<number>(0);
  const noticeTimersRef = useRef<{ copy?: number; log?: number; backup?: number; defaults?: number }>({});
  const [page, setPage] = useState<Page>('gameplay');
  /** The strings run out slowly the first time, and turning a page only plucks new ones. */
  const [turned, setTurned] = useState(false);
  const hasController = hasConnectedController();
  // Shortcuts are only worth listing to someone with keys or a controller to press.
  const hasKeys = hasController || window.matchMedia('(any-hover: hover)').matches;
  /** What takes the list's place while it is answered. */
  const [panel, setPanel] = useState<'restore' | 'reset' | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);
  const [backupInput, setBackupInput] = useState('');
  const [backupStatus, setBackupStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [defaultsNotice, setDefaultsNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    const timers = noticeTimersRef.current;
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.clearTimeout(previewTimerRef.current);
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleCopyBackup = async () => {
    sfx.uiClick();
    if (!await copyText(exportProfileCode(profile))) return;
    setCopiedBackup(true);
    window.clearTimeout(noticeTimersRef.current.copy);
    noticeTimersRef.current.copy = window.setTimeout(() => setCopiedBackup(false), 1800);
  };

  const handleCopyLog = async () => {
    sfx.uiClick();
    if (!await copyText(playLogText())) return;
    setCopiedLog(true);
    window.clearTimeout(noticeTimersRef.current.log);
    noticeTimersRef.current.log = window.setTimeout(() => setCopiedLog(false), 1800);
  };

  const handleDownloadBackup = () => {
    sfx.uiClick();
    const code = exportProfileCode(profile);
    const name = `curiosa-save-${dateKeyOf()}.txt`;
    if (inApp) return void shareFile(name, code);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleApplyBackup = () => {
    const parsed = importProfileCode(backupInput);
    if (!parsed) {
      sfx.refuse();
      setBackupStatus('err');
      return;
    }
    sfx.uiClick();
    onImportProfile(parsed);
    setBackupInput('');
    setPanel(null);
    setBackupStatus('ok');
    window.clearTimeout(noticeTimersRef.current.backup);
    noticeTimersRef.current.backup = window.setTimeout(() => setBackupStatus('idle'), 2400);
  };

  const handleRestoreDefaults = () => {
    sfx.uiClick();
    onRestoreDefaults();
    setDefaultsNotice(true);
    window.clearTimeout(noticeTimersRef.current.defaults);
    noticeTimersRef.current.defaults = window.setTimeout(() => setDefaultsNotice(false), 1800);
  };

  const handleSliderChange = (key: 'master' | 'sfx' | 'ambience' | 'music', value: number) => {
    onPreferencesChange({ audio: { ...audio, [key]: value } });
    if (key !== 'ambience' && key !== 'music') {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = window.setTimeout(() => sfx.sfxPreview(), 90);
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const ask = (next: typeof panel) => {
    sfx.uiClick();
    setBackupInput('');
    setBackupStatus('idle');
    setTurned(true);
    setPanel(next);
  };
  /** Backing out of a question goes back to the list, not to the menu. */
  const dismiss = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    ask(null);
  };
  const log = page === 'data' ? playLogText() : '';

  return (
    <div className="dealt-settings" data-page={page} data-turned={turned || undefined}>
      <h1>Options</h1>
      <DialogTabs className="dealt-tabs" prefix="opt" label="Options" tabs={PAGES.filter(({ id }) => id !== 'controls' || hasKeys)} active={page}
        onSelect={(next) => { setTurned(true); setPanel(null); setBackupStatus('idle'); setPage(next); }} />
      <div key={`${page}-${panel}`} role="tabpanel" aria-labelledby={`opt-tab-${page}`}>
        {page === 'gameplay' && (
          <>
          <Strings pace={pace} quick={turned}>
            <Choice label="Game Speed" value={preferences.speed} choices={[['normal', '1×'], ['fast', '2×'], ['fastest', '3×'], ['turbo', '4×']] as const}
              onChange={(speed: AnimSpeed) => onPreferencesChange({ speed })} />
            <Switch label="Keyword Reminders" on={preferences.keywordReminders} onChange={(keywordReminders) => onPreferencesChange({ keywordReminders })} />
            <Switch label="Hit Shake" on={preferences.shake} onChange={(shake) => onPreferencesChange({ shake })} />
            {canVibrate() && (
              <Switch label="Vibration" on={preferences.vibration} onChange={(vibration) => { setVibration(vibration); onPreferencesChange({ vibration }); haptic.press(); }} />
            )}
            {/* It would spoil everything there is to find, so it waits for a finished run. */}
            {atTitle && (unlockAll || hasFinishedRun(profile)) && (
              <Switch label="Unlock All (Sandbox)" on={unlockAll} onChange={(on) => onPreferencesChange({ unlockAll: on })} />
            )}
          </Strings>
            {unlockAll && <p className="option-about-copy">Sandbox keeps its own run. Turn it off from the main menu to return to your collection and regular run.</p>}
          </>
        )}
        {page === 'display' && (
          <Strings pace={pace} quick={turned}>
            <Switch label="Larger Text" on={preferences.largeText} onChange={(largeText) => onPreferencesChange({ largeText })} />
            <Switch label="High Contrast" on={preferences.highContrast} onChange={(highContrast) => onPreferencesChange({ highContrast })} />
            <Choice label="Reduced Motion" value={preferences.reducedMotion ? 'on' : 'system'} choices={[['system', 'System'], ['on', 'On']] as const}
              onChange={(v) => onPreferencesChange({ reducedMotion: v === 'on' })} />
            {document.fullscreenEnabled && <Switch label="Fullscreen" on={isFullscreen} onChange={toggleFullscreen} />}
          </Strings>
        )}
        {page === 'sound' && (
          <Strings pace={pace} quick={turned}>
            <Switch label="Sound" on={!audio.muted} onChange={(on) => {
              onPreferencesChange({ audio: { ...audio, muted: !on } });
              if (on) window.setTimeout(() => sfx.uiClick(), 20);
            }} />
            {([['master', 'Master Volume'], ['sfx', 'Sound Effects'], ['ambience', 'Table Ambience'], ...(hasMusic ? [['music', 'Music'] as const] : [])] as const).map(([key, label]) => (
              <label key={key} className={`option-row option-volume ${audio.muted ? 'is-muted' : ''}`}>
                <span className="option-label">{label}</span>
                <input type="range" className="option-range" min={0} max={100} step={5} value={audio[key]} disabled={audio.muted}
                  aria-valuetext={`${audio[key]}%`} style={{ '--control-value': audio[key] } as React.CSSProperties}
                  onChange={(e) => handleSliderChange(key, Number(e.target.value))} />
                <span className="option-slider-val">{audio[key]}%</span>
              </label>
            ))}
            <Switch label="Boss Lyrics" on={preferences.bossLyrics} onChange={(bossLyrics) => onPreferencesChange({ bossLyrics })} />
          </Strings>
        )}
        {page === 'controls' && (
          <dl className="shortcuts-list">
            {(hasController ? CONTROLLER : SHORTCUTS).map((s) => (
              <div key={s.keys} className="shortcut-row"><dt><kbd className="shortcut-kbd">{s.keys}</kbd></dt><dd>{s.label}</dd></div>
            ))}
          </dl>
        )}
        {page === 'data' && !panel && (
          <>
            <Strings pace={pace} quick={turned}>
              {!unlockAll && (
                <div className="option-row">
                  <span className="option-label">Backup</span>
                  <span className="option-actions">
                    <button type="button" className="option-action" onClick={handleCopyBackup}>{copiedBackup ? 'Copied' : 'Copy Code'}</button>
                    <button type="button" className="option-action" onClick={handleDownloadBackup}>{inApp ? 'Share' : 'Download'}</button>
                  </span>
                </div>
              )}
              {!unlockAll && (
                <div className="option-row">
                  <span className="option-label">Restore</span>
                  <button type="button" className="option-action" onClick={() => ask('restore')}>Enter Code</button>
                </div>
              )}
              {log && (
                <div className="option-row">
                  <span className="option-label">Recent Runs</span>
                  <button type="button" className="option-action" onClick={handleCopyLog}>{copiedLog ? 'Copied' : 'Copy Log'}</button>
                </div>
              )}
              <div className="option-row">
                <span className="option-label">Settings</span>
                <button type="button" className="option-action" onClick={handleRestoreDefaults}>{defaultsNotice ? 'Restored' : 'Restore Defaults'}</button>
              </div>
              {!unlockAll && (
                <div className="option-row">
                  <span className="option-label">All Progress</span>
                  <button type="button" className="option-action is-danger" onClick={() => ask('reset')}>Reset</button>
                </div>
              )}
            </Strings>
            <p className="option-about-copy" role="status">
              {backupStatus === 'ok' ? 'Collection restored.' : unlockAll ? 'Sandbox has no progress to back up.'
                : `A backup moves your collection and records to another ${inApp ? 'device' : 'browser'}. Your current run stays here.`} <span>Version {version}</span>
            </p>
            <p className="option-links">
              <a href={`${SITE}support.html`} target="_blank" rel="noreferrer">Support</a>
              <a href={`${SITE}privacy.html`} target="_blank" rel="noreferrer">Privacy</a>
            </p>
          </>
        )}
        {panel === 'restore' && (
          <div className="option-panel" onKeyDown={dismiss}>
            <h2>Restore a collection{synced && ' on every device you sync'}</h2>
            <input type="text" className="option-backup-input" value={backupInput} placeholder="Paste CURIOSA1:... code" aria-label="Collection backup code"
              spellCheck={false} autoComplete="off" autoFocus
              onChange={(e) => { setBackupInput(e.target.value); if (backupStatus === 'err') setBackupStatus('idle'); }} />
            <p role="alert">{backupStatus === 'err' ? 'That backup code isn’t valid.' : ''}</p>
            <div className="option-actions">
              <button type="button" className="option-action" disabled={!backupInput.trim()} onClick={handleApplyBackup}>Replace Collection</button>
              <button type="button" className="option-action" onClick={() => ask(null)}>Cancel</button>
            </div>
          </div>
        )}
        {panel === 'reset' && (
          <div className="option-panel" onKeyDown={dismiss}>
            <h2>Erase your collection, records, regular run and Sandbox run{synced && ' on every device you sync'}?</h2>
            <div className="option-actions">
              <button type="button" className="option-action is-danger" onClick={onResetProfile}>Erase All</button>
              <button type="button" className="option-action" autoFocus onClick={() => ask(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
