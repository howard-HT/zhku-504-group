import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/app'
import { AUTOSAVE_STORAGE_KEY, SAVE_STORAGE_KEY } from '../../src/core/persist'
import { SETTINGS_KEY } from '../../src/ui/gameSettings'
import { ONBOARDING_STORAGE_KEY } from '../../src/ui/OnboardingModal'

// jsdom has no media transport. The playback lifecycle has its own hook tests.
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('App interactive flows (V2-10, V2-11, V4)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ motion: false }))
  })

  it('shows onboarding on first launch, persists skip, and tracks turn deltas + autosave', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))

    expect(screen.getByTestId('onboarding-modal')).toBeInTheDocument()
    await user.click(screen.getByTestId('onboarding-skip'))
    expect(screen.queryByTestId('onboarding-modal')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('done')

    // Take R1 action -> advances to R2, writes autosave, shows delta badges
    await user.click(screen.getByTestId('action-A1-SCOUT'))
    expect(screen.getByTestId('delta-supply')).toHaveTextContent('−6')
    expect(screen.getByTestId('delta-intel')).toHaveTextContent('+1')
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).not.toBeNull()

    // Simulate reload: restore-autosave button appears and restores R2
    unmount()
    render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))
    expect(screen.queryByTestId('onboarding-modal')).not.toBeInTheDocument()
    const restoreBtn = screen.getByTestId('restore-autosave')
    expect(restoreBtn).toHaveTextContent('恢复上次进度 (R2)')
    await user.click(restoreBtn)
    expect(screen.getByTestId('save-status')).toHaveTextContent('已恢复自动存档 · R2')
  })

  it('advances once per number key press even across turn changes', () => {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
    render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByTestId('action-A2-INTERCEPT')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: '1', repeat: true })
    expect(screen.getByTestId('action-A2-INTERCEPT')).toBeInTheDocument()
    fireEvent.keyUp(window, { key: '1' })
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByTestId('save-status')).toHaveTextContent('R3')
  })

  it('warns on failed autosave, preserves the old slot and recovers next turn', () => {
    const storage = window.localStorage
    storage.setItem(ONBOARDING_STORAGE_KEY, 'done')
    render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))
    const advance = () => fireEvent.keyDown(window, { key: '1' })
    advance()
    const previous = storage.getItem(AUTOSAVE_STORAGE_KEY)
    expect(previous).not.toBeNull()
    // The test environment can supply either native Storage or a plain object.
    const owner = Object.hasOwn(storage, 'setItem') ? storage : Object.getPrototypeOf(storage)
    const write = vi.spyOn(owner, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
    try {
      advance()
    } finally {
      write.mockRestore()
    }
    const status = screen.getByTestId('save-status')
    expect(status).toHaveAttribute('role', 'alert')
    expect(status).toHaveTextContent(/R3.*自动保存失败.*退出/)
    expect(storage.getItem(AUTOSAVE_STORAGE_KEY)).toBe(previous)
    advance()
    expect(status).toHaveTextContent(/R4.*已自动保存/)
    expect(status).toHaveAttribute('role', 'status')
    expect(JSON.parse(storage.getItem(AUTOSAVE_STORAGE_KEY)!).state.turnIndex).toBe(4)
  })

  it('requires confirmation before restarting mid-game and preserves save on cancel', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
    render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))

    await user.click(screen.getByTestId('action-A1-SCOUT'))
    await user.click(screen.getByTestId('save-button'))
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toBeNull()

    // Click restart -> confirmation dialog opens
    await user.click(screen.getByTestId('restart-button'))
    expect(screen.getByTestId('restart-confirm-dialog')).toBeInTheDocument()

    // Cancel keeps R2 and keeps manual save intact
    await user.click(screen.getByTestId('confirm-cancel'))
    expect(screen.queryByTestId('restart-confirm-dialog')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toBeNull()
    expect(screen.getByTestId('action-A2-INTERCEPT')).toBeInTheDocument()

    // Confirm resets to R1 and clears both saves
    await user.click(screen.getByTestId('restart-button'))
    await user.click(screen.getByTestId('confirm-ok'))
    expect(screen.getByTestId('action-A1-SCOUT')).toBeInTheDocument()
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).toBeNull()
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull()
  })

  it('shows ZoneMap tactical tooltip on hover/focus', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
    const { container } = render(<App />)
    fireEvent.click(screen.getByTestId('title-start'))

    const hillsZone = container.querySelector('[data-zone="hills"]') as HTMLElement
    expect(hillsZone).not.toBeNull()
    await user.hover(hillsZone)
    expect(screen.getByTestId('map-zone-tip')).toHaveTextContent('山后：隐蔽草坡')
  })
})

