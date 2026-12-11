import { describe, expect, it } from 'vitest'
import { buildAnalyticsIndexFromCsv } from '../../server/utils/analyticsEngine'

const SAMPLE_HEADER =
  '\uFEFFid;service_id;type;wallet;username;phone;amount;fees;dara_fees;dara_id;model;object_id;processor_tx_id;task_id;callback;message;is_running;status;created_on;updated_on;processed_on;data'

function makeTxRow(overrides: {
  id: string
  wallet: 'orange-money' | 'mtn-momo'
  username: string
  phone?: string
  amount: number
  status: string
  createdOn: string
  message?: string
  processorTxId?: string
}): string {
  return [
    overrides.id,
    '587902966c526512986ce145',
    'CashOut',
    overrides.wallet,
    overrides.username,
    overrides.phone ?? '677000000',
    String(overrides.amount),
    '"0"',
    '"0"',
    '',
    'gateway.PaymentRequest',
    '6b1ba05151dbbfbb103aebce',
    overrides.processorTxId ?? `TX-${overrides.id}`,
    'task-1',
    'gateway.web_api.after_payment',
    overrides.message ?? 'OK',
    '"0"',
    overrides.status,
    overrides.createdOn,
    overrides.createdOn,
    overrides.status === 'Success' ? overrides.createdOn : '',
    '{}',
  ].join(';')
}

const FIXTURE_CSV = [
  SAMPLE_HEADER,
  makeTxRow({
    id: '101',
    wallet: 'mtn-momo',
    username: 'DINOSAT',
    amount: 5000,
    status: 'Success',
    createdOn: '2026-11-24 10:15:00',
  }),
  makeTxRow({
    id: '102',
    wallet: 'orange-money',
    username: '68 - DINOSAT',
    amount: 10000,
    status: 'Success',
    createdOn: '2026-12-08 14:20:00',
  }),
  makeTxRow({
    id: '103',
    wallet: 'orange-money',
    username: '68 - DINOSAT',
    amount: 3000,
    status: 'APIError',
    createdOn: '2026-12-09 09:00:00',
    message: '"Failed;\ninsufficient balance"',
  }),
  makeTxRow({
    id: '104',
    wallet: 'mtn-momo',
    username: '68 - DINOSAT',
    amount: 7000,
    status: 'Success',
    createdOn: '2026-12-11 08:30:00',
  }),
  makeTxRow({
    id: '201',
    wallet: 'orange-money',
    username: 'GUY-SAT',
    amount: 4000,
    status: 'Success',
    createdOn: '2026-12-05 11:00:00',
  }),
  makeTxRow({
    id: '202',
    wallet: 'mtn-momo',
    username: '78 - GUY-SAT',
    amount: 8000,
    status: 'Success',
    createdOn: '2026-12-06 16:45:00',
  }),
  makeTxRow({
    id: '203',
    wallet: 'orange-money',
    username: '78 - GUY-SAT',
    amount: 2000,
    status: 'Dropped',
    createdOn: '2026-12-06 16:43:00',
  }),
  makeTxRow({
    id: '301',
    wallet: 'mtn-momo',
    username: 'HORIZON+',
    amount: 6000,
    status: 'Success',
    createdOn: '2026-12-10 19:10:00',
  }),
].join('\n')

describe('analyticsEngine', () => {
  const index = buildAnalyticsIndexFromCsv(FIXTURE_CSV, 'fixture.csv')

  it('merges CLIENT_NAME and XXX - CLIENT_NAME, excludes failed statuses, and excludes today on last_28_days', () => {
    const res = index.queryTopClients({ period: 'last_28_days', asOf: '2026-12-11' })

    expect(res.period.startDate).toBe('2026-11-13')
    expect(res.period.endDate).toBe('2026-12-10')
    expect(res.summary.totalAmount).toBe(33000)
    expect(res.summary.totalTransactions).toBe(5)
    expect(res.summary.activeClients).toBe(3)

    const dinosat = res.clients[0]
    expect(dinosat.rank).toBe(1)
    expect(dinosat.clientName).toBe('DINOSAT')
    expect(dinosat.clientCode).toBe('68')
    expect(dinosat.totalAmount).toBe(15000)
    expect(dinosat.transactionCount).toBe(2)
    expect(dinosat.failedCount).toBe(1)
    expect(dinosat.successRate).toBeCloseTo(66.67, 1)
    expect(dinosat.rawLabels.sort()).toEqual(['68 - DINOSAT', 'DINOSAT'])
    expect(dinosat.labelBreakdown).toEqual([
      { label: '68 - DINOSAT', amount: 10000, transactions: 1 },
      { label: 'DINOSAT', amount: 5000, transactions: 1 },
    ])
  })

  it('ranks last_week excluding today while today returns only reference-day transactions', () => {
    const lastWeek = index.queryTopClients({ period: 'last_week', asOf: '2026-12-11' })
    expect(lastWeek.summary.dailySeries).toHaveLength(7)
    expect(lastWeek.clients.map(c => [c.clientName, c.totalAmount])).toEqual([
      ['GUY-SAT', 12000],
      ['DINOSAT', 10000],
      ['HORIZON+', 6000],
    ])

    const today = index.queryTopClients({ period: 'today', asOf: '2026-12-11' })
    expect(today.clients.map(c => [c.clientName, c.totalAmount])).toEqual([
      ['DINOSAT', 7000],
    ])
  })

  it('supports wallet filtering, transaction-count sorting, search by code, and pagination', () => {
    const mtnOnly = index.queryTopClients({
      period: 'last_week',
      wallet: 'mtn-momo',
      asOf: '2026-12-11',
    })
    expect(mtnOnly.clients.map(c => [c.clientName, c.totalAmount])).toEqual([
      ['GUY-SAT', 8000],
      ['HORIZON+', 6000],
    ])

    const byCodeSearch = index.queryTopClients({
      period: 'last_28_days',
      search: '68',
      asOf: '2026-12-11',
    })
    expect(byCodeSearch.clients).toHaveLength(1)
    expect(byCodeSearch.clients[0].clientName).toBe('DINOSAT')

    const paged = index.queryTopClients({
      period: 'last_28_days',
      limit: 1,
      offset: 1,
      asOf: '2026-12-11',
    })
    expect(paged.pagination).toEqual({ limit: 1, offset: 1, total: 3 })
    expect(paged.clients[0].rank).toBe(2)
    expect(paged.clients[0].clientName).toBe('GUY-SAT')
  })

  it('returns client details for special-character names (HORIZON+, GUY-SAT) and exports UTF-8 BOM CSV', () => {
    const detail = index.queryClientDetail('GUY-SAT', {
      period: 'last_week',
      asOf: '2026-12-11',
    })
    expect(detail).not.toBeNull()
    expect(detail!.client.totalAmount).toBe(12000)
    expect(detail!.recentTransactions.map(t => t.id)).toEqual(['202', '201'])

    const horizon = index.queryClientDetail('horizon+', {
      period: 'last_week',
      asOf: '2026-12-11',
    })
    expect(horizon).not.toBeNull()
    expect(horizon!.client.clientName).toBe('HORIZON+')

    const exported = index.exportTopClientsCsv({
      period: 'last_week',
      asOf: '2026-12-11',
    })
    expect(exported.csv.charCodeAt(0)).toBe(0xFEFF)
    expect(exported.csv).toContain('GUY-SAT')
    expect(exported.filename).toContain('2026-12-04_2026-12-10')
  })
})
