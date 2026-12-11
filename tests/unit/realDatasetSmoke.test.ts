import { describe, expect, it } from 'vitest'
import { PeriodValidationError } from '../../server/utils/periodResolver'
import { parseTopClientsQuery } from '../../server/utils/queryValidator'
import { getTransactionIndex } from '../../server/utils/transactionStore'

describe('queryValidator', () => {
  it('parses valid query params with clean defaults', () => {
    const parsed = parseTopClientsQuery({
      period: 'last_week',
      limit: '15',
      offset: '5',
      sortBy: 'transactions',
      wallet: 'orange-money',
      search: ' dinosat ',
    })

    expect(parsed).toEqual({
      period: 'last_week',
      startDate: undefined,
      endDate: undefined,
      limit: 15,
      offset: 5,
      sortBy: 'transactions',
      wallet: 'orange-money',
      search: 'dinosat',
      asOf: undefined,
    })
  })

  it('rejects out-of-range limit, negative offset, and invalid sortBy or wallet with 400 error', () => {
    expect(() => parseTopClientsQuery({ limit: '0' })).toThrow(PeriodValidationError)
    expect(() => parseTopClientsQuery({ limit: '501' })).toThrow(PeriodValidationError)
    expect(() => parseTopClientsQuery({ limit: 'abc' })).toThrow(PeriodValidationError)
    expect(() => parseTopClientsQuery({ offset: '-1' })).toThrow(PeriodValidationError)
    expect(() => parseTopClientsQuery({ sortBy: 'random' })).toThrow(PeriodValidationError)
    expect(() => parseTopClientsQuery({ wallet: 'paypal' })).toThrow(PeriodValidationError)
  })
})

describe('realDatasetSmoke ([OlbizTech]_transactions.csv)', () => {
  it('indexes all 163,174 real transactions and merges CLIENT_NAME + XXX - CLIENT_NAME in < 50ms per query', () => {
    const index = getTransactionIndex()
    const health = index.getHealth()

    expect(health.status).toBe('ok')
    expect(health.totalRows).toBe(163174)
    expect(health.successRows).toBe(130253)
    expect(health.datasetMinDate).toBe('2026-01-01')
    expect(health.datasetMaxDate).toBe('2026-12-11')

    const t0 = performance.now()
    const res = index.queryTopClients({
      period: 'last_28_days',
      asOf: '2026-12-11',
      limit: 20,
    })
    const elapsedMs = performance.now() - t0

    expect(elapsedMs).toBeLessThan(50)
    expect(res.period.startDate).toBe('2026-11-13')
    expect(res.period.endDate).toBe('2026-12-10')
    expect(res.clients.length).toBe(20)

    const mbappe = res.clients.find(c => c.clientName === 'MBAPPE CABLE')
    expect(mbappe).toBeDefined()
    expect(mbappe!.clientCode).toBe('147')
    expect(mbappe!.rawLabels.sort()).toEqual(['147 - MBAPPE CABLE', 'MBAPPE CABLE'])

    for (const specialKey of [
      'HORIZON+',
      'ETS NSAIVETH&CO',
      'FOP’S COMMUNICATION',
      'DIFFÉRENCE TV',
    ]) {
      const encoded = encodeURIComponent(specialKey)
      const decoded = decodeURIComponent(encoded)
      const detail = index.queryClientDetail(decoded, {
        period: 'last_28_days',
        asOf: '2026-12-11',
      })
      expect(detail, `Expected detail for ${specialKey}`).not.toBeNull()
      expect(detail!.client.clientName).toBe(specialKey)
    }
  })
})
