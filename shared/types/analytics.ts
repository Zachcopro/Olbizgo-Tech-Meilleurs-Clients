export type PeriodPreset = 'today' | 'yesterday' | 'last_week' | 'last_28_days' | 'custom'

export type WalletFilter = 'all' | 'orange-money' | 'mtn-momo'

export type SortField = 'amount' | 'transactions'

export interface ResolvedPeriod {
  preset: PeriodPreset
  startDate: string
  endDate: string
  referenceDate: string
  excludesToday: boolean
  dayCount: number
}

export interface TopClientsQuery {
  period?: PeriodPreset
  startDate?: string
  endDate?: string
  limit?: number
  offset?: number
  sortBy?: SortField
  search?: string
  wallet?: WalletFilter
  asOf?: string
}

export interface WalletMetrics {
  amount: number
  transactions: number
}

export interface LabelBreakdown {
  label: string
  amount: number
  transactions: number
}

export interface ClientRankingItem {
  rank: number
  clientKey: string
  clientName: string
  clientCode: string | null
  rawLabels: string[]
  labelBreakdown: LabelBreakdown[]
  totalAmount: number
  transactionCount: number
  averageAmount: number
  sharePercent: number
  failedCount: number
  successRate: number
  lastTransactionAt: string
  wallets: {
    orangeMoney: WalletMetrics
    mtnMomo: WalletMetrics
  }
}

export interface DailyPoint {
  date: string
  amount: number
  transactions: number
}

export interface TopClientsSummary {
  totalAmount: number
  totalTransactions: number
  activeClients: number
  averageAmount: number
  wallets: {
    orangeMoney: WalletMetrics
    mtnMomo: WalletMetrics
  }
  dailySeries: DailyPoint[]
}

export interface TopClientsResponse {
  period: ResolvedPeriod
  dataset: {
    minDate: string
    maxDate: string
  }
  summary: TopClientsSummary
  pagination: {
    limit: number
    offset: number
    total: number
  }
  clients: ClientRankingItem[]
}

export interface ClientTransactionRecord {
  id: string
  createdOn: string
  amount: number
  wallet: string
  phone: string
  rawLabel: string
  processorTxId: string
}

export interface ClientDetailResponse {
  period: ResolvedPeriod
  dataset: {
    minDate: string
    maxDate: string
  }
  client: ClientRankingItem
  dailySeries: DailyPoint[]
  recentTransactions: ClientTransactionRecord[]
}

export interface HealthResponse {
  status: 'ok'
  csvFile: string
  totalRows: number
  successRows: number
  distinctClients: number
  datasetMinDate: string
  datasetMaxDate: string
  parseDurationMs: number
}
