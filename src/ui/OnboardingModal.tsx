import { useEffect, useRef, useState } from 'react'

export const ONBOARDING_STORAGE_KEY = 'beishui.onboarding.v1'

const STEPS = [
  {
    kicker: '一 · 十二回合结构',
    title: '每回合落一令，不可撤回',
    body: '本局共 12 回合：R1–R5 侦察行军与列阵，R6 判定赵军是否出营，R7–R10 接战、遣轻骑夺营与换旗，R11 决战，R12 写归因并复盘。可使用鼠标点击或键盘数字键 1 / 2 / 3 落令。',
  },
  {
    kicker: '二 · 四条件与代价线',
    title: '背水只提供不崩，不提供胜利',
    body: '历史性胜利须同时满足：情报 2/2、赵军尽出、奇兵入营夺壁、全换汉帜，且不踩粮 <15 / 气 <30 / 轻骑损 ≥50% / 放走主力四条代价线。缺粮（<20）会持续掉气，粮 0 或气 ≤15 直接败局。',
  },
  {
    kicker: '三 · R6 空壁判定与本机存档',
    title: '轻敌度单独不决定出营',
    body: 'R6 根据轻敌度、示弱、藏旗、阵型与赵营戒备综合判定空壁 / 半空 / 坚守。每回合自动保存，也可手动保存或读取。按 Esc 跳过落令动画。复盘时可导出战报。',
  },
] as const

export function hasSeenOnboarding(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'done'
  } catch {
    return true
  }
}

export function markOnboardingSeen(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done')
  } catch {
    // Ignore storage restriction
  }
}

interface OnboardingModalProps {
  readonly open: boolean
  readonly onClose: () => void
}

export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const [step, setStep] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    setStep(0)
    nextRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        markOnboardingSeen()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1

  const finish = () => {
    markOnboardingSeen()
    onClose()
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      data-testid="onboarding-modal"
    >
      <div className="modal-card onboarding-card">
        <p className="modal-kicker">
          {current.kicker}（{step + 1}/{STEPS.length}）
        </p>
        <h2 id="onboarding-title">{current.title}</h2>
        <p className="modal-body">{current.body}</p>
        <div className="modal-actions">
          {!isLast && (
            <button
              className="foot-btn"
              type="button"
              data-testid="onboarding-skip"
              onClick={finish}
            >
              跳过引导
            </button>
          )}
          {step > 0 && (
            <button className="foot-btn" type="button" onClick={() => setStep((prev) => prev - 1)}>
              上一步
            </button>
          )}
          <button
            ref={nextRef}
            className="order-btn"
            type="button"
            data-testid="onboarding-next"
            onClick={() => (isLast ? finish() : setStep((prev) => prev + 1))}
          >
            {isLast ? '完成' : '下一步'}
          </button>
        </div>
      </div>
    </div>
  )
}
