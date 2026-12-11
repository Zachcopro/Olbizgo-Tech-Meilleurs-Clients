const QUOTE_CHAR = 34
const LF_CHAR = 10
const CR_CHAR = 13
const UTF8_BOM = 0xFEFF

export function parseCsvRows(
  content: string,
  delimiter: string,
  onRow: (fields: string[], rowIndex: number) => void,
): void {
  const len = content.length
  if (len === 0) return

  const delimCode = delimiter.charCodeAt(0)
  let pos = content.charCodeAt(0) === UTF8_BOM ? 1 : 0
  let rowIndex = 0

  while (pos < len) {
    const fields: string[] = []

    while (true) {
      if (pos < len && content.charCodeAt(pos) === QUOTE_CHAR) {
        pos++
        let segStart = pos
        let value = ''

        while (pos < len) {
          if (content.charCodeAt(pos) === QUOTE_CHAR) {
            value += content.slice(segStart, pos)
            if (pos + 1 < len && content.charCodeAt(pos + 1) === QUOTE_CHAR) {
              value += '"'
              pos += 2
              segStart = pos
            } else {
              pos++
              break
            }
          } else {
            pos++
          }
        }

        while (pos < len) {
          const code = content.charCodeAt(pos)
          if (code === delimCode || code === LF_CHAR || code === CR_CHAR) break
          pos++
        }

        fields.push(value)
      } else {
        const start = pos
        while (pos < len) {
          const code = content.charCodeAt(pos)
          if (code === delimCode || code === LF_CHAR || code === CR_CHAR) break
          pos++
        }
        fields.push(content.slice(start, pos))
      }

      if (pos >= len) {
        if (!(fields.length === 1 && fields[0] === '')) {
          onRow(fields, rowIndex++)
        }
        break
      }

      const nextCode = content.charCodeAt(pos)
      if (nextCode === delimCode) {
        pos++
        continue
      }

      if (nextCode === CR_CHAR) {
        pos++
        if (pos < len && content.charCodeAt(pos) === LF_CHAR) {
          pos++
        }
      } else if (nextCode === LF_CHAR) {
        pos++
      }

      if (!(fields.length === 1 && fields[0] === '')) {
        onRow(fields, rowIndex++)
      }
      break
    }
  }
}
