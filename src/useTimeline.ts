import { useEffect, useRef, useState } from 'react';

/** What a hurried sequence keeps of the time it had left. */
export const HURRY = 0.3;

/** A sequence of things to show on the table. It can be cleared, or hurried along without skipping any. */
export function useTimeline(speedScale: number) {
  const timers = useRef<{ id: number; due: number; act: () => void }[]>([]);
  const [hurried, setHurriedState] = useState(false);
  const hurriedRef = useRef(false);
  const setHurried = (value: boolean) => {
    hurriedRef.current = value;
    setHurriedState(value);
  };

  const schedule = (delay: number, act: () => void) => {
    const timer = { id: 0, due: performance.now() + delay, act };
    timer.id = window.setTimeout(() => {
      timers.current = timers.current.filter((t) => t !== timer);
      act();
    }, delay);
    timers.current.push(timer);
  };
  /** Runs after `ms` at normal speed, unless the table is cleared first. */
  const after = (ms: number, act: () => void) => schedule(Math.round(ms * speedScale), act);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t.id));
    timers.current = [];
  };
  /** Plays out the rest of the sequence quickly. Nothing is skipped, so the result still reads. */
  const hurry = () => {
    if (hurriedRef.current) return;
    setHurried(true);
    const now = performance.now();
    const waiting = timers.current;
    clearTimers();
    waiting.forEach((t) => schedule(Math.max(0, t.due - now) * HURRY, t.act));
  };
  /** The speed now, with any hurry. */
  const pace = () => speedScale * (hurriedRef.current ? HURRY : 1);
  useEffect(() => clearTimers, []);

  return { after, clearTimers, hurry, hurried, setHurried, pace };
}
