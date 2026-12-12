/**
 * 原文卡：T3/T9 引文与注释。注固定〔史实〕〔推断〕〔推演〕前缀，异文不合并。
 */
import { parseLayeredNote } from './debriefCopy'
import { turnCopyOf } from './turnCopy'

interface QuoteCardProps {
  readonly turn: number
}

export function QuoteCard({ turn }: QuoteCardProps) {
  const { quote, enemyResponse } = turnCopyOf(turn)
  const layers = parseLayeredNote(quote.note)

  return (
    <section className="quote-card" data-testid="quote-card">
      <div className="q-head">
        <span className="q-tag">引</span>
        <span className="q-src">{quote.source}</span>
        <details key={turn} className="q-more" name="battle-notes">
          <summary>{enemyResponse ? '赵军反应与注解' : '查看注解'}</summary>
          <div className="q-layers">
            {enemyResponse !== undefined && (
              <p className="q-enemy" data-testid="enemy-response">
                <span className="q-enemy-tag">赵军</span>
                {enemyResponse}
              </p>
            )}
            {layers.map((layer, index) => (
              <p className="q-layer" key={`${turn}-${index}`}>
                <span className={`q-layer-tag ${layer.tag ?? 'none'}`}>
                  {layer.tag === null ? '注' : `〔${layer.tag}〕`}
                </span>
                {layer.text}
              </p>
            ))}
          </div>
        </details>
      </div>
      <blockquote>{quote.text}</blockquote>
    </section>
  )
}
