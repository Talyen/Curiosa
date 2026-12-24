import { sfx } from './audio';

/** Copies text, and says whether it worked, so nothing claims to be copied when it wasn't. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    sfx.refuse();
    return false;
  }
}
