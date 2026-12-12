import { useCallback, useEffect, useRef, useMemo, useState, type CSSProperties } from 'react'
import { availableActionIds } from './core/actions'
import {
  clearAutoSave,
  clearSave,
  hasSavedGame,
  loadAutoGame,
  loadGame,
  saveAutoGame,
  saveGame,
  type PersistErrorCode,
} from './core/persist'
import { applyAction } from './core/reducer'
import { beginTurn, createInitialState } from './core/state'
import type { ActionId, Event, GameState } from './core/types'
import { ZoneMap } from './map/ZoneMap'
import { ActionPanel } from './ui/ActionPanel'
import { CampTierPanel } from './ui/CampTierPanel'
import { ConfirmDialog } from './ui/ConfirmDialog'
import { DebriefPage } from './ui/DebriefPage'
import { DispatchLog } from './ui/DispatchLog'
import { LockedPanel } from './ui/LockedPanel'
import { Masthead } from './ui/Masthead'
import { hasSeenOnboarding, OnboardingModal } from './ui/OnboardingModal'
import { QuoteCard } from './ui/QuoteCard'
import { ResourcePanel } from './ui/ResourcePanel'
import { SettingsDialog, TitleScreen } from './ui/TitleScreen'
import { readSettings, saveSettings } from './ui/gameSettings'
import { useSoundtrack } from './ui/useSoundtrack'
import { useGameAudio } from './ui/useGameAudio'
import { TurnFeedback, headlineFor, type Feedback } from './ui/TurnFeedback'
import { actionCopy } from './ui/actionLabels'
import { PHASE_LABEL } from './ui/turnCopy'
import './styles/theme.css'
import './styles/app.css'

const STAGE_WIDTH = 1440
const STAGE_HEIGHT = 900

function createStartedState(): GameState {
  return beginTurn(createInitialState()).state
}

interface Notice {
  readonly tone: 'ok' | 'bad'
  readonly text: string
}

interface PendingAutoSave {
  readonly state: GameState
  readonly savedAt: string
}

