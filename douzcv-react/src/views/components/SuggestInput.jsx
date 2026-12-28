import React, { useId, useState } from 'react'
import { normalizeText } from '../../controllers/jobMatchController'

const MAX_SHOWN = 7

/**
 * Champ libre avec des propositions (métier, ville, diplôme, langue), au style de l'application.
 * `onChange` reçoit { target: { name, value } }, que la personne écrive ou choisisse.
 */
export default function SuggestInput({ options, value = '', onChange, ...props }) {
  const listId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const typed = normalizeText(value)
  const starts = (option) => normalizeText(option).startsWith(typed)
  const found = options.filter((option) => option !== value && normalizeText(option).includes(typed))
    .sort((a, b) => starts(b) - starts(a)).slice(0, MAX_SHOWN)
  const isShown = isOpen && found.length > 0

  const pick = (option) => {
    onChange({ target: { name: props.name, value: option } })
    setIsOpen(false)
  }
  const onKeyDown = (event) => {
    if (event.key === 'Escape') setIsOpen(false)
    else if (event.key === 'Enter' && isShown && found[active]) { event.preventDefault(); pick(found[active]) }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setIsOpen(true)
      setActive((current) => (current + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1))
    }
  }

  return (
    <div className="suggest">
      <input
        {...props}
        type="text"
        className="input-field"
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isShown}
        aria-controls={listId}
        aria-activedescendant={isShown && found[active] ? `${listId}-${active}` : undefined}
        onChange={(event) => { onChange(event); setIsOpen(true); setActive(-1) }}
        onFocus={() => { setIsOpen(true); setActive(-1) }}
        onBlur={() => setIsOpen(false)}
        onKeyDown={onKeyDown}
      />
      {isShown && (
        <ul id={listId} className="suggest-list" role="listbox">
          {found.map((option, index) => (
            // Le champ garde le curseur : sans cela, la liste se fermerait avant le clic.
            <li key={option} id={`${listId}-${index}`} role="option" aria-selected={index === active} onPointerDown={(event) => event.preventDefault()} onClick={() => pick(option)}>{option}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
