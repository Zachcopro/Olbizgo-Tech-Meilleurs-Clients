import { PeriodValidationError } from '../../utils/periodResolver'
import { parseTopClientsQuery } from '../../utils/queryValidator'
import { getTransactionIndex } from '../../utils/transactionStore'

export default defineEventHandler((event) => {
  try {
    const rawParam = getRouterParam(event, 'clientKey') ?? ''
    let decodedKey = rawParam
    try {
      decodedKey = decodeURIComponent(rawParam)
    } catch {
      decodedKey = rawParam
    }

    if (!decodedKey.trim()) {
      throw new PeriodValidationError('Identifiant client manquant.')
    }

    const query = parseTopClientsQuery(getQuery(event))
    const index = getTransactionIndex()
    const detail = index.queryClientDetail(decodedKey, query)

    if (!detail) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        data: { error: `Client "${decodedKey}" introuvable.` },
        message: `Client "${decodedKey}" introuvable.`,
      })
    }

    return detail
  } catch (err) {
    if (err && typeof err === 'object' && 'statusCode' in err && (err as { statusCode: number }).statusCode === 404) {
      throw err
    }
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
      message: err instanceof Error ? err.message : 'Erreur interne du serveur',
    })
  }
})
