import { hasConnectedController } from '../input';
import { hasMusic } from '../music';
import { canVibrate, haptic, setVibration } from '../haptics';
import { version } from '../../package.json';
import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { playLogText } from '../storage';
import { exportProfileCode, hasFinishedRun, importProfileCode, type Profile } from '../game/progress';
import type { AnimSpeed, Preferences } from '../preferences';
import { DialogHeader, DialogTabs, GlideRow } from './DialogParts';
import { Settle } from './Settle';
import { useModalDialog } from './useModalDialog';

type OptionsTab = 'gameplay' | 'audio' | 'controls' | 'data';

const OPTIONS_TABS: readonly { id: OptionsTab; label: string }[] = [
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'audio', label: 'Audio' },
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

interface OptionsDialogProps {
  open: boolean;
  atTitle: boolean;
  onClose: () => void;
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

export function OptionsDialog({
  open,
  onClose,
  atTitle,
  preferences,
  onPreferencesChange,
  onRestoreDefaults,
  profile,
  onImportProfile,
  onResetProfile,
}: OptionsDialogProps) {
  const { speed: animSpeed, shake: screenShake, vibration, reducedMotion, largeText, highContrast, unlockAll, audio } = preferences;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewTimerRef = useRef<number>(0);
  const noticeTimersRef = useRef<{ copy?: number; log?: number; backup?: number; defaults?: number }>({});
  const [tab, setTab] = useState<OptionsTab>('gameplay');
  const hasController = open && hasConnectedController();
  // Shortcuts are only worth listing to someone with keys or a controller to press.
  const hasKeys = hasController || (typeof window !== 'undefined' && window.matchMedia('(any-hover: hover)').matches);
  const tabs = OPTIONS_TABS.filter(({ id }) => id !== 'controls' || hasKeys);
  const activeTab: OptionsTab = tabs.some((t) => t.id === tab) ? tab : 'gameplay';
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupInput, setBackupInput] = useState('');
  const [backupStatus, setBackupStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [confirmReset, setConfirmReset] = useState(false);
  const [defaultsNotice, setDefaultsNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  const clearNoticeTimers = () => {
    window.clearTimeout(noticeTimersRef.current.copy);
    window.clearTimeout(noticeTimersRef.current.log);
    window.clearTimeout(noticeTimersRef.current.backup);
    window.clearTimeout(noticeTimersRef.current.defaults);
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.clearTimeout(previewTimerRef.current);
      clearNoticeTimers();
    };
  }, []);

  const resetTransient = () => {
    clearNoticeTimers();
    setCopiedBackup(false);
    setCopiedLog(false);
    setRestoring(false);
    setBackupInput('');
    setBackupStatus('idle');
    setConfirmReset(false);
    setDefaultsNotice(false);
  };

  const dialogProps = useModalDialog(
    dialogRef,
    open,
    () => {
      resetTransient();
      onClose();
    },
    resetTransient
  );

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
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `curiosa-save-${new Date().toISOString().slice(0, 10)}.txt`;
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
    setRestoring(false);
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

  const canFullscreen = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog options-dialog"
      aria-labelledby="options-dialog-title"
      {...dialogProps}
    >
      <Settle host={dialogRef} grow things=".guide-body, .option-row, .option-about-copy, .option-backup-box, .option-backup-msg, .option-danger-zone, .confirm-end-box, .danger-outline-btn" />
      <div className="guide-dialog-inner">
        <DialogHeader id="options-dialog-title" closeLabel="Close options">Options</DialogHeader>

        <DialogTabs prefix="opt" label="Options sections" tabs={tabs} active={activeTab} onSelect={setTab} />

