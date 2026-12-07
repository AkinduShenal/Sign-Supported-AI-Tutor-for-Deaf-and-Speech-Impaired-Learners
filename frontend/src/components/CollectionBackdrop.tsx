import { useState } from 'react'
import './CollectionBackdrop.css'

const pauseKey = 'collection.background.paused'
const mathSymbols = ['+', '−', '×', '÷', '=', '½', '√16', '90°', 'x²']

export function CollectionBackdrop() {
  const [paused, setPaused] = useState(() => {
    try { return sessionStorage.getItem(pauseKey) === 'true' }
    catch { return false }
  })

  function togglePaused() {
    const next = !paused
    setPaused(next)
    try { sessionStorage.setItem(pauseKey, String(next)) }
    catch { /* The control still works for this screen if storage is blocked. */ }
  }

  return <>
    <div className="collection-backdrop" data-paused={paused} aria-hidden="true">
      <div className="collection-backdrop__row collection-backdrop__row--top">
        <span className="collection-backdrop__tile collection-backdrop__caption" />
        <span className="collection-backdrop__tile collection-backdrop__equation">3x + 2 = 17</span>
        <span className="collection-backdrop__tile collection-backdrop__graph" />
        <span className="collection-backdrop__tile collection-backdrop__triangle" />
        <span className="collection-backdrop__tile collection-backdrop__emblem">
          <img src="/connected-learning-emblem.png" alt="" />
        </span>
      </div>
      <div className="collection-backdrop__row collection-backdrop__row--bottom">
        {mathSymbols.map(symbol => <span className="collection-backdrop__tile" key={symbol}>{symbol}</span>)}
      </div>
    </div>
    <button type="button" className="collection-motion" onClick={togglePaused}>
      {paused ? 'Resume background animation' : 'Pause background animation'}
    </button>
  </>
}
