
import { contextBridge, ipcRenderer } from "electron";

const nexusAPI = {
  getAppVersion: (): Promise<string> =>
    ipcRenderer.invoke("app:get-version"),

  ollama: {
    checkConnection: () =>
      ipcRenderer.invoke("ollama:check-connection"),

    getModels: () =>
      ipcRenderer.invoke("ollama:get-models"),
  },
};

contextBridge.exposeInMainWorld("nexus", nexusAPI);
