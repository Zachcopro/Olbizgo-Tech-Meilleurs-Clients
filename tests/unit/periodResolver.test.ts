import { describe, expect, it } from 'vitest'
import {
  PeriodValidationError,
  addCalendarDays,
  isValidIsoDate,
  resolvePeriod,
} from '../../server/utils/periodResolver'

describe('periodResolver', () => {
  it('resolves today and yesterday accurately relative to reference date', () => {
    const today = resolvePeriod({ period: 'today', asOf: '2026-12-11' })
    expect(today).toEqual({
      preset: 'today',
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      referenceDate: '2026-12-11',
      excludesToday: false,
      dayCount: 1,
    })

    const yesterday = resolvePeriod({ period: 'yesterday', asOf: '2026-12-11' })
    expect(yesterday).toEqual({
      preset: 'yesterday',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      referenceDate: '2026-12-11',
      excludesToday: true,
      dayCount: 1,
    })
  })

  it('excludes the current day for last_week (J-7..J-1) and last_28_days (J-28..J-1)', () => {
    const lastWeek = resolvePeriod({ period: 'last_week', asOf: '2026-12-11' })
    expect(lastWeek).toEqual({
      preset: 'last_week',
      startDate: '2026-12-04',
      endDate: '2026-12-10',
      referenceDate: '2026-12-11',
      excludesToday: true,
      dayCount: 7,
    })

    const last28 = resolvePeriod({ period: 'last_28_days', asOf: '2026-12-11' })
    expect(last28).toEqual({
      preset: 'last_28_days',
      startDate: '2026-11-13',
      endDate: '2026-12-10',
      referenceDate: '2026-12-11',
      excludesToday: true,
      dayCount: 28,
    })
  })

  it('handles month and year rollovers cleanly without timezone drift', () => {
    expect(addCalendarDays('2026-01-03', -7)).toBe('2025-12-27')
    const crossYear = resolvePeriod({ period: 'last_week', asOf: '2026-01-03' })
    expect(crossYear.startDate).toBe('2025-12-27')
    expect(crossYear.endDate).toBe('2026-01-02')
    expect(crossYear.dayCount).toBe(7)
  })

  it('resolves custom date ranges (explicit or inferred from startDate & endDate)', () => {
    const explicit = resolvePeriod({
      period: 'custom',
      startDate: '2026-11-20',
      endDate: '2026-11-30',
      asOf: '2026-12-11',
    })
    expect(explicit.preset).toBe('custom')
    expect(explicit.startDate).toBe('2026-11-20')
    expect(explicit.endDate).toBe('2026-11-30')
    expect(explicit.dayCount).toBe(11)

    const inferred = resolvePeriod({
      startDate: '2026-05-01',
      endDate: '2026-05-05',
      asOf: '2026-12-11',
    })
    expect(inferred.preset).toBe('custom')
    expect(inferred.dayCount).toBe(5)
  })

  it('rejects impossible calendar dates, reversed ranges, and unknown presets with 400 PeriodValidationError', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true)
    expect(isValidIsoDate('2026-02-29')).toBe(false)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('2026-04-31')).toBe(false)
    expect(isValidIsoDate('11-12-2026')).toBe(false)

    expect(() =>
      resolvePeriod({ period: 'custom', startDate: '2026-02-30', endDate: '2026-03-02' }),
    ).toThrow(PeriodValidationError)

    expect(() =>
      resolvePeriod({ period: 'custom', startDate: '2026-12-10', endDate: '2026-12-01' }),
    ).toThrow(PeriodValidationError)

    expect(() =>
      resolvePeriod({ period: 'custom', startDate: '2026-12-01' }),
    ).toThrow(PeriodValidationError)

    try {
      resolvePeriod({ period: 'invalid_preset' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(PeriodValidationError)
      expect((err as PeriodValidationError).statusCode).toBe(400)
    }
  })
})
