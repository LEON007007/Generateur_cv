import React, { Suspense, lazy, useEffect, useState } from 'react'
import 'react-quill-new/dist/quill.snow.css'
import './RichTextEditor.css'

// L'éditeur de texte pèse lourd : il n'arrive que sur la page qui s'en sert.
const ReactQuill = lazy(() => import('react-quill-new'))

const modules = {
  toolbar: [
    ['bold', 'italic', 'underline'],
    [{ 'list': 'bullet' }, { 'list': 'ordered' }],
    ['link'],
    [{ 'align': [] }],
    [{ 'color': [] }],
    ['clean'] // remove formatting button
  ],
}

const formats = [
  'bold', 'italic', 'underline',
  'list',
  'link',
  'align',
  'color'
]

export default function RichTextEditor({ value, onChange, placeholder }) {
  const [editorValue, setEditorValue] = useState(value || '')

  useEffect(() => {
    const nextValue = value || ''
    setEditorValue((currentValue) => currentValue === nextValue ? currentValue : nextValue)
  }, [value])

  const handleChange = (content, delta, source, editor) => {
    // Prevent saving empty paragraphs when the user clears the editor
    const text = editor.getText().trim()
    const nextValue = !text && content.includes('<p><br></p>') ? '' : content
    setEditorValue(nextValue)

    if (!text && content.includes('<p><br></p>')) {
      onChange('')
    } else {
      onChange(content)
    }
  }

  return (
    <div className="rich-text-container">
      <Suspense fallback={<div className="rich-text-loading" />}>
        <ReactQuill
          theme="snow"
          value={editorValue}
          onChange={handleChange}
          modules={modules}
          formats={formats}
          placeholder={placeholder}
        />
      </Suspense>
    </div>
  )
}
