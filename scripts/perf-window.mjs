// The window scripts/perf.mjs measures: the desktop game's browser, out of the way of whatever else is on screen.
import { app, BrowserWindow } from 'electron';

const [width, height, home, front, uncapped] = process.argv.slice(-5);
app.setPath('userData', home);
app.commandLine.appendSwitch('remote-debugging-port', '0');
// Keep drawing at full speed with other windows on top.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-features', 'MacWebContentsOcclusion,CalculateNativeWinOcclusion');
if (uncapped === 'uncapped') {
  app.commandLine.appendSwitch('disable-frame-rate-limit');
  app.commandLine.appendSwitch('disable-gpu-vsync');
}
const behind = front !== 'front';
if (behind && process.platform === 'darwin') app.setActivationPolicy('accessory');

void app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: Number(width), height: Number(height), useContentSize: true, show: false, focusable: !behind,
    backgroundColor: '#0a2019', webPreferences: { backgroundThrottling: false },
  });
  win.webContents.setAudioMuted(true);
  // One level under every ordinary window, so it is drawn but never in the way.
  if (behind) win.setAlwaysOnTop(true, 'normal', -1);
  await win.loadURL('about:blank');
  win.showInactive();
});
app.on('window-all-closed', () => app.quit());
