import { describe, expect, it } from 'vitest'
import { normalizeClientLabel } from '../../server/utils/clientNormalizer'

describe('normalizeClientLabel', () => {
  it('merges numeric prefixed "68 - DINOSAT" and plain "DINOSAT" into the same canonical client', () => {
    const plain = normalizeClientLabel('DINOSAT')
    const prefixed = normalizeClientLabel('68 - DINOSAT')

    expect(plain.canonicalKey).toBe('DINOSAT')
    expect(plain.clientName).toBe('DINOSAT')
    expect(plain.clientCode).toBeNull()

    expect(prefixed.canonicalKey).toBe('DINOSAT')
    expect(prefixed.clientName).toBe('DINOSAT')
    expect(prefixed.clientCode).toBe('68')
  })

  it('merges literal spec pattern "CLIENT_NAME" and "XXX - CLIENT_NAME"', () => {
    const plain = normalizeClientLabel('CLIENT_NAME')
    const prefixed = normalizeClientLabel('XXX - CLIENT_NAME')

    expect(prefixed.canonicalKey).toBe(plain.canonicalKey)
    expect(prefixed.clientName).toBe('CLIENT_NAME')
    expect(prefixed.clientCode).toBe('XXX')
  })

  it('preserves internal hyphens without surrounding spaces (GUY-SAT, PRO-TECH, GRACE-change  TV)', () => {
    const guyPlain = normalizeClientLabel('GUY-SAT')
    const guyPrefixed = normalizeClientLabel('78 - GUY-SAT')
    expect(guyPlain.clientName).toBe('GUY-SAT')
    expect(guyPrefixed.clientName).toBe('GUY-SAT')
    expect(guyPrefixed.canonicalKey).toBe(guyPlain.canonicalKey)
    expect(guyPrefixed.clientCode).toBe('78')

    expect(normalizeClientLabel('PRO-TECH').clientName).toBe('PRO-TECH')
    expect(normalizeClientLabel('255 - PRO-TECH').clientName).toBe('PRO-TECH')
    expect(normalizeClientLabel('PRO-SERVICE INTL MANAGEMENT').clientName).toBe('PRO-SERVICE INTL MANAGEMENT')

    const gracePlain = normalizeClientLabel('GRACE-change  TV')
    const gracePrefixed = normalizeClientLabel('242 - GRACE-change  TV')
    expect(gracePrefixed.canonicalKey).toBe(gracePlain.canonicalKey)
  })

  it('normalizes extra whitespace and casing differences into a stable canonicalKey', () => {
    const a = normalizeClientLabel('  Entreprise INTER BIS  ')
    const b = normalizeClientLabel('244 - Entreprise  inter bis')

    expect(a.canonicalKey).toBe('ENTREPRISE INTER BIS')
    expect(b.canonicalKey).toBe('ENTREPRISE INTER BIS')
    expect(a.clientName).toBe('Entreprise INTER BIS')
  })

  it('handles pure numeric usernames and empty labels safely', () => {
    const numeric = normalizeClientLabel('316')
    expect(numeric.canonicalKey).toBe('316')
    expect(numeric.clientName).toBe('316')
    expect(numeric.clientCode).toBeNull()

    const empty = normalizeClientLabel('   ')
    expect(empty.canonicalKey).toBe('<INCONNU>')
    expect(empty.clientName).toBe('<Inconnu>')
  })
})
