import { filled } from '../controllers/docxUnits.js'

/**
 * HTML de l'éditeur → blocs { kind: 'paragraph' | 'bullet' | 'number', list, runs: [{ text, bold, italics, underline, strike }] }.
 * Les entités (&rsquo;, &nbsp;…) sont décodées par le navigateur.
 */
export function htmlToBlocks(html) {
  if (!filled(html)) return []
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const blocks = []
  let current = null
  let listCount = 0

  const flush = () => {
    if (current && current.runs.some((run) => run.text.trim())) {
      current.runs[0].text = current.runs[0].text.replace(/^\s+/, '')
      const last = current.runs[current.runs.length - 1]
      last.text = last.text.replace(/\s+$/, '')
      blocks.push(current)
    }
    current = null
  }
  const open = (kind = 'paragraph', list = 0) => { flush(); current = { kind, list, runs: [] } }
  const inItem = () => current && current.kind !== 'paragraph'

  const walk = (node, style, list) => {
    if (node.nodeType === 3) {
      const text = node.nodeValue.replace(/\s+/g, ' ')
      if (!text.trim() && !current) return
      if (!current) open()
      current.runs.push({ text, ...style })
      return
    }
    if (node.nodeType !== 1) return
    const tag = node.tagName.toLowerCase()
    if (tag === 'br') { if (current) current.runs.push({ text: '', break: true }); return }

    const nextStyle = {
      ...style,
      ...(tag === 'strong' || tag === 'b' || /^h[1-6]$/.test(tag) ? { bold: true } : {}),
      ...(tag === 'em' || tag === 'i' ? { italics: true } : {}),
      ...(tag === 'u' ? { underline: {} } : {}),
      ...(tag === 's' ? { strike: true } : {})
    }

    if (tag === 'ul' || tag === 'ol') {
      flush()
      listCount += 1
      const nextList = { ordered: tag === 'ol', id: listCount }
      node.childNodes.forEach((child) => walk(child, nextStyle, nextList))
      flush()
      return
    }
    if (tag === 'li') {
      open(list?.ordered ? 'number' : 'bullet', list?.id || 0)
      // Une sous-liste éventuelle devient des puces à la suite.
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      flush()
      return
    }
    if (/^(p|div|h[1-6]|blockquote)$/.test(tag)) {
      // Un paragraphe à l'intérieur d'un élément de liste reste dans cet élément.
      if (!(inItem() && tag === 'p')) open()
      node.childNodes.forEach((child) => walk(child, nextStyle, list))
      if (!inItem()) flush()
      return
    }
    node.childNodes.forEach((child) => walk(child, nextStyle, list))
  }

  doc.body.firstChild.childNodes.forEach((child) => walk(child, {}, null))
  flush()
  return blocks
}
