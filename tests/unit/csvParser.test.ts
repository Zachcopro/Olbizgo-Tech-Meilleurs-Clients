import { describe, expect, it } from 'vitest'
import { parseCsvRows } from '../../server/utils/csvParser'

describe('parseCsvRows', () => {
  it('strips UTF-8 BOM from first header cell and splits semicolon rows', () => {
    const csv = '\uFEFFid;username;amount;status\r\n987647;ARIST CABLE;3000;Success\r\n'
    const rows: string[][] = []
    parseCsvRows(csv, ';', (fields) => rows.push([...fields]))

    expect(rows).toEqual([
      ['id', 'username', 'amount', 'status'],
      ['987647', 'ARIST CABLE', '3000', 'Success'],
    ])
  })

  it('parses multiline quoted fields containing delimiters, newlines, and escaped quotes', () => {
    const multilineError = `"Transaction failed;\r\ndata: {'message': '60019 :: ""Solde insuffisant""',\n'status': 'FAILED'}"`
    const csv = [
      'id;username;message;is_running;status',
      `1159875;77 - JANVIER SAT;${multilineError};"0";APIError`,
      '1159876;77 - JANVIER SAT;OK;"0";Success',
    ].join('\n')

    const rows: string[][] = []
    parseCsvRows(csv, ';', (fields) => rows.push([...fields]))

    expect(rows).toHaveLength(3)
    expect(rows[1]).toEqual([
      '1159875',
      '77 - JANVIER SAT',
      `Transaction failed;\r\ndata: {'message': '60019 :: "Solde insuffisant"',\n'status': 'FAILED'}`,
      '0',
      'APIError',
    ])
    expect(rows[2]).toEqual(['1159876', '77 - JANVIER SAT', 'OK', '0', 'Success'])
  })

  it('preserves empty intermediate and trailing columns without emitting phantom EOF rows', () => {
    const csv = 'id;dara_id;processed_on;data\n1;;;{}\n2;;"2026-12-11 07:10:31";\n'
    const rows: string[][] = []
    parseCsvRows(csv, ';', (fields) => rows.push([...fields]))

    expect(rows).toEqual([
      ['id', 'dara_id', 'processed_on', 'data'],
      ['1', '', '', '{}'],
      ['2', '', '2026-12-11 07:10:31', ''],
    ])
  })
})
