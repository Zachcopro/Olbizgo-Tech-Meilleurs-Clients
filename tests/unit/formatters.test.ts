import { describe, expect, it } from 'vitest'
import {
  formatCompactFCFA,
  formatCurrencyFCFA,
  formatDateFr,
  formatDateRangeFr,
  formatPercent,
} from '../../shared/utils/formatters'

describe('formatters', () => {
  it('formats integer XAF amounts with French thousands grouping and FCFA suffix', () => {
    expect(formatCurrencyFCFA(0)).toMatch(/^0\s*FCFA$/)
    expect(formatCurrencyFCFA(1250000)).toMatch(/1[\s\u00a0\u202f]250[\s\u00a0\u202f]000\s*FCFA/)
  })

  it('formats compact FCFA amounts for chart axes and mobile badges', () => {
    expect(formatCompactFCFA(4500)).toMatch(/4[\s\u00a0\u202f]500\s*FCFA/)
    expect(formatCompactFCFA(2500000)).toBe('2,5 M FCFA')
  })

  it('formats single-day and multi-day French calendar ranges cleanly', () => {
    expect(formatDateFr('2026-12-10')).toContain('2026')
    expect(formatDateRangeFr('2026-12-10', '2026-12-10')).not.toContain('→')
    expect(formatDateRangeFr('2026-11-13', '2026-12-10')).toContain('→')
  })

  it('formats percentages to 1 decimal place in French notation', () => {
    expect(formatPercent(92.184)).toBe('92,2 %')
    expect(formatPercent(100)).toBe('100,0 %')
  })
})
