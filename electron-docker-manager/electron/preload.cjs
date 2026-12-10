const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('localnet', {
  status: () => ipcRenderer.invoke('localnet:status'),
  deploy: () => ipcRenderer.invoke('localnet:deploy'),
  down: () => ipcRenderer.invoke('localnet:down'),
  info: (id) => ipcRenderer.invoke('localnet:info', id),
  open: (id) => ipcRenderer.invoke('localnet:open', id),
  logs: (id) => ipcRenderer.invoke('localnet:logs', id),
  start: (id) => ipcRenderer.invoke('localnet:start', id),
  stop: (id) => ipcRenderer.invoke('localnet:stop', id),
  restart: (id) => ipcRenderer.invoke('localnet:restart', id),
  remove: (id) => ipcRenderer.invoke('localnet:remove', id),
  onDeployLog: (callback) => {
    const listener = (_event, text) => callback(text)
    ipcRenderer.on('localnet:deploy-log', listener)
    return () => ipcRenderer.removeListener('localnet:deploy-log', listener)
  },
})
