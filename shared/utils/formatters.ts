const integerFr = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
})

const oneDecimalFr = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const shortDateFr = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const shortDateTimeFr = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

export function formatNumberFr(value: number): string {
  return integerFr.format(Math.round(value || 0))
}

export function formatCurrencyFCFA(amount: number): string {
  return `${integerFr.format(Math.round(amount || 0))} FCFA`
}

export function formatCompactFCFA(amount: number): string {
  const abs = Math.abs(amount || 0)
  if (abs >= 1_000_000_000) {
    return `${oneDecimalFr.format(amount / 1_000_000_000)} Md FCFA`
  }
  if (abs >= 1_000_000) {
    return `${oneDecimalFr.format(amount / 1_000_000)} M FCFA`
  }
  return formatCurrencyFCFA(amount)
}

export function formatDateFr(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return shortDateFr.format(utc)
}

export function formatDateTimeFr(timestamp: string): string {
  if (!timestamp) return '—'
  const normalized = timestamp.trim().replace(' ', 'T')
  const withZone = normalized.endsWith('Z') ? normalized : `${normalized}Z`
  const parsed = new Date(withZone)
  if (Number.isNaN(parsed.getTime())) return timestamp
  return shortDateTimeFr.format(parsed)
}

export function formatDateRangeFr(startDate: string, endDate: string): string {
  if (startDate === endDate) {
    return formatDateFr(startDate)
  }
  return `${formatDateFr(startDate)} → ${formatDateFr(endDate)}`
}

export function formatPercent(value: number): string {
  return `${oneDecimalFr.format(Number.isFinite(value) ? value : 0)} %`
}
