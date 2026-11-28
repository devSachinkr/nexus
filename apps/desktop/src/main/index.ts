
import { app, BrowserWindow, ipcMain,Menu } from "electron";
import { join } from "node:path";
import {
  checkOllamaConnection,
  getOllamaModels,
} from "./services/ollama";
let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    title: "NEXUS",
    backgroundColor: "#09090b",

    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(
      join(__dirname, "../renderer/index.html")
    );
  }
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("app:get-version", () => app.getVersion());

ipcMain.handle("ollama:check-connection", async () => {
  return await checkOllamaConnection();
});

ipcMain.handle("ollama:get-models", async () => {
  return await getOllamaModels();
});
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
