import { ArrowLeft, House } from 'lucide-react';
import type { ButtonHTMLAttributes, Ref } from 'react';
import './way-out.css';

interface WayOutProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The house stands only for the main menu. The arrow goes back to wherever the player was. */
  to: 'home' | 'back';
  ref?: Ref<HTMLButtonElement>;
}

/** The way out of any screen, always in the same corner. */
export function WayOut({ to, className = '', ...rest }: WayOutProps) {
  const Mark = to === 'home' ? House : ArrowLeft;
  return <button type="button" aria-label={to === 'home' ? 'Home' : 'Back'} {...rest} className={`way-out ${className}`}><Mark size={26} /></button>;
}
