/**
 * The dialog the player is looking at, if any. The rehearsal behind the title opens some of its own,
 * which are inert and must not hold up the keyboard.
 */
export const topDialog = () =>
  [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((d) => !d.closest('[inert]')).at(-1) ?? null;
