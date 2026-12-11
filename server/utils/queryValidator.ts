import type {
  PeriodPreset,
  SortField,
  TopClientsQuery,
  WalletFilter,
} from '../../shared/types/analytics'
import { PeriodValidationError } from './periodResolver'

const VALID_SORTS = new Set<SortField>(['amount', 'transactions'])
const VALID_WALLETS = new Set<WalletFilter>(['all', 'orange-money', 'mtn-momo'])

function firstString(val: unknown): string | undefined {
  if (Array.isArray(val)) return typeof val[0] === 'string' ? val[0] : undefined
  if (typeof val === 'string') return val
  if (typeof val === 'number') return String(val)
  return undefined
}

export function parseTopClientsQuery(raw: Record<string, unknown>): TopClientsQuery {
  const periodRaw = firstString(raw.period)?.trim()
  const startDate = firstString(raw.startDate)?.trim() || undefined
  const endDate = firstString(raw.endDate)?.trim() || undefined
  const search = firstString(raw.search)?.trim() || undefined
  const asOf =
    firstString(raw.asOf)?.trim()
    || process.env.REFERENCE_DATE?.trim()
    || undefined

  let limit: number | undefined
  const limitStr = firstString(raw.limit)?.trim()
  if (limitStr !== undefined && limitStr !== '') {
    const parsed = Number(limitStr)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
      throw new PeriodValidationError(
        `Paramètre "limit" invalide (${limitStr}). Entier attendu entre 1 et 500.`,
      )
    }
    limit = parsed
  }

  let offset: number | undefined
  const offsetStr = firstString(raw.offset)?.trim()
  if (offsetStr !== undefined && offsetStr !== '') {
    const parsed = Number(offsetStr)
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new PeriodValidationError(
        `Paramètre "offset" invalide (${offsetStr}). Entier positif ou nul attendu.`,
      )
    }
    offset = parsed
  }

  let sortBy: SortField | undefined
  const sortStr = firstString(raw.sortBy)?.trim()
  if (sortStr) {
    if (!VALID_SORTS.has(sortStr as SortField)) {
      throw new PeriodValidationError(
        `Paramètre "sortBy" invalide (${sortStr}). Valeurs acceptées : amount, transactions.`,
      )
    }
    sortBy = sortStr as SortField
  }

  let wallet: WalletFilter | undefined
  const walletStr = firstString(raw.wallet)?.trim()
  if (walletStr) {
    if (!VALID_WALLETS.has(walletStr as WalletFilter)) {
      throw new PeriodValidationError(
        `Paramètre "wallet" invalide (${walletStr}). Valeurs acceptées : all, orange-money, mtn-momo.`,
      )
    }
    wallet = walletStr as WalletFilter
  }

  return {
    period: (periodRaw || undefined) as PeriodPreset | undefined,
    startDate,
    endDate,
    limit,
    offset,
    sortBy,
    wallet,
    search,
    asOf,
  }
}
