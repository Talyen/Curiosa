// The only things the game may ask of the computer: to read and write its save file, to fill the screen and to quit.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('curiosaDesktop', {
  read: () => ipcRenderer.invoke('save:read'),
  write: (text) => ipcRenderer.send('save:write', text),
  quit: () => ipcRenderer.send('window:quit'),
  isFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  setFullscreen: (on) => ipcRenderer.send('window:set-fullscreen', on),
  onFullscreen: (hear) => {
    const told = (_event, on) => hear(on);
    ipcRenderer.on('window:fullscreen', told);
    return () => ipcRenderer.off('window:fullscreen', told);
  },
});
