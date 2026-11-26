
import { contextBridge, ipcRenderer } from "electron";

const nexusAPI = {
  getAppVersion: (): Promise<string> =>
    ipcRenderer.invoke("app:get-version"),
};

contextBridge.exposeInMainWorld("nexus", nexusAPI);
