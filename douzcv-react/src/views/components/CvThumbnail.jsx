import React, { useEffect, useRef, useState } from 'react'
import CVPreview from './CVPreview'

// Miniature : la page A4 (794 px) est réduite à la largeur exacte de la carte.
export default function CvThumbnail({ cv }) {
  const frameRef = useRef(null)
  const [scale, setScale] = useState(0.3)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return undefined
    const update = () => setScale(frame.clientWidth / 794 || 0.3)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={frameRef} className="mycv-thumb-frame" aria-hidden="true">
      <div className="mycv-thumb-inner" style={{ transform: `scale(${scale})` }}>
        <CVPreview cv={cv} chrome={false} showPlaceholders={false} />
      </div>
    </div>
  )
}
