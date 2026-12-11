import type {
  ClientDetailResponse,
  ClientRankingItem,
  ClientTransactionRecord,
  DailyPoint,
  HealthResponse,
  LabelBreakdown,
  TopClientsQuery,
  TopClientsResponse,
  WalletFilter,
} from '../../shared/types/analytics'
import { normalizeClientLabel } from './clientNormalizer'
import { parseCsvRows } from './csvParser'
import { enumerateCalendarDays, isValidIsoDate, resolvePeriod } from './periodResolver'

type WalletCode = 0 | 1 | 2 // 0: orange-money, 1: mtn-momo, 2: other

export interface CanonicalClientMeta {
  id: number
  clientKey: string
  clientName: string
  clientCode: string | null
}

export interface DayBucket {
  clientId: number
  rawLabelId: number
  walletCode: WalletCode
  successAmount: number
  successCount: number
  failedCount: number
  lastSuccessAt: string
}

export interface CompactSuccessTx {
  id: string
  date: string
  createdOn: string
  amount: number
  walletCode: WalletCode
  phone: string
  rawLabelId: number
  processorTxId: string
}

export interface AnalyticsSnapshot {
  version: 1
  csvFile: string
  totalRows: number
  successRows: number
  datasetMinDate: string
  datasetMaxDate: string
  parseDurationMs: number
  clients: CanonicalClientMeta[]
  rawLabels: string[]
  days: Array<[string, DayBucket[]]>
  clientTxs: Array<[number, CompactSuccessTx[]]>
}

function encodeWallet(wallet: string): WalletCode {
  if (wallet === 'orange-money') return 0
  if (wallet === 'mtn-momo') return 1
  return 2
}

function decodeWallet(code: WalletCode): string {
  if (code === 0) return 'orange-money'
  if (code === 1) return 'mtn-momo'
  return 'other'
}

function matchesWalletFilter(code: WalletCode, filter: WalletFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'orange-money') return code === 0
  if (filter === 'mtn-momo') return code === 1
  return true
}

