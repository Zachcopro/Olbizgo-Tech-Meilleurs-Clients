import { PeriodValidationError } from '../../utils/periodResolver'
import { parseTopClientsQuery } from '../../utils/queryValidator'
import { getTransactionIndex } from '../../utils/transactionStore'

export default defineEventHandler((event) => {
  try {
    const query = parseTopClientsQuery(getQuery(event))
    const index = getTransactionIndex()
    const { filename, csv } = index.exportTopClientsCsv(query)

    setResponseHeaders(event, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    })

    return csv
  } catch (err) {
    if (err instanceof PeriodValidationError) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Bad Request',
        data: { error: err.message },
        message: err.message,
      })
    }
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal Server Error',
      message: err instanceof Error ? err.message : 'Erreur lors de l’export CSV',
    })
  }
})
