import React from 'react'

export function CoverLetterEditable({
  value,
  onChange,
  multiline = false,
  inline = false,
  paragraphs = false,
  placeholder = '',
  rows = 3,
  style = {},
  className = ''
}) {
  // paragraphs : hors saisie, le texte est affiché en paragraphes avec alinéa (impossible dans un textarea).
  const [editing, setEditing] = React.useState(false)
  const shared = {
    className: [
      'cover-letter-editable',
      inline ? 'cover-letter-editable--inline' : '',
      multiline ? 'cover-letter-editable--multiline' : '',
      className
    ]
      .filter(Boolean)
      .join(' '),
    value: value ?? '',
    onChange: (e) => onChange(e.target.value),
    placeholder,
    style
  }

  if (paragraphs && !editing && value?.trim()) {
    return (
      <div
        className={`${shared.className} letter-paragraphs`}
        style={style}
        tabIndex={0}
        title="Cliquer pour modifier"
        onFocus={() => setEditing(true)}
      >
        {value.split(/\n+/).filter((line) => line.trim()).map((line, index) => <p key={index}>{line}</p>)}
      </div>
    )
  }

  if (multiline) {
    return (
      <textarea
        {...shared}
        rows={rows}
        spellCheck
        autoFocus={paragraphs && editing}
        onBlur={paragraphs ? () => setEditing(false) : undefined}
      />
    )
  }

  return <input type="text" {...shared} spellCheck />
}