function escapeCsvCell(value: string | number | null): string {
  const str = value === null || value === undefined ? '' : String(value)
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

interface MutableClientAgg {
  clientId: number
  totalAmount: number
  transactionCount: number
  failedCount: number
  lastTransactionAt: string
  orangeAmount: number
  orangeCount: number
  mtnAmount: number
  mtnCount: number
  byRawLabel: Map<number, { amount: number; transactions: number }>
}

export class AnalyticsIndex {
  private readonly csvFile: string
  private readonly totalRows: number
  private readonly successRows: number
  private readonly datasetMinDate: string
  private readonly datasetMaxDate: string
  private readonly parseDurationMs: number
  private readonly clients: CanonicalClientMeta[]
  private readonly clientKeyToId: Map<string, number>
  private readonly rawLabels: string[]
  private readonly dayMap: Map<string, DayBucket[]>
  private readonly sortedDays: string[]
  private readonly clientTxs: Map<number, CompactSuccessTx[]>

  constructor(snapshot: AnalyticsSnapshot) {
    this.csvFile = snapshot.csvFile
    this.totalRows = snapshot.totalRows
    this.successRows = snapshot.successRows
    this.datasetMinDate = snapshot.datasetMinDate
    this.datasetMaxDate = snapshot.datasetMaxDate
    this.parseDurationMs = snapshot.parseDurationMs
    this.clients = snapshot.clients
    this.rawLabels = snapshot.rawLabels
    this.clientKeyToId = new Map(snapshot.clients.map(c => [c.clientKey, c.id]))
    this.dayMap = new Map(snapshot.days)
    this.sortedDays = snapshot.days.map(([d]) => d).sort()
    this.clientTxs = new Map(snapshot.clientTxs)
  }

  toSnapshot(): AnalyticsSnapshot {
    return {
      version: 1,
      csvFile: this.csvFile,
      totalRows: this.totalRows,
      successRows: this.successRows,
      datasetMinDate: this.datasetMinDate,
      datasetMaxDate: this.datasetMaxDate,
      parseDurationMs: this.parseDurationMs,
      clients: this.clients,
      rawLabels: this.rawLabels,
      days: [...this.dayMap.entries()],
      clientTxs: [...this.clientTxs.entries()],
    }
  }

  getHealth(): HealthResponse {
    return {
      status: 'ok',
      csvFile: this.csvFile,
      totalRows: this.totalRows,
      successRows: this.successRows,
      distinctClients: this.clients.length,
      datasetMinDate: this.datasetMinDate,
      datasetMaxDate: this.datasetMaxDate,
      parseDurationMs: this.parseDurationMs,
    }
  }

  private aggregateRange(startDate: string, endDate: string, walletFilter: WalletFilter) {
    const clientAggs = new Map<number, MutableClientAgg>()
    const dailyTotals = new Map<string, { amount: number; transactions: number }>()

    let totalAmount = 0
    let totalTransactions = 0
    let orangeAmount = 0
    let orangeCount = 0
    let mtnAmount = 0
    let mtnCount = 0

    for (const day of this.sortedDays) {
      if (day < startDate) continue
      if (day > endDate) break

      const buckets = this.dayMap.get(day)
      if (!buckets) continue

      let dayAmount = 0
      let dayTx = 0

      for (let i = 0; i < buckets.length; i++) {
        const b = buckets[i]
        if (!matchesWalletFilter(b.walletCode, walletFilter)) continue

        let agg = clientAggs.get(b.clientId)
        if (!agg) {
          agg = {
            clientId: b.clientId,
            totalAmount: 0,
            transactionCount: 0,
            failedCount: 0,
            lastTransactionAt: '',
            orangeAmount: 0,
            orangeCount: 0,
            mtnAmount: 0,
            mtnCount: 0,
            byRawLabel: new Map(),
          }
          clientAggs.set(b.clientId, agg)
        }

        agg.failedCount += b.failedCount

        if (b.successCount > 0) {
          agg.totalAmount += b.successAmount
          agg.transactionCount += b.successCount
          if (b.lastSuccessAt > agg.lastTransactionAt) {
            agg.lastTransactionAt = b.lastSuccessAt
          }

          if (b.walletCode === 0) {
            agg.orangeAmount += b.successAmount
            agg.orangeCount += b.successCount
            orangeAmount += b.successAmount
            orangeCount += b.successCount
          } else if (b.walletCode === 1) {
            agg.mtnAmount += b.successAmount
            agg.mtnCount += b.successCount
            mtnAmount += b.successAmount
            mtnCount += b.successCount
          }

          const prevLabel = agg.byRawLabel.get(b.rawLabelId)
          if (prevLabel) {
            prevLabel.amount += b.successAmount
            prevLabel.transactions += b.successCount
          } else {
            agg.byRawLabel.set(b.rawLabelId, {
              amount: b.successAmount,
              transactions: b.successCount,
            })
          }

          totalAmount += b.successAmount
          totalTransactions += b.successCount
          dayAmount += b.successAmount
          dayTx += b.successCount
        }
      }

      if (dayTx > 0) {
        dailyTotals.set(day, { amount: dayAmount, transactions: dayTx })
      }
    }

    const seriesStart =
      enumerateCalendarDays(startDate, endDate).length <= 731
        ? startDate
        : (this.datasetMinDate && startDate < this.datasetMinDate ? this.datasetMinDate : startDate)
    const seriesEnd =
      enumerateCalendarDays(startDate, endDate).length <= 731
        ? endDate
        : (this.datasetMaxDate && endDate > this.datasetMaxDate ? this.datasetMaxDate : endDate)

    const calendarDays =
      seriesStart <= seriesEnd ? enumerateCalendarDays(seriesStart, seriesEnd) : [startDate]
    const dailySeries: DailyPoint[] = calendarDays.map((date) => {
      const point = dailyTotals.get(date)
      return {
        date,
        amount: point?.amount ?? 0,
        transactions: point?.transactions ?? 0,
      }
    })

    const activeAggs: MutableClientAgg[] = []
    for (const agg of clientAggs.values()) {
      if (agg.transactionCount > 0) {
        activeAggs.push(agg)
      }
    }

    return {
      activeAggs,
      totalAmount,
      totalTransactions,
      orangeAmount,
      orangeCount,
      mtnAmount,
      mtnCount,
      dailySeries,
    }
  }

  private buildRankedClients(
    activeAggs: MutableClientAgg[],
    periodTotalAmount: number,
    sortBy: 'amount' | 'transactions',
  ): ClientRankingItem[] {
    const items: ClientRankingItem[] = activeAggs.map((agg) => {
      const meta = this.clients[agg.clientId]
      const labelBreakdown: LabelBreakdown[] = []
      const rawLabels: string[] = []

      for (const [rawLabelId, stats] of agg.byRawLabel.entries()) {
        const label = this.rawLabels[rawLabelId]
        rawLabels.push(label)
        labelBreakdown.push({
          label,
          amount: stats.amount,
          transactions: stats.transactions,
        })
      }

      labelBreakdown.sort(
        (a, b) =>
          b.amount - a.amount
          || b.transactions - a.transactions
          || a.label.localeCompare(b.label),
      )

      const attempts = agg.transactionCount + agg.failedCount
      const successRate = attempts > 0 ? Number(((agg.transactionCount / attempts) * 100).toFixed(2)) : 100
      const sharePercent =
        periodTotalAmount > 0
          ? Number(((agg.totalAmount / periodTotalAmount) * 100).toFixed(2))
          : 0

      return {
        rank: 0,
        clientKey: meta.clientKey,
        clientName: meta.clientName,
        clientCode: meta.clientCode,
        rawLabels: labelBreakdown.map(l => l.label),
        labelBreakdown,
        totalAmount: agg.totalAmount,
        transactionCount: agg.transactionCount,
        averageAmount: Math.round(agg.totalAmount / agg.transactionCount),
        sharePercent,
        failedCount: agg.failedCount,
        successRate,
        lastTransactionAt: agg.lastTransactionAt,
        wallets: {
          orangeMoney: { amount: agg.orangeAmount, transactions: agg.orangeCount },
          mtnMomo: { amount: agg.mtnAmount, transactions: agg.mtnCount },
        },
      }
    })

    items.sort((a, b) => {
      if (sortBy === 'transactions') {
        return (
          b.transactionCount - a.transactionCount
          || b.totalAmount - a.totalAmount
          || a.clientName.localeCompare(b.clientName)
        )
      }
      return (
        b.totalAmount - a.totalAmount
        || b.transactionCount - a.transactionCount
        || a.clientName.localeCompare(b.clientName)
      )
    })

    for (let i = 0; i < items.length; i++) {
      items[i].rank = i + 1
    }

    return items
  }

  queryTopClients(query: TopClientsQuery = {}, now: Date = new Date()): TopClientsResponse {
    const period = resolvePeriod(
      {
        period: query.period,
        startDate: query.startDate,
        endDate: query.endDate,
        asOf: query.asOf,
      },
      now,
    )

    const walletFilter: WalletFilter = query.wallet ?? 'all'
    const sortBy = query.sortBy ?? 'amount'
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 500)
    const offset = Math.max(query.offset ?? 0, 0)
    const searchNeedle = query.search?.trim().toUpperCase() ?? ''

    const aggResult = this.aggregateRange(period.startDate, period.endDate, walletFilter)
    const rankedAll = this.buildRankedClients(
      aggResult.activeAggs,
      aggResult.totalAmount,
      sortBy,
    )

    const filtered = searchNeedle
      ? rankedAll.filter(
          client =>
            client.clientKey.includes(searchNeedle)
            || client.clientName.toUpperCase().includes(searchNeedle)
            || (client.clientCode && client.clientCode.toUpperCase().includes(searchNeedle))
            || client.rawLabels.some(l => l.toUpperCase().includes(searchNeedle)),
        )
      : rankedAll

    const pagedClients = filtered.slice(offset, offset + limit)

    return {
      period,
      dataset: {
        minDate: this.datasetMinDate,
        maxDate: this.datasetMaxDate,
      },
      summary: {
        totalAmount: aggResult.totalAmount,
        totalTransactions: aggResult.totalTransactions,
        activeClients: rankedAll.length,
        averageAmount:
          aggResult.totalTransactions > 0
            ? Math.round(aggResult.totalAmount / aggResult.totalTransactions)
            : 0,
        wallets: {
          orangeMoney: { amount: aggResult.orangeAmount, transactions: aggResult.orangeCount },
          mtnMomo: { amount: aggResult.mtnAmount, transactions: aggResult.mtnCount },
        },
        dailySeries: aggResult.dailySeries,
      },
      pagination: {
        limit,
        offset,
        total: filtered.length,
      },
      clients: pagedClients,
    }
  }

  queryClientDetail(
    rawClientKey: string,
    query: TopClientsQuery = {},
    now: Date = new Date(),
  ): ClientDetailResponse | null {
    const normalizedInput = normalizeClientLabel(rawClientKey)
    const lookupKey = this.clientKeyToId.has(rawClientKey.trim().toUpperCase())
      ? rawClientKey.trim().toUpperCase()
      : normalizedInput.canonicalKey

    const clientId = this.clientKeyToId.get(lookupKey)
    if (clientId === undefined) return null

    const period = resolvePeriod(
      {
        period: query.period,
        startDate: query.startDate,
        endDate: query.endDate,
        asOf: query.asOf,
      },
      now,
    )
    const walletFilter: WalletFilter = query.wallet ?? 'all'
    const sortBy = query.sortBy ?? 'amount'

    const aggResult = this.aggregateRange(period.startDate, period.endDate, walletFilter)
    const rankedAll = this.buildRankedClients(
      aggResult.activeAggs,
      aggResult.totalAmount,
      sortBy,
    )

    const meta = this.clients[clientId]
    const existingItem = rankedAll.find(c => c.clientKey === meta.clientKey)

    const clientItem: ClientRankingItem = existingItem ?? {
      rank: 0,
      clientKey: meta.clientKey,
      clientName: meta.clientName,
      clientCode: meta.clientCode,
      rawLabels: [meta.clientCode ? `${meta.clientCode} - ${meta.clientName}` : meta.clientName],
      labelBreakdown: [],
      totalAmount: 0,
      transactionCount: 0,
      averageAmount: 0,
      sharePercent: 0,
      failedCount: 0,
      successRate: 100,
      lastTransactionAt: '',
      wallets: {
        orangeMoney: { amount: 0, transactions: 0 },
        mtnMomo: { amount: 0, transactions: 0 },
      },
    }

    const txs = this.clientTxs.get(clientId) ?? []
    const matchingTxs: CompactSuccessTx[] = []
    const clientDaily = new Map<string, { amount: number; transactions: number }>()

    for (let i = 0; i < txs.length; i++) {
      const tx = txs[i]
      if (tx.date < period.startDate || tx.date > period.endDate) continue
      if (!matchesWalletFilter(tx.walletCode, walletFilter)) continue

      matchingTxs.push(tx)
      const prev = clientDaily.get(tx.date)
      if (prev) {
        prev.amount += tx.amount
        prev.transactions += 1
      } else {
        clientDaily.set(tx.date, { amount: tx.amount, transactions: 1 })
      }
    }

    matchingTxs.sort((a, b) => (b.createdOn > a.createdOn ? 1 : b.createdOn < a.createdOn ? -1 : 0))

    const recentTransactions: ClientTransactionRecord[] = matchingTxs.slice(0, 25).map(tx => ({
      id: tx.id,
      createdOn: tx.createdOn,
      amount: tx.amount,
      wallet: decodeWallet(tx.walletCode),
      phone: tx.phone,
      rawLabel: this.rawLabels[tx.rawLabelId],
      processorTxId: tx.processorTxId,
    }))

    const calendarDays =
      period.dayCount <= 731
        ? enumerateCalendarDays(period.startDate, period.endDate)
        : [...clientDaily.keys()].sort()

    const dailySeries: DailyPoint[] = calendarDays.map((date) => {
      const pt = clientDaily.get(date)
      return {
        date,
        amount: pt?.amount ?? 0,
        transactions: pt?.transactions ?? 0,
      }
    })

    return {
      period,
      dataset: {
        minDate: this.datasetMinDate,
        maxDate: this.datasetMaxDate,
      },
      client: clientItem,
      dailySeries,
      recentTransactions,
    }
  }

  exportTopClientsCsv(
    query: TopClientsQuery = {},
    now: Date = new Date(),
  ): { filename: string; csv: string } {
    const fullResult = this.queryTopClients(
      {
        ...query,
        limit: 500,
        offset: 0,
      },
      now,
    )

    const header = [
      'Rang',
      'Client',
      'Code Client',
      'Libelles Fusionnes',
      'Montant Total (FCFA)',
      'Transactions Reussies',
      'Panier Moyen (FCFA)',
      'Part CA (%)',
      'Orange Money (FCFA)',
      'MTN MoMo (FCFA)',
      'Taux de Succes (%)',
      'Dernier Paiement',
    ].join(';')

    const lines = [header]
    for (const c of fullResult.clients) {
      lines.push(
        [
          c.rank,
          escapeCsvCell(c.clientName),
          escapeCsvCell(c.clientCode ?? ''),
          escapeCsvCell(c.rawLabels.join(' | ')),
          c.totalAmount,
          c.transactionCount,
          c.averageAmount,
          c.sharePercent,
          c.wallets.orangeMoney.amount,
          c.wallets.mtnMomo.amount,
          c.successRate,
          escapeCsvCell(c.lastTransactionAt),
        ].join(';'),
      )
    }

    const filename = `top-clients_${fullResult.period.startDate}_${fullResult.period.endDate}.csv`
    return {
      filename,
      csv: `\uFEFF${lines.join('\r\n')}\r\n`,
    }
  }
}

