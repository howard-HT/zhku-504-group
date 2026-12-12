import { contextBridge } from 'electron'

/**
 * T7 preload exposes one frozen, read-only object and zero IPC channels.
 * The renderer has no Node access; if a future task needs file export or a
 * native dialog, add a narrow validated channel here and document it in
 * docs/design/engine-contract.md first.
 */
const desktopApi = Object.freeze({
  isDesktop: true as const,
  platform: process.platform,
  electronVersion: process.versions.electron,
})

contextBridge.exposeInMainWorld('desktop', desktopApi)
