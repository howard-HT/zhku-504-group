import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SettingsDialog, TitleScreen } from '../../src/ui/TitleScreen'

describe('Title screen', () => {
  it('keeps history separate from play and returns keyboard focus to the menu', async () => {
    const user = userEvent.setup()
    const onStart = vi.fn()
    render(<TitleScreen onStart={onStart} onSettings={vi.fn()} onRules={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '退出游戏' })).toBeNull()
    const history = screen.getByRole('button', { name: '历史背景' })
    await user.click(history)
    expect(screen.getByRole('dialog', { name: '历史背景' })).toHaveTextContent('淮阴侯列传')
    await user.click(screen.getByRole('button', { name: '返回主菜单' }))
    expect(history).toHaveFocus()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onStart).not.toHaveBeenCalled()
  })

  it('exposes the exit button only when the host can close', async () => {
    const user = userEvent.setup()
    const onExit = vi.fn()
    render(<TitleScreen onStart={vi.fn()} onSettings={vi.fn()} onRules={vi.fn()} onExit={onExit} />)
    await user.click(screen.getByRole('button', { name: '退出游戏' }))
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('changes only the selected preference and leaves other settings intact', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const settings = { soundtrack: true, volume: 32, motion: true, music: false, effects: true }
    render(<SettingsDialog settings={settings} onChange={onChange} onClose={vi.fn()} />)
    await user.click(screen.getByRole('switch', { name: '环境音', checked: false }))
    expect(onChange).toHaveBeenLastCalledWith({ ...settings, music: true })
    await user.click(screen.getByRole('switch', { name: '操作音效', checked: true }))
    expect(onChange).toHaveBeenLastCalledWith({ ...settings, effects: false })
  })
})
