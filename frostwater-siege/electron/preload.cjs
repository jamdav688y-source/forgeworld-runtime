const { contextBridge, ipcRenderer: r } = require('electron');
contextBridge.exposeInMainWorld('frostwater', { read: k => r.sendSync('save:read', k), write: (k, t) => r.sendSync('save:write', k, t) === true, remove: k => { r.sendSync('save:remove', k); }, quit: () => r.send('app:quit'), fullscreen: () => r.send('app:fullscreen'), version: r.sendSync('app:version') });
