# Saves

The device's own copy is written first, on every move, and the game always plays from it. Where the platform can keep saves, it holds a second copy that follows the player to their other devices. Without one (a browser, no iCloud, a computer without Steam) nothing changes and nothing is asked of the player.

| Where | Device copy | Platform copy |
| --- | --- | --- |
| Browser | `localStorage` | None. Backup codes move a collection. |
| iPhone and iPad | `localStorage`, and the app's own storage in case iOS clears the page | iCloud, through `CloudSavePlugin.swift` |
| Mac and Windows | `localStorage` | `saves/curiosa.json`, which Steam Cloud carries |

`src/storage.ts` saves through `keep` and `forget` in `src/device.ts`. `src/cloud.ts` joins the device with the platform. It is only downloaded where there is a platform to use.

## What wins

- **The collection and records join.** Unlocks from both devices stay, and of two numbers the higher stays. Two devices played apart can therefore count fewer runs than were played, but never lose an unlock or a best. A field added to the profile joins by the same rule. Tables and finished runs are left out when one copy is from before they were kept, and the game works them out again. Give a field a rule of its own in `joinProfiles` if the higher number or both lists would be wrong, as with a streak.
- **The run played last stays.** There is one place for a run, so an older run on another device gives way. A run that ended stays ended.
- **Erase All and Restore reach every device.** Each raises `epoch`, and a lower one is dropped whole. That only counts between devices that had synced before, which `id` tells, so signing in to another account joins the two instead of erasing either.
- **Settings and the log stay on the device.** Volume, text size and controls suit the device in hand. The desktop window’s size and place are in `window.json`, outside the folder Steam carries.
- **A later version's save is left alone.** Raise `v` in `CloudSave` only when an older game would misread it.

The app writes at most every three seconds, and at once when it is closed or put away. Everything fits in one text of a few dozen kilobytes. iCloud takes up to 1 MB, and drops a save larger than that.

## iCloud

`App.entitlements` asks for iCloud's key-value store. The first signed `npm run release:ios` lets Xcode add it to the app's ID in the Apple account. iCloud decides when to send, usually within seconds. It needs a signed build and an Apple Account, so a simulator without one only shows that the app saves to the store.

Before the first release, play on two devices with one Apple Account: carry a run from one to the other, finish it, then use Erase All on one and open the other.

## Steam

The game writes the file with or without Steam, and needs no Steam code. Once the game has a Steam page, turn on Auto-Cloud in Steamworks, under Cloud:

1. Set the quota to 10 MB and 10 files.
2. Add a root path: root `WinAppDataRoaming`, subdirectory `Curiosa/saves`, pattern `curiosa.json`, all operating systems.
3. Add a root override for macOS: root `MacAppSupport`, with the same subdirectory.

Steam fetches the file before the game opens and sends it after the game closes. Don't move or rename the folder after that. People who share one computer login also share this file, whichever Steam account is playing.
