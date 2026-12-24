import { canVibrate } from '../haptics';
import { version } from '../../package.json';
import { useEffect, useRef, useState } from 'react';
import {
  Maximize2, Minimize2, RotateCcw, Volume2, VolumeX, X,
} from 'lucide-react';
import { type AudioSettings, sfx } from '../audio';
import { copyText } from '../clipboard';
import { exportProfileCode, importProfileCode, type Profile } from '../game/progress';
import type { AnimSpeed } from '../preferences';
import { useModalDialog } from './useModalDialog';
import { handleTablistKeyDown } from './useTablist';

type OptionsTab = 'gameplay' | 'audio' | 'controls' | 'data';

const OPTIONS_TABS: readonly [OptionsTab, string][] = [
  ['gameplay', 'Gameplay'],
  ['audio', 'Audio'],
  ['controls', 'Controls'],
  ['data', 'Save'],
];

interface OptionsDialogProps {
  open: boolean;
  onClose: () => void;
  animSpeed: AnimSpeed;
  onAnimSpeedChange: (speed: AnimSpeed) => void;
  screenShake: boolean;
  onScreenShakeChange: (enabled: boolean) => void;
  vibration: boolean;
  onVibrationChange: (enabled: boolean) => void;
  reducedMotion: boolean;
  onReducedMotionChange: (enabled: boolean) => void;
  audio: AudioSettings;
  onAudioChange: (next: AudioSettings) => void;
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
  { keys: 'LB / RB', label: 'Sort by rank or suit' },
  { keys: 'View', label: 'Open the deck' },
  { keys: 'Menu', label: 'Pause' },
];

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Arrows', label: 'Move around the table' },
  { keys: '1-8', label: 'Select or deselect cards in hand' },
  { keys: 'Enter', label: 'Play the hand, or speed up scoring' },
  { keys: 'D', label: 'Discard selected cards' },
  { keys: 'S', label: 'Sort by rank or suit' },
  { keys: 'V', label: 'Look through the deck' },
  { keys: 'H', label: 'How to play' },
  { keys: 'M', label: 'Mute or unmute' },
  { keys: 'Esc', label: 'Clear the selection, go back or pause' },
];

