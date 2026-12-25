/**
 * Whether this build's effects have been drawn once on this device. The browser keeps the graphics programs it
 * builds, so components/Launch.tsx only has to show its loading screen on the first visit to each build. A new
 * browser or system version throws those programs away, so both are part of the name.
 */
const KEY = 'curiosa.rehearsed';

interface BrowserDetails { getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string; uaFullVersion?: string }> }

let name = '';
async function currentName() {
  if (name) return name;
  let versions = '';
  try {
    const details = (navigator as { userAgentData?: BrowserDetails }).userAgentData;
    const found = await details?.getHighEntropyValues?.(['platformVersion', 'uaFullVersion']);
    if (found) versions = ` ${found.platformVersion} ${found.uaFullVersion}`;
  } catch {
    // Some browsers keep these to themselves. The user agent is enough to go on.
  }
  name = `${import.meta.url} ${navigator.userAgent}${versions}`;
  return name;
}

export async function rehearsedBefore() {
  try {
    return localStorage.getItem(KEY) === await currentName();
  } catch {
    return false;
  }
}

export async function markRehearsed() {
  try {
    localStorage.setItem(KEY, await currentName());
  } catch {
    // Private browsing may disable storage. The next visit rehearses again.
  }
}
