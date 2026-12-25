import { useEffect, useState } from 'react';
import { type DailyDeal, dailyDeal } from '../game/rng';

const CHECK_EVERY = 30_000;

/** Today's deal. The title can stay open past midnight, or come back to view days later. */
export function useToday(): DailyDeal {
  const [today, setToday] = useState(() => dailyDeal());
  useEffect(() => {
    const check = () => setToday((shown) => {
      const now = dailyDeal();
      return now.dateKey === shown.dateKey ? shown : now;
    });
    const timer = window.setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}
