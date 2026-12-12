import { pathToFileURL } from 'node:url'

export interface NavigationPolicy {
  readonly isPackaged: boolean
  readonly devServerOrigin: string
  readonly entryFilePath: string
}

/**
 * Strict navigation allowlist:
 * - development: exact Vite dev server origin;
 * - production: exact bundled `dist/index.html` file URL (ignoring search/hash).
 */
export function isAllowedNavigation(url: string, policy: NavigationPolicy): boolean {
  try {
    const target = new URL(url)
    if (!policy.isPackaged) {
      return target.origin === policy.devServerOrigin
    }
    if (target.protocol !== 'file:') return false
    const allowed = pathToFileURL(policy.entryFilePath)
    return normalizeFilePath(target.pathname) === normalizeFilePath(allowed.pathname)
  } catch {
    return false
  }
}

function normalizeFilePath(pathname: string): string {
  const decoded = decodeURIComponent(pathname)
  return process.platform === 'win32' ? decoded.toLowerCase() : decoded
}