export function buildAnalyticsIndexFromCsv(
  csvContent: string,
  csvFileName = '[OlbizTech]_transactions.csv',
): AnalyticsIndex {
  const startedAt = Date.now()

  const clients: CanonicalClientMeta[] = []
  const clientKeyToId = new Map<string, number>()
  const rawLabels: string[] = []
  const rawLabelToId = new Map<string, number>()

  const nestedDays = new Map<string, Map<string, DayBucket>>()
  const clientTxs = new Map<number, CompactSuccessTx[]>()

  let colId = 0
  let colWallet = 3
  let colUsername = 4
  let colPhone = 5
  let colAmount = 6
  let colProcessorTxId = 12
  let colStatus = 17
  let colCreatedOn = 18

  let totalRows = 0
  let successRows = 0
  let minDate = ''
  let maxDate = ''

  parseCsvRows(csvContent, ';', (fields, rowIndex) => {
    if (rowIndex === 0) {
      for (let i = 0; i < fields.length; i++) {
        const name = fields[i].trim().toLowerCase()
        if (name === 'id') colId = i
        else if (name === 'wallet') colWallet = i
        else if (name === 'username') colUsername = i
        else if (name === 'phone') colPhone = i
        else if (name === 'amount') colAmount = i
        else if (name === 'processor_tx_id') colProcessorTxId = i
        else if (name === 'status') colStatus = i
        else if (name === 'created_on') colCreatedOn = i
      }
      return
    }

    if (fields.length <= colCreatedOn) return

    const createdOn = fields[colCreatedOn].trim()
    const date = createdOn.slice(0, 10)
    if (!isValidIsoDate(date)) return

    totalRows++
    if (!minDate || date < minDate) minDate = date
    if (!maxDate || date > maxDate) maxDate = date

    const rawUsername = fields[colUsername] ?? ''
    const norm = normalizeClientLabel(rawUsername)

    let clientId = clientKeyToId.get(norm.canonicalKey)
    if (clientId === undefined) {
      clientId = clients.length
      clientKeyToId.set(norm.canonicalKey, clientId)
      clients.push({
        id: clientId,
        clientKey: norm.canonicalKey,
        clientName: norm.clientName,
        clientCode: norm.clientCode,
      })
    } else if (norm.clientCode && !clients[clientId].clientCode) {
      clients[clientId].clientCode = norm.clientCode
    }

    const displayRawLabel = norm.rawLabel || norm.clientName
    let rawLabelId = rawLabelToId.get(displayRawLabel)
    if (rawLabelId === undefined) {
      rawLabelId = rawLabels.length
      rawLabelToId.set(displayRawLabel, rawLabelId)
      rawLabels.push(displayRawLabel)
    }

    const walletCode = encodeWallet((fields[colWallet] ?? '').trim())
    const status = (fields[colStatus] ?? '').trim()
    const amount = Number(fields[colAmount]) || 0
    const isSuccess = status === 'Success' && amount > 0

    let dayBuckets = nestedDays.get(date)
    if (!dayBuckets) {
      dayBuckets = new Map()
      nestedDays.set(date, dayBuckets)
    }

    const bucketKey = `${clientId}:${rawLabelId}:${walletCode}`
    let bucket = dayBuckets.get(bucketKey)
    if (!bucket) {
      bucket = {
        clientId,
        rawLabelId,
        walletCode,
        successAmount: 0,
        successCount: 0,
        failedCount: 0,
        lastSuccessAt: '',
      }
      dayBuckets.set(bucketKey, bucket)
    }

    if (isSuccess) {
      successRows++
      bucket.successAmount += amount
      bucket.successCount += 1
      if (createdOn > bucket.lastSuccessAt) {
        bucket.lastSuccessAt = createdOn
      }

      let txList = clientTxs.get(clientId)
      if (!txList) {
        txList = []
        clientTxs.set(clientId, txList)
      }
      txList.push({
        id: fields[colId] ?? '',
        date,
        createdOn,
        amount,
        walletCode,
        phone: fields[colPhone] ?? '',
        rawLabelId,
        processorTxId: fields[colProcessorTxId] ?? '',
      })
    } else {
      bucket.failedCount += 1
    }
  })

  const days: Array<[string, DayBucket[]]> = []
  for (const [date, map] of nestedDays.entries()) {
    days.push([date, [...map.values()]])
  }
  days.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))

  const parseDurationMs = Date.now() - startedAt

  return new AnalyticsIndex({
    version: 1,
    csvFile: csvFileName,
    totalRows,
    successRows,
    datasetMinDate: minDate,
    datasetMaxDate: maxDate,
    parseDurationMs,
    clients,
    rawLabels,
    days,
    clientTxs: [...clientTxs.entries()],
  })
}
