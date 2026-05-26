const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mcPanelSetup', {
    submit(payload) {
        return ipcRenderer.invoke('setup:submit', payload);
    }
});
