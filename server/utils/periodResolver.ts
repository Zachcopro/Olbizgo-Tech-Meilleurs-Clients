import type { PeriodPreset, ResolvedPeriod } from '../../shared/types/analytics'

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000
const VALID_PRESETS = new Set<PeriodPreset>([
  'today',
  'yesterday',
  'last_week',
  'last_28_days',
  'custom',
])

export class PeriodValidationError extends Error {
  readonly statusCode = 400

  constructor(message: string) {
    super(message)
    this.name = 'PeriodValidationError'
  }
}

function parseIsoDateToUtcMs(isoDate: string): number | null {
  const match = ISO_DATE_REGEX.exec(isoDate)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const utcMs = Date.UTC(year, month - 1, day)
  const check = new Date(utcMs)
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) {
    return null
  }

  return utcMs
}

function formatUtcMsToIsoDate(utcMs: number): string {
  const d = new Date(utcMs)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function isValidIsoDate(value: string): boolean {
  return typeof value === 'string' && parseIsoDateToUtcMs(value.trim()) !== null
}

export function addCalendarDays(isoDate: string, deltaDays: number): string {
  const utcMs = parseIsoDateToUtcMs(isoDate.trim())
  if (utcMs === null) {
    throw new PeriodValidationError(`Date calendaire invalide : "${isoDate}". Format attendu : YYYY-MM-DD.`)
  }
  return formatUtcMsToIsoDate(utcMs + deltaDays * MS_PER_DAY)
}

export function enumerateCalendarDays(startDate: string, endDate: string): string[] {
  const startMs = parseIsoDateToUtcMs(startDate)
  const endMs = parseIsoDateToUtcMs(endDate)
  if (startMs === null || endMs === null || startMs > endMs) return []

  const days: string[] = []
  for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
    days.push(formatUtcMsToIsoDate(ms))
  }
  return days
}

export function getTodayInDouala(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Douala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)

  const year = parts.find(p => p.type === 'year')?.value
  const month = parts.find(p => p.type === 'month')?.value
  const day = parts.find(p => p.type === 'day')?.value
  return `${year}-${month}-${day}`
}

export interface ResolvePeriodInput {
  period?: string
  startDate?: string
  endDate?: string
  asOf?: string
}

export function resolvePeriod(input: ResolvePeriodInput = {}, now: Date = new Date()): ResolvedPeriod {
  const referenceDate = input.asOf?.trim() ? input.asOf.trim() : getTodayInDouala(now)
  if (!isValidIsoDate(referenceDate)) {
    throw new PeriodValidationError(
      `Date de référence "asOf" invalide : "${input.asOf}". Format attendu : YYYY-MM-DD.`,
    )
  }

  let rawPreset = input.period?.trim()
  if (!rawPreset) {
    rawPreset = input.startDate || input.endDate ? 'custom' : 'last_28_days'
  }

  if (!VALID_PRESETS.has(rawPreset as PeriodPreset)) {
    throw new PeriodValidationError(
      `Période "${rawPreset}" non reconnue. Valeurs acceptées : today, yesterday, last_week, last_28_days, custom.`,
    )
  }

  const preset = rawPreset as PeriodPreset

  if (preset === 'today') {
    return {
      preset,
      startDate: referenceDate,
      endDate: referenceDate,
      referenceDate,
      excludesToday: false,
      dayCount: 1,
    }
  }

  if (preset === 'yesterday') {
    const yesterday = addCalendarDays(referenceDate, -1)
    return {
      preset,
      startDate: yesterday,
      endDate: yesterday,
      referenceDate,
      excludesToday: true,
      dayCount: 1,
    }
  }

  if (preset === 'last_week') {
    return {
      preset,
      startDate: addCalendarDays(referenceDate, -7),
      endDate: addCalendarDays(referenceDate, -1),
      referenceDate,
      excludesToday: true,
      dayCount: 7,
    }
  }

  if (preset === 'last_28_days') {
    return {
      preset,
      startDate: addCalendarDays(referenceDate, -28),
      endDate: addCalendarDays(referenceDate, -1),
      referenceDate,
      excludesToday: true,
      dayCount: 28,
    }
  }

  const startDate = input.startDate?.trim() ?? ''
  const endDate = input.endDate?.trim() ?? ''

  if (!startDate || !endDate) {
    throw new PeriodValidationError(
      'Les paramètres "startDate" et "endDate" (YYYY-MM-DD) sont requis pour une plage personnalisée.',
    )
  }

  const startMs = parseIsoDateToUtcMs(startDate)
  const endMs = parseIsoDateToUtcMs(endDate)

  if (startMs === null) {
    throw new PeriodValidationError(`Date de début invalide : "${startDate}". Format attendu : YYYY-MM-DD.`)
  }
  if (endMs === null) {
    throw new PeriodValidationError(`Date de fin invalide : "${endDate}". Format attendu : YYYY-MM-DD.`)
  }
  if (startMs > endMs) {
    throw new PeriodValidationError(
      `La date de début (${startDate}) doit être antérieure ou égale à la date de fin (${endDate}).`,
    )
  }

  const dayCount = Math.round((endMs - startMs) / MS_PER_DAY) + 1

  return {
    preset: 'custom',
    startDate,
    endDate,
    referenceDate,
    excludesToday: endDate < referenceDate,
    dayCount,
  }
}
