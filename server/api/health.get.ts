import { getTransactionIndex } from '../utils/transactionStore'

export default defineEventHandler(() => {
  try {
    const index = getTransactionIndex()
    return index.getHealth()
  } catch (err) {
    throw createError({
      statusCode: 503,
      statusMessage: err instanceof Error ? err.message : 'Service indisponible',
    })
  }
})