describe('Title, turn feedback and complete session', () => {
  const click = (id: string) => fireEvent.click(screen.getByTestId(id))

  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
  })

  it('guards the game behind the menu and settings, and remembers disabled motion', () => {
    const { unmount } = render(<App />)
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.queryByTestId('title-continue')).toBeNull()
    click('title-rules')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('title-start')).toBeVisible()
    click('title-start')
    click('settings-open')
    fireEvent.keyDown(window, { key: '1' })
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull()
    expect(screen.getByTestId('setting-soundtrack')).toHaveAttribute('aria-checked', 'true')
    fireEvent.change(screen.getByRole('slider', { name: '配乐音量' }), { target: { value: '18' } })
    click('setting-soundtrack')
    expect(screen.getByRole('slider', { name: '配乐音量' })).toBeDisabled()
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_KEY)!)).toMatchObject({
      soundtrack: false,
      volume: 18,
    })
    click('setting-motion')
    fireEvent.click(screen.getByRole('button', { name: '完成' }))
    unmount()
    render(<App />)
    expect(document.documentElement.dataset.motion).toBe('off')
    click('title-start')
    click('action-A1-SCOUT')
    expect(screen.queryByTestId('turn-feedback')).toBeNull()
  })

  it('blocks double orders, supports skipping, and releases controls on timeout', () => {
    vi.useFakeTimers()
    try {
      render(<App />)
      click('title-start')
      click('action-A1-SCOUT')
      expect(screen.getByTestId('turn-feedback')).toHaveTextContent('先派斥候')
      expect(screen.getByTestId('action-A2-INTERCEPT')).toBeDisabled()
      fireEvent.keyDown(window, { key: '1' })
      expect(screen.getByTestId('save-status')).toHaveTextContent('R2')
      fireEvent.keyDown(window, { key: 'Escape' })
      click('action-A2-INTERCEPT')
      act(() => {
        vi.advanceTimersByTime(750)
      })
      expect(screen.queryByTestId('turn-feedback')).toBeNull()
      expect(screen.getByTestId('action-A3-RUSH')).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('continues a manual save if no automatic save exists', () => {
    const { unmount } = render(<App />)
    click('title-start')
    click('save-button')
    unmount()
    render(<App />)
    click('title-continue')
    expect(screen.getByTestId('save-status')).toHaveTextContent('已读取')
  })

  it('resumes automatically saved R2, shows milestones, reaches R12 and offers report export', () => {
    const { unmount } = render(<App />)
    click('title-start')
    click('action-A1-SCOUT')
    unmount()
    render(<App />)
    click('title-continue')
    expect(screen.getByTestId('save-status')).toHaveTextContent('R2')
    const path = [
      'A2-INTERCEPT',
      'A3-RUSH',
      'A4-BACKWATER',
      'A5-WEAKNESS',
      'A6-WAIT',
      'A7-WITHDRAW',
      'A8-WAIT-ALL',
      'A9-FLAGTOWER',
      'A10-FLAG-ALL',
      'A11-PINCER',
    ]
    const reports = []
    for (const id of path) {
      click('action-' + id)
      reports.push(screen.getByTestId('turn-feedback').textContent)
      fireEvent.keyDown(window, { key: 'Escape' })
    }
    expect(reports.join(' ')).toMatch(/汉军列阵.*赵军尽出.*奇兵入营.*拔旗易帜.*历史性胜利/)
    click('open-debrief')
    expect(screen.getByTestId('debrief-page')).toBeVisible()
    fireEvent.click(screen.getAllByRole('button', { name: /回 R12 写归因/ })[0])
    click('action-A12-FORESIGHT')
    expect(screen.getByTestId('debrief-export')).toBeVisible()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull()
  })
})