        <div key={activeTab} className="guide-body options-tab-body" role="tabpanel" aria-labelledby={`opt-tab-${activeTab}`}>
          {activeTab === 'gameplay' && (
            <>
              <div className="option-row">
                <span className="option-label">Game Speed</span>
                <GlideRow className="option-segmented" label="Game speed" chosen={animSpeed}>
                  {(
                    [
                      ['normal', '1×'],
                      ['fast', '2×'],
                      ['fastest', '3×'],
                      ['turbo', '4×'],
                    ] as [AnimSpeed, string][]
                  ).map(([spd, label]) => (
                    <button
                      key={spd}
                      type="button"
                      className={`opt-seg-btn ${animSpeed === spd ? 'is-active' : ''}`}
                      aria-pressed={animSpeed === spd}
                      onClick={() => {
                        sfx.uiClick();
                        onPreferencesChange({ speed: spd });
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </GlideRow>
              </div>

              <Switch label="Hit Shake" on={screenShake} onChange={(shake) => onPreferencesChange({ shake })} />
              {canVibrate() && (
                <Switch
                  label="Vibration"
                  on={vibration}
                  onChange={(on) => {
                    setVibration(on);
                    onPreferencesChange({ vibration: on });
                    haptic.press();
                  }}
                />
              )}

              <div className="option-row">
                <span className="option-label">Reduced Motion</span>
                <GlideRow className="option-segmented" label="Reduced motion" chosen={String(reducedMotion)}>
                  <button
                    type="button"
                    className={`opt-seg-btn ${!reducedMotion ? 'is-active' : ''}`}
                    aria-pressed={!reducedMotion}
                    onClick={() => {
                      sfx.uiClick();
                      onPreferencesChange({ reducedMotion: false });
                    }}
                  >
                    System
                  </button>
                  <button
                    type="button"
                    className={`opt-seg-btn ${reducedMotion ? 'is-active' : ''}`}
                    aria-pressed={reducedMotion}
                    onClick={() => {
                      sfx.uiClick();
                      onPreferencesChange({ reducedMotion: true });
                    }}
                  >
                    On
                  </button>
                </GlideRow>
              </div>

              <Switch label="Larger Text" on={largeText} onChange={(on) => onPreferencesChange({ largeText: on })} />
              <Switch label="High Contrast" on={highContrast} onChange={(on) => onPreferencesChange({ highContrast: on })} />
              <Switch label="Keyword Reminders" on={preferences.keywordReminders} onChange={(on) => onPreferencesChange({ keywordReminders: on })} />

              {canFullscreen && (
                <Switch label="Fullscreen" on={isFullscreen} onChange={toggleFullscreen} />
              )}

              <div className="option-footer-row">
                <span className="option-backup-msg is-ok" role="status">
                  {defaultsNotice ? 'Defaults restored.' : ''}
                </span>
                <button
                  type="button"
                  className="option-action"
                  onClick={handleRestoreDefaults}
                >
                  Restore Defaults
                </button>
              </div>
            </>
          )}

          {activeTab === 'audio' && (
            <>
              <Switch
                label="Sound"
                on={!audio.muted}
                onChange={(on) => {
                  onPreferencesChange({ audio: { ...audio, muted: !on } });
                  if (on) window.setTimeout(() => sfx.uiClick(), 20);
                }}
              />

              {(
                [
                  ['master', 'Master Volume'],
                  ['sfx', 'Sound Effects'],
                  ['ambience', 'Table Ambience'],
                  ...(hasMusic ? [['music', 'Music'] as const] : []),
                ] as const
              ).map(([key, label]) => (
                <label key={key} className={`option-slider-row ${audio.muted ? 'is-muted' : ''}`}>
                  <span className="option-slider-head">
                    <span className="option-label">{label}</span>
                    <span className="option-slider-val">{audio[key]}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={audio[key]}
                    aria-valuetext={`${audio[key]}%`}
                    disabled={audio.muted}
                    className="option-range"
                    style={{ '--control-value': audio[key] } as React.CSSProperties}
                    onChange={(e) => handleSliderChange(key, Number(e.target.value))}
                  />
                </label>
              ))}
            </>
          )}

          {activeTab === 'controls' && (
            <dl className="shortcuts-list">
              {(hasController ? CONTROLLER : SHORTCUTS).map((s) => (
                <div key={s.keys} className="shortcut-row">
                  <dt><kbd className="shortcut-kbd">{s.keys}</kbd></dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          )}

          {activeTab === 'data' && (
            <>
              {/* It would spoil everything there is to find, so it waits for a finished run. */}
              {atTitle && (unlockAll || hasFinishedRun(profile)) && (
                <Switch
                  label="Unlock All (Sandbox)"
                  on={unlockAll}
                  onChange={(on) => {
                    resetTransient();
                    onPreferencesChange({ unlockAll: on });
                  }}
                />
              )}
              <p className="option-about-copy">
                {unlockAll
                  ? 'Sandbox keeps its own run. Turn it off from the main menu to return to your collection and regular run.'
                  : 'A backup moves your collection and records to another browser. Your current run stays here.'}
              </p>
            </>
          )}
          {activeTab === 'data' && open && playLogText() && (
            <div className="option-row">
              <span className="option-label">Recent Runs</span>
              <button type="button" className="option-action" onClick={handleCopyLog}>
                {copiedLog ? 'Copied' : 'Copy Log'}
              </button>
            </div>
          )}
          {activeTab === 'data' && !unlockAll && (
            <>
              <div className="option-row">
                <span className="option-label">Backup</span>
                <div className="option-actions">
                  <button type="button" className="option-action" onClick={handleCopyBackup}>
                    {copiedBackup ? 'Copied' : 'Copy Code'}
                  </button>
                  <button type="button" className="option-action" onClick={handleDownloadBackup}>
                    Download
                  </button>
                </div>
              </div>
              <div className="option-row">
                <span className="option-label">Restore</span>
                <button
                  type="button"
                  className="option-action"
                  aria-expanded={restoring}
                  onClick={() => {
                    sfx.uiClick();
                    setRestoring((v) => !v);
                    setBackupStatus('idle');
                  }}
                >
                  Enter Code
                </button>
              </div>
              {backupStatus === 'ok' && (
                <p className="option-backup-msg is-ok" role="status">Collection restored.</p>
              )}
              {restoring && (
                <div className="option-backup-box">
                  <input
                    type="text"
                    className="option-backup-input"
                    value={backupInput}
                    onChange={(e) => {
                      setBackupInput(e.target.value);
                      if (backupStatus === 'err') setBackupStatus('idle');
                    }}
                    placeholder="Paste CURIOSA1:... code"
                    aria-label="Collection backup code"
                    spellCheck={false}
                    autoComplete="off"
                    autoFocus
                  />
                  {backupStatus === 'err' && (
                    <span className="option-backup-msg is-err" role="alert">That backup code isn’t valid.</span>
                  )}
                  <div className="confirm-end-actions">
                    <button
                      type="button"
                      className="opt-seg-btn is-active"
                      disabled={!backupInput.trim()}
                      onClick={handleApplyBackup}
                    >
                      Replace Collection
                    </button>
                    <button
                      type="button"
                      className="confirm-cancel-btn"
                      onClick={() => {
                        sfx.uiClick();
                        setRestoring(false);
                        setBackupInput('');
                        setBackupStatus('idle');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="option-danger-zone">
                {!confirmReset ? (
                  <button
                    type="button"
                    className="danger-outline-btn"
                    onClick={() => {
                      sfx.uiClick();
                      setConfirmReset(true);
                    }}
                  >
                    Reset All Progress
                  </button>
                ) : (
                  <div className="confirm-end-box">
                    <span className="confirm-end-text">
                      Erase your collection, records, regular run and Sandbox run?
                    </span>
                    <div className="confirm-end-actions">
                      <button
                        type="button"
                        className="confirm-yes-btn"
                        onClick={() => {
                          setConfirmReset(false);
                          onResetProfile();
                          onClose();
                        }}
                      >
                        Erase All
                      </button>
                      <button
                        type="button"
                        className="confirm-cancel-btn"
                        autoFocus
                        onClick={() => {
                          sfx.uiClick();
                          setConfirmReset(false);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <p className="option-about-copy">Version {version}</p>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
