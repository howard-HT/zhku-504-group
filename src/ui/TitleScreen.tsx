import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { GameSettings } from './gameSettings'
import { TitleLandscape } from './TitleLandscape'
import '../styles/title-screen.css'

interface TitleScreenProps {
  readonly onStart: () => void
  readonly onContinue?: () => void
  readonly onRules: () => void
  readonly onSettings: () => void
  readonly onExit?: () => void
}

export function TitleScreen({
  onStart,
  onContinue,
  onRules,
  onSettings,
  onExit,
}: TitleScreenProps) {
  const [historyOpen, setHistoryOpen] = useState(false)
  return (
    <section className="title-screen" aria-labelledby="game-title" data-testid="title-screen">
      <TitleLandscape />
      <div className="title-contents">
        <p className="title-prologue">汉三年十月</p>
        <h1 id="game-title">
          背水之前
          <span className="title-chop" aria-hidden="true">
            淮阴
            <br />
            侯印
          </span>
        </h1>
        <p className="title-battle">
          井陉之战<span aria-hidden="true">◆</span>十二回合兵棋推演
        </p>
        <nav className="title-menu" aria-label="主菜单">
          <div className="title-play">
            {onContinue && (
              <button type="button" data-testid="title-continue" onClick={onContinue}>
                继续推演
              </button>
            )}
            <button type="button" data-testid="title-start" onClick={onStart}>
              开始推演
            </button>
          </div>
          <div className="title-links">
            <button type="button" data-testid="title-history" onClick={() => setHistoryOpen(true)}>
              历史背景
            </button>
            <button type="button" data-testid="title-rules" onClick={onRules}>
              推演规则
            </button>
            <button type="button" data-testid="title-settings" onClick={onSettings}>
              游戏设置
            </button>
            {onExit && (
              <button type="button" data-testid="title-exit" onClick={onExit}>
                退出游戏
              </button>
            )}
          </div>
        </nav>
      </div>
      {historyOpen && (
        <PaperDialog name="history" heading="历史背景" onClose={() => setHistoryOpen(false)}>
          <article className="title-history-copy">
            <blockquote>“车不得方轨，骑不得成列。”</blockquote>
            <p>
              井陉道狭窄，车马难以并行。韩信率汉军向赵地进发，赵王与陈馀已在井陉口聚兵，号称二十万。
            </p>
            <p>
              《史记》记载，汉军背水列阵，赵军望见大笑。待赵军出营争夺汉军鼓旗，汉军轻骑入营，拔去赵旗，立起赤帜。赵军回望营垒，阵脚大乱。
            </p>
            <p className="title-source">据《史记》卷九十二《淮阴侯列传》</p>
            <p>
              本作把这段战事编排为十二回合。你将从背水列阵之前开始决策，看看哪些选择会改变结局。
            </p>
          </article>
        </PaperDialog>
      )}
    </section>
  )
}

interface PaperDialogProps {
  name: 'history' | 'settings'
  heading: string
  children: ReactNode
  onClose: () => void
}

function PaperDialog({ name, heading, children, onClose }: PaperDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const previous = document.activeElement
    // Native dialogs trap keyboard focus. DOM test environments lack showModal.
    if (dialog.showModal) dialog.showModal()
    else dialog.open = true
    return () => {
      dialog.close?.()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="title-dialog"
      data-testid={name + '-dialog'}
      aria-labelledby={name + '-title'}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 id={name + '-title'}>{heading}</h2>
      {children}
      <button className="title-dismiss" type="button" onClick={onClose}>
        {name === 'history' ? '返回主菜单' : '完成'}
      </button>
    </dialog>
  )
}

const options = [
  ['music', '环境音', '背景风声与流水声'],
  ['effects', '操作音效', '点击、落令与战报提示音'],
  ['motion', '动态效果', '云雾、盖章与回合过渡'],
] as const

interface SettingsProps {
  settings: GameSettings
  onChange: (s: GameSettings) => void
  onClose: () => void
}

export function SettingsDialog({ settings, onChange, onClose }: SettingsProps) {
  return (
    <PaperDialog name="settings" heading="游戏设置" onClose={onClose}>
      <button
        className="title-option"
        type="button"
        data-testid="setting-soundtrack"
        role="switch"
        aria-label="背景配乐"
        aria-checked={settings.soundtrack}
        onClick={() => onChange({ ...settings, soundtrack: !settings.soundtrack })}
      >
        <span>
          背景配乐<small>《井陉暮云》 · 拨弦、箫与鼓</small>
        </span>
        <span aria-hidden="true">{settings.soundtrack ? '开' : '关'}</span>
      </button>
      <label className="score-level">
        配乐音量
        <input
          type="range"
          min="0"
          max="100"
          aria-label="配乐音量"
          value={settings.volume}
          disabled={!settings.soundtrack}
          onChange={(event) => onChange({ ...settings, volume: event.currentTarget.valueAsNumber })}
        />
        <span>{settings.volume}%</span>
      </label>
      {options.map(([key, label, note]) => (
        <button
          className="title-option"
          type="button"
          key={key}
          data-testid={'setting-' + key}
          role="switch"
          aria-label={label}
          aria-checked={settings[key]}
          aria-describedby={'setting-hint-' + key}
          onClick={() => onChange({ ...settings, [key]: !settings[key] })}
        >
          <span>
            {label}
            <small id={'setting-hint-' + key}>{note}</small>
          </span>
          <span aria-hidden="true">{settings[key] ? '开' : '关'}</span>
        </button>
      ))}
    </PaperDialog>
  )
}
