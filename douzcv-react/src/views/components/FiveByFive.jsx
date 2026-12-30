import React, { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

const STEP = 5

/** Une longue liste, 5 par 5 ; « Voir moins » revient aux 5 premières. `children` reçoit les éléments à montrer. */
export default function FiveByFive({ items, children }) {
  const [count, setCount] = useState(STEP)
  const next = Math.min(STEP, items.length - count)
  const showLess = (event) => {
    setCount(STEP)
    event.currentTarget.closest('.morning-report, .morning-card').scrollIntoView({ block: 'start' })
  }
  return (
    <>
      {children(items.slice(0, count))}
      {items.length > STEP && (
        <div className="five-more">
          {next > 0 && <button type="button" className="relief" onClick={() => setCount(count + STEP)}><span>{`Voir ${next} autre${next > 1 ? 's' : ''}`}</span> <ChevronDown size={18} aria-hidden="true" /></button>}
          {count > STEP && <button type="button" className="relief" onClick={showLess}><span>Voir moins</span> <ChevronUp size={18} aria-hidden="true" /></button>}
        </div>
      )}
    </>
  )
}