function savedAtLabel(savedAt: string): string {
  const date = new Date(savedAt)
  if (Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/** Player-facing wording for T10's typed save errors. Never a raw code. */
function saveErrorText(code: PersistErrorCode): string {
  switch (code) {
    case 'storage-unavailable':
      return '保存失败：浏览器不允许本机存储（隐私模式？）。'
    case 'write-failed':
      return '保存失败：本机存储写入被拒绝，可能空间已满。'
    case 'invalid-state':
      return '保存失败：当前局面数据不完整，未写入。'
    default:
      return '保存失败：请稍后再试。'
  }
}

/** Player-facing wording for T10's typed load errors. Never a stack trace. */
function loadErrorText(code: PersistErrorCode): string {
  switch (code) {
    case 'no-save':
      return '还没有存档。先点「保存」保存当前局面。'
    case 'storage-unavailable':
      return '读取失败：浏览器不允许本机存储（隐私模式？）。'
    case 'invalid-json':
    case 'invalid-shape':
    case 'invalid-state':
      return '读取失败：存档已损坏，无法读取。可重新保存或重新开始。'
    case 'version-mismatch':
      return '读取失败：存档来自不兼容的版本。'
    default:
      return '读取失败：无法读取本机存档。'
  }
}

function readPendingAutoSave(): PendingAutoSave | null {
  const loaded = loadAutoGame()
  if (!loaded.ok) return null
  if (loaded.state.turnIndex <= 1 || loaded.state.reportAttribution !== null) return null
  return { state: loaded.state, savedAt: loaded.savedAt }
}

function useStageScale(): number {
  const [scale, setScale] = useState(() => {
    if (typeof window === 'undefined') return 1
    return Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT)
  })

  useEffect(() => {
    const update = () => {
      setScale(Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT))
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  return scale
}

export function App() {
  const [state, setState] = useState<GameState>(createStartedState)
  const [lastEvents, setLastEvents] = useState<readonly Event[]>([])
  const [error, setError] = useState<string | null>(null)
  const [debriefOpen, setDebriefOpen] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false)
  const [titleOpen, setTitleOpen] = useState(true)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState(readSettings)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const play = useGameAudio(settings)
  useSoundtrack(settings.soundtrack, settings.volume)
  const dismissFeedback = useCallback(() => setFeedback(null), [])
  const closeRules = useCallback(() => setOnboardingOpen(false), [])
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const [reduceMotion, setReduceMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  )
  const animate = settings.motion && !reduceMotion
  const blocked = onboardingOpen || settingsOpen || confirmRestartOpen || feedback !== null
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const update = () => setReduceMotion(query.matches)
    query?.addEventListener('change', update)
    return () => query?.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.motion = animate ? 'on' : 'off'
    if (!animate) dismissFeedback()
    return () => {
      delete document.documentElement.dataset.motion
    }
  }, [animate, dismissFeedback])

  useEffect(() => {
    const content = stage.current?.querySelector<HTMLElement>('.page, .title-screen')
    if (content) content.inert = blocked && !settingsOpen
  }, [blocked, titleOpen, settingsOpen])
  const [pendingAutoSave, setPendingAutoSave] = useState<PendingAutoSave | null>(
    readPendingAutoSave,
  )
  const stageScale = useStageScale()
  const [hasManualResume] = useState(() => !pendingAutoSave && loadGame().ok)

  useEffect(() => {
    document.title = '背水之前 · 井陉之战'
  }, [])

  // R12 attribution auto-enters the debrief; the footer entry previews it
  // from a written outcome (R11 or an early end) before attribution.
  const attributed = state.reportAttribution !== null
  const showDebrief = attributed || debriefOpen
  const canPreviewDebrief = state.battleOutcome !== null && !attributed

  const available = useMemo(() => availableActionIds(state), [state])

  const choose = (id: ActionId) => {
    if (blocked || titleOpen) return
    try {
      const result = applyAction(state, { id, turnIndex: state.turnIndex })
      const nextState = beginTurn(result.state).state
      const headline = headlineFor(state, nextState)
      play(headline ? 'event' : 'order')
      if (animate && nextState.reportAttribution === null) {
        setFeedback({ turn: state.turnIndex, action: actionCopy(id).name, headline })
      }
      setState(nextState)
      setLastEvents(result.events)
      setPendingAutoSave(null)
      if (nextState.reportAttribution === null) {
        const saved = saveAutoGame(nextState)
        const turn = `R${nextState.turnIndex}`
        setNotice(
          saved.ok
            ? { tone: 'ok', text: `${turn} · ${PHASE_LABEL[nextState.phase]} · 已自动保存` }
            : {
                tone: 'bad',
                text: `${turn} · 自动保存失败，退出将丢失未保存的进度。请尝试手动保存。`,
              },
        )
      } else {
        clearAutoSave()
        setNotice(null)
      }
      setError(null)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught)
      setError(`落令被拒：${message}`)
    }
  }

  const save = () => {
    const result = saveGame(state)
    setNotice(
      result.ok
        ? { tone: 'ok', text: `已保存 · ${savedAtLabel(result.savedAt)}（只存在本机）` }
        : { tone: 'bad', text: saveErrorText(result.error.code) },
    )
  }

  const load = () => {
    const result = loadGame()
    if (!result.ok) {
      setNotice({ tone: 'bad', text: loadErrorText(result.error.code) })
      return
    }
    // A save is taken from the decision phase, but `beginTurn` keeps R12
    // attribution and any older brief-phase save playable.
    setState(beginTurn(result.state).state)
    setLastEvents([])
    setPendingAutoSave(null)
    setDebriefOpen(false)
    setError(null)
    setNotice({ tone: 'ok', text: `已读取 · ${savedAtLabel(result.savedAt)}` })
  }

  const restoreAutoSave = () => {
    if (!pendingAutoSave) return
    setState(beginTurn(pendingAutoSave.state).state)
    setLastEvents([])
    setPendingAutoSave(null)
    setDebriefOpen(false)
    setError(null)
    setNotice({
      tone: 'ok',
      text: `已恢复自动存档 · R${pendingAutoSave.state.turnIndex}（${savedAtLabel(pendingAutoSave.savedAt)}）`,
    })
  }

  const executeRestart = () => {
    // T7 §7: reset deletes the save and rebuilds the initial state.
    clearSave()
    clearAutoSave()
    setState(createStartedState())
    setLastEvents([])
    setPendingAutoSave(null)
    setConfirmRestartOpen(false)
    setDebriefOpen(false)
    setError(null)
    setNotice({ tone: 'ok', text: '已重新开始 · 本机存档已清除' })
  }

  const requestRestart = () => {
    if (!attributed && (state.turnIndex > 1 || hasSavedGame())) {
      setConfirmRestartOpen(true)
      return
    }
    executeRestart()
  }

  return (
    <main
      className="app-shell"
      onClickCapture={(event) => {
        const button = (event.target as Element).closest('button, summary')
        if (!button || button.closest('.act, .turn-curtain')) return
        play(
          button.matches(
            '[role="tab"], [data-testid="onboarding-next"], [data-testid="title-start"], [data-testid="title-continue"]',
          )
            ? 'page'
            : 'click',
        )
      }}
    >
      <div className="stage-wrap">
        <div
          ref={stage}
          className={titleOpen ? 'stage stage-title' : 'stage'}
          style={{ '--stage-scale': stageScale } as CSSProperties}
        >
          <div className="frame" aria-hidden="true" />
          {titleOpen ? (
            <TitleScreen
              onStart={() => {
                setTitleOpen(false)
                setOnboardingOpen(!hasSeenOnboarding())
              }}
              onContinue={
                pendingAutoSave || hasManualResume
                  ? () => {
                      setTitleOpen(false)
                      if (pendingAutoSave) restoreAutoSave()
                      else load()
                    }
                  : undefined
              }
              onRules={() => setOnboardingOpen(true)}
              onSettings={() => setSettingsOpen(true)}
              onExit={'desktop' in window ? () => window.close() : undefined}
            />
          ) : (
            <div className={showDebrief ? 'page debrief-host' : 'page'}>
              {showDebrief ? (
                <DebriefPage
                  state={state}
                  onRestart={executeRestart}
                  onBack={attributed ? undefined : () => setDebriefOpen(false)}
                />
              ) : (
                <>
                  <Masthead state={state} />

                  <div className="body">
                    <section className="col-left">
                      <ZoneMap state={state} />
                      <ResourcePanel state={state} lastEvents={lastEvents} />
                      <DispatchLog state={state} />
                    </section>

                    <aside className="col-right">
                      <ActionPanel
                        state={state}
                        available={available}
                        error={error}
                        hotkeysDisabled={blocked}
                        onChoose={choose}
                        onRestart={executeRestart}
                      />
                      <CampTierPanel state={state} />
                      <QuoteCard turn={state.turnIndex} />
                      <LockedPanel state={state} available={available} />
                    </aside>
                  </div>

                  <footer className="sheet-footer">
                    <span className="foot-left">纸墨舆图 · 井陉之战</span>
                    <span
                      className={`foot-note ${notice?.tone ?? ''}`}
                      data-testid="save-status"
                      data-tone={notice?.tone ?? 'none'}
                      role={notice?.tone === 'bad' ? 'alert' : 'status'}
                      aria-live={notice === null ? 'off' : 'polite'}
                    >
                      {notice?.text ??
                        `R${state.turnIndex} · ${PHASE_LABEL[state.phase]} · 每回合自动保存`}
                    </span>
                    {pendingAutoSave !== null && (
                      <button
                        className="debrief-btn"
                        type="button"
                        data-testid="restore-autosave"
                        onClick={restoreAutoSave}
                      >
                        恢复上次进度 (R{pendingAutoSave.state.turnIndex})
                      </button>
                    )}
                    {canPreviewDebrief && (
                      <button
                        className="debrief-btn"
                        type="button"
                        data-testid="open-debrief"
                        onClick={() => setDebriefOpen(true)}
                      >
                        阅复盘 · 待归因
                      </button>
                    )}
                    <span className="foot-actions">
                      <button
                        className="foot-btn"
                        type="button"
                        data-testid="settings-open"
                        onClick={() => setSettingsOpen(true)}
                      >
                        设置
                      </button>
                      <button
                        className="foot-btn"
                        type="button"
                        data-testid="onboarding-open"
                        onClick={() => setOnboardingOpen(true)}
                      >
                        规则速览
                      </button>
                      <button
                        className="foot-btn"
                        type="button"
                        data-testid="save-button"
                        aria-label="保存当前局面到本机"
                        onClick={save}
                      >
                        保存
                      </button>
                      <button
                        className="foot-btn"
                        type="button"
                        data-testid="load-button"
                        aria-label="从本机读取存档"
                        onClick={load}
                      >
                        读取
                      </button>
                      <button
                        className="restart-btn"
                        type="button"
                        data-testid="restart-button"
                        onClick={requestRestart}
                      >
                        重新开始
                      </button>
                    </span>
                  </footer>
                </>
              )}
            </div>
          )}
          {feedback && <TurnFeedback entry={feedback} onDone={dismissFeedback} />}
          {settingsOpen && (
            <SettingsDialog
              settings={settings}
              onChange={(next) => {
                setSettings(next)
                saveSettings(next)
              }}
              onClose={closeSettings}
            />
          )}
          <ConfirmDialog
            open={confirmRestartOpen}
            title="确认重新开始？"
            message="重新开始会清空当前战局进度，并一并清除本机保存的存档与自动存档。"
            confirmLabel="确认重开"
            cancelLabel="继续本局"
            onConfirm={executeRestart}
            onCancel={() => setConfirmRestartOpen(false)}
          />
          <OnboardingModal open={onboardingOpen} onClose={closeRules} />
        </div>
      </div>
    </main>
  )
}
