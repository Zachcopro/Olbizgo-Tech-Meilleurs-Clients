export interface NormalizedClient {
  canonicalKey: string
  clientName: string
  clientCode: string | null
  rawLabel: string
}

const PREFIXED_CLIENT_PATTERN = /^\s*([A-Za-z0-9_]+)\s+-\s+(.+?)\s*$/

export function normalizeClientLabel(rawLabel: string): NormalizedClient {
  const trimmed = (rawLabel ?? '').trim()
  if (!trimmed) {
    return {
      canonicalKey: '<INCONNU>',
      clientName: '<Inconnu>',
      clientCode: null,
      rawLabel: '',
    }
  }

  const match = PREFIXED_CLIENT_PATTERN.exec(trimmed)
  const clientCode = match ? match[1] : null
  const extractedName = match ? match[2].trim() : trimmed
  const canonicalKey = extractedName.replace(/\s+/g, ' ').toUpperCase()

  return {
    canonicalKey,
    clientName: extractedName,
    clientCode,
    rawLabel: trimmed,
  }
}
