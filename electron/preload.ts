import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  getVersion: () => ipcRenderer.invoke("get-version"),
  onTogglePolling: (cb: (paused: boolean) => void) =>
    ipcRenderer.on("toggle-polling", (_e, paused) => cb(paused)),
});
