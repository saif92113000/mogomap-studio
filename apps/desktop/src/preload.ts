import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('mogomapDesktop', {
  getDisplays: () => ipcRenderer.invoke('mogomap:get-displays'),
  openOutputOnDisplay: (displayId: number) => ipcRenderer.invoke('mogomap:open-output', displayId),
  closeOutputWindow: () => ipcRenderer.invoke('mogomap:close-output'),
  getServerInfo: () => ipcRenderer.invoke('mogomap:get-server-info'),
  isOutputOpen: () => ipcRenderer.invoke('mogomap:is-output-open'),
});
