// The only things the game may ask of the computer: to read its save file, and to write it.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('curiosaDesktop', {
  read: () => ipcRenderer.invoke('save:read'),
  write: (text) => ipcRenderer.send('save:write', text),
});
