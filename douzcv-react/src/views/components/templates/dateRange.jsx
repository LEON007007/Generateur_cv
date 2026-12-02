import React from 'react'

/**
 * Période d'une expérience ou d'une formation : « Janv. 2022 – Présent », ou une seule date
 * (« 2023 ») quand l'autre est vide ou identique, sans tiret orphelin.
 * Les valeurs peuvent être des éléments d'aide (placeholders de l'éditeur).
 */
export function dateRange(item) {
  const parts = [item?.startDate, item?.endDate].filter((part) => part !== '' && part != null && part !== false)
  if (parts.length === 2 && typeof parts[0] === 'string' && parts[0] === parts[1]) return parts[1]
  if (parts.length < 2) return parts[0] ?? ''
  return <>{parts[0]} – {parts[1]}</>
}
