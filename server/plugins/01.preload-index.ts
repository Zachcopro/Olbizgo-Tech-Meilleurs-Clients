import { getTransactionIndex } from '../utils/transactionStore'

export default defineNitroPlugin(() => {
  try {
    const index = getTransactionIndex()
    const health = index.getHealth()
    console.info(
      `[ikwen-analytics] Index prêt : ${health.totalRows} transactions (${health.successRows} Success, ${health.distinctClients} clients) en ${health.parseDurationMs} ms.`,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn(`[ikwen-analytics] Préchargement différé : ${message}`)
  }
})
