import './wax-mark.css';

/** The one mark for something earned and still sealed: the wax that closes every cover in the Cabinet. */
export const WaxMark = ({ className = '' }: { className?: string }) => (
  <span className={`wax-mark ${className}`} role="img" aria-label="Ready to open" />
);
