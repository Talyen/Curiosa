// Signs the packaged Mac app for `npm run release`. While a new certificate overlaps the one it replaces,
// both have the same name. electron-builder signs by name, which codesign then refuses as ambiguous.
// The options it hands over still hold the chosen certificate's fingerprint, so sign with those.
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';

// npx keeps electron-builder and its signer outside this project, so look beside the copy that is running.
const { signAsync } = createRequire(realpathSync(process.argv[1]))('@electron/osx-sign');

export default (options) => signAsync(options);
