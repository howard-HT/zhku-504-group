import { app, BrowserWindow } from 'electron'
import path from 'node:path'
import { isAllowedNavigation } from './navigation'

/**
 * T7 Electron shell. It owns the window and page loading only; it must never
 * import game rules or expose Node to the renderer.
 *
 * Development workflow (two terminals):
 *   1. npm run dev          -> Vite on http://localhost:5173
 *   2. npm run electron:dev -> compiles this file, then starts Electron
 *
 * Packaged builds load `dist/index.html` through file://, which is why
 * vite.config.ts pins `base: './'`.
 */
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173'
const DEV_SERVER_ORIGIN = new URL(DEV_SERVER_URL).origin
const ENTRY_FILE_PATH = path.join(__dirname, '..', 'dist', 'index.html')

let mainWindow: BrowserWindow | null = null

function checkAllowed(url: string): boolean {
  return isAllowedNavigation(url, {
    isPackaged: app.isPackaged,
    devServerOrigin: DEV_SERVER_ORIGIN,
    entryFilePath: ENTRY_FILE_PATH,
  })
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
    },
  })

  mainWindow = window

  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  // Never open a second renderer or an external URL.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (!checkAllowed(url)) {
      event.preventDefault()
    }
  })
  window.webContents.on('will-redirect', (event, url) => {
    if (!checkAllowed(url)) {
      event.preventDefault()
    }
  })

  // The game needs no camera, microphone, clipboard or geolocation access.
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false)
  })

  const load = app.isPackaged
    ? window.loadFile(ENTRY_FILE_PATH)
    : window.loadURL(DEV_SERVER_URL)

  void load.catch((error: unknown) => {
    console.error('[electron] failed to load renderer:', error)
    window.show()
  })
}

app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
})

app
  .whenReady()
  .then(() => {
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })
  .catch((error: unknown) => {
    console.error('[electron] failed to start:', error)
    app.quit()
  })

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