export function OptionsDialog({
  open,
  onClose,
  animSpeed,
  onAnimSpeedChange,
  screenShake,
  onScreenShakeChange,
  vibration,
  onVibrationChange,
  reducedMotion,
  onReducedMotionChange,
  audio,
  onAudioChange,
  onRestoreDefaults,
  profile,
  onImportProfile,
  onResetProfile,
}: OptionsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewTimerRef = useRef<number>(0);
  const [tab, setTab] = useState<OptionsTab>('gameplay');
  const hasController = open && (navigator.getGamepads?.().some(Boolean) ?? false);
  // Shortcuts are only worth listing to someone with keys or a controller to press.
  const hasKeys = hasController || (typeof window !== 'undefined' && window.matchMedia('(any-hover: hover)').matches);
  const tabs = OPTIONS_TABS.filter(([id]) => id !== 'controls' || hasKeys);
  const tabIds = tabs.map(([id]) => id);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupInput, setBackupInput] = useState('');
  const [backupStatus, setBackupStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [confirmReset, setConfirmReset] = useState(false);
  const [defaultsNotice, setDefaultsNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.clearTimeout(previewTimerRef.current);
    };
  }, []);

  const resetTransient = () => {
    setCopiedBackup(false);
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
    window.setTimeout(() => setCopiedBackup(false), 1800);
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
    URL.revokeObjectURL(url);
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
    window.setTimeout(() => setBackupStatus('idle'), 2400);
  };

  const handleRestoreDefaults = () => {
    sfx.uiClick();
    onRestoreDefaults();
    setDefaultsNotice(true);
    window.setTimeout(() => setDefaultsNotice(false), 1800);
  };

  const handleSliderChange = (key: 'master' | 'sfx' | 'ambience', value: number) => {
    onAudioChange({ ...audio, [key]: value });
    if (key !== 'ambience') {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = window.setTimeout(() => sfx.sfxPreview(), 90);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenEnabled) return;
    sfx.uiClick();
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
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="options-dialog-title" className="guide-title">
            Options
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close options" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="dialog-tabs" role="tablist" aria-label="Options sections">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              id={`opt-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              tabIndex={tab === id ? 0 : -1}
              className={`dialog-tab ${tab === id ? 'is-active' : ''}`}
              onClick={() => {
                if (tab !== id) sfx.uiTab();
                setTab(id);
              }}
              onKeyDown={(e) => handleTablistKeyDown(e, tabIds, tab, setTab)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="guide-body options-tab-body" role="tabpanel" aria-labelledby={`opt-tab-${tab}`}>
          {tab === 'gameplay' && (
            <>
              <div className="option-row">
                <span className="option-label">Game Speed</span>
                <div className="option-segmented" role="group" aria-label="Game speed">
                  {(
                    [
                      ['normal', '1×'],
                      ['fast', '2×'],
                      ['fastest', '3×'],
                    ] as [AnimSpeed, string][]
                  ).map(([spd, label]) => (
                    <button
                      key={spd}
                      type="button"
                      className={`opt-seg-btn ${animSpeed === spd ? 'is-active' : ''}`}
                      aria-pressed={animSpeed === spd}
                      onClick={() => {
                        sfx.uiClick();
                        onAnimSpeedChange(spd);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="option-row">
                <span className="option-label">Hit Shake</span>
                <div className="option-segmented" role="group" aria-label="Hit shake">
                  <button
                    type="button"
                    className={`opt-seg-btn ${screenShake ? 'is-active' : ''}`}
                    aria-pressed={screenShake}
                    onClick={() => {
                      sfx.uiClick();
                      onScreenShakeChange(true);
                    }}
                  >
                    On
                  </button>
                  <button
                    type="button"
                    className={`opt-seg-btn ${!screenShake ? 'is-active' : ''}`}
                    aria-pressed={!screenShake}
                    onClick={() => {
                      sfx.uiClick();
                      onScreenShakeChange(false);
                    }}
                  >
                    Off
                  </button>
                </div>
              </div>

              {canVibrate() && (
                <div className="option-row">
                  <span className="option-label">Vibration</span>
                  <div className="option-segmented" role="group" aria-label="Vibration">
                    {[true, false].map((on) => (
                      <button
                        key={String(on)}
                        type="button"
                        className={`opt-seg-btn ${vibration === on ? 'is-active' : ''}`}
                        aria-pressed={vibration === on}
                        onClick={() => {
                          sfx.uiClick();
                          onVibrationChange(on);
                        }}
                      >
                        {on ? 'On' : 'Off'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="option-row">
                <span className="option-label">Reduced Motion</span>
                <div className="option-segmented" role="group" aria-label="Reduced motion">
                  <button
                    type="button"
                    className={`opt-seg-btn ${!reducedMotion ? 'is-active' : ''}`}
                    aria-pressed={!reducedMotion}
                    onClick={() => {
                      sfx.uiClick();
                      onReducedMotionChange(false);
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
                      onReducedMotionChange(true);
                    }}
                  >
                    On
                  </button>
                </div>
              </div>

              {canFullscreen && (
                <div className="option-row">
                  <span className="option-label">Display</span>
                  <button
                    type="button"
                    className="opt-seg-btn option-seed-btn"
                    onClick={toggleFullscreen}
                  >
                    {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                  </button>
                </div>
              )}

              <div className="option-footer-row">
                <span className="option-backup-msg is-ok" role="status">
                  {defaultsNotice ? 'Defaults restored.' : ''}
                </span>
                <button
                  type="button"
                  className="opt-seg-btn option-seed-btn"
                  onClick={handleRestoreDefaults}
                >
                  <RotateCcw size={13} /> Restore Defaults
                </button>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <div className="option-row">
                <span className="option-label">Sound</span>
                <button
                  type="button"
                  className={`opt-seg-btn option-seed-btn ${!audio.muted ? 'is-active' : ''}`}
                  aria-pressed={!audio.muted}
                  onClick={() => {
                    const nextMuted = !audio.muted;
                    onAudioChange({ ...audio, muted: nextMuted });
                    if (!nextMuted) window.setTimeout(() => sfx.uiClick(), 20);
                  }}
                >
                  {audio.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  <span>{audio.muted ? 'Muted' : 'On'}</span>
                </button>
              </div>

              {(
                [
                  ['master', 'Master Volume'],
                  ['sfx', 'Sound Effects'],
                  ['ambience', 'Table Ambience'],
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

          {tab === 'controls' && (
            <dl className="shortcuts-list">
              {(hasController ? CONTROLLER : SHORTCUTS).map((s) => (
                <div key={s.keys} className="shortcut-row">
                  <dt><kbd className="shortcut-kbd">{s.keys}</kbd></dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          )}

          {tab === 'data' && (
            <>
              <p className="option-about-copy">Runs and unlocks are saved in this browser. A backup moves them to another.</p>
              <div className="option-row">
                <span className="option-label">Backup</span>
                <div className="option-actions">
                  <button type="button" className="option-action" onClick={handleCopyBackup}>
                    {copiedBackup ? 'Copied' : 'Copy Code'}
                  </button>
                  <button type="button" className="option-action" onClick={handleDownloadBackup}>
                    Save File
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
                <p className="option-backup-msg is-ok" role="status">Cabinet restored.</p>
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
                    aria-label="Cabinet backup code"
                    spellCheck={false}
                    autoComplete="off"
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
                      Apply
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
                    <RotateCcw size={15} /> Reset All Progress
                  </button>
                ) : (
                  <div className="confirm-end-box">
                    <span className="confirm-end-text">
                      Erase all unlocked decks, Curios, stats, and any active run?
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
                        Erase Save
                      </button>
                      <button
                        type="button"
                        className="confirm-cancel-btn"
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
