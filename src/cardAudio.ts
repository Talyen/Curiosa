// A pointer event can cross a whole hand. Group contacts on the audio clock
// so a burst cannot start several copies of the same attack on one sample.
const spacing = { lift: 0.025, lower: 0.025, slip: 0.032, refuse: 0.09 };

export function cardContacts() {
  const next = { lift: 0, lower: 0, slip: 0, refuse: 0 };
  return (kind: keyof typeof spacing, seconds: number | undefined) => {
    if (seconds === undefined || seconds < next[kind]) return false;
    next[kind] = seconds + spacing[kind];
    return true;
  };
}
