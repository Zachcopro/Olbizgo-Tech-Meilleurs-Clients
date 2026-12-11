import fs from 'node:fs'
import path from 'node:path'
import {
  AnalyticsIndex,
  type AnalyticsSnapshot,
  buildAnalyticsIndexFromCsv,
} from './analyticsEngine'

interface CachedIndexEnvelope {
  fileSize: number
  mtimeMs: number
  snapshot: AnalyticsSnapshot
}

let cachedInstance: AnalyticsIndex | null = null
let cachedFileSignature = ''

export function resolveTransactionsCsvPath(): string {
  const cwd = process.cwd()
  const envPath = process.env.TRANSACTIONS_CSV_PATH?.trim()
  if (envPath) {
    const resolvedEnv = path.resolve(cwd, envPath)
    if (fs.existsSync(resolvedEnv)) return resolvedEnv
    throw new Error(`Fichier CSV introuvable à l'emplacement TRANSACTIONS_CSV_PATH="${resolvedEnv}".`)
  }

  const defaultCandidates = [
    path.resolve(cwd, 'data', '[OlbizTech]_transactions.csv'),
    path.resolve(cwd, '[OlbizTech]_transactions.csv'),
  ]

  for (const candidate of defaultCandidates) {
    if (fs.existsSync(candidate)) return candidate
  }

  for (const dir of [cwd, path.resolve(cwd, 'data')]) {
    if (!fs.existsSync(dir)) continue
    const match = fs
      .readdirSync(dir)
      .find(name => name.toLowerCase().endsWith('transactions.csv'))
    if (match) return path.resolve(dir, match)
  }

  throw new Error(
    'Aucun fichier d’export de transactions trouvé. Placez "[OlbizTech]_transactions.csv" dans "data/" (ou à la racine du projet), ou définissez TRANSACTIONS_CSV_PATH.',
  )
}

export function getTransactionIndex(): AnalyticsIndex {
  const csvPath = resolveTransactionsCsvPath()
  const stat = fs.statSync(csvPath)
  const mtimeMs = Math.trunc(stat.mtimeMs)
  const signature = `${csvPath}:${stat.size}:${mtimeMs}`

  if (cachedInstance && cachedFileSignature === signature) {
    return cachedInstance
  }

  const cacheDir = path.resolve(process.cwd(), '.cache')
  const cacheFile = path.join(cacheDir, 'transactions-index-v1.json')

  try {
    if (fs.existsSync(cacheFile)) {
      const started = Date.now()
      const raw = fs.readFileSync(cacheFile, 'utf8')
      const parsed = JSON.parse(raw) as CachedIndexEnvelope
      if (
        parsed
        && parsed.fileSize === stat.size
        && parsed.mtimeMs === mtimeMs
        && parsed.snapshot?.version === 1
      ) {
        parsed.snapshot.parseDurationMs = Date.now() - started
        cachedInstance = new AnalyticsIndex(parsed.snapshot)
        cachedFileSignature = signature
        return cachedInstance
      }
    }
  } catch {
    // Rebuild cleanly from CSV if cache file is unreadable or stale
  }

  const csvContent = fs.readFileSync(csvPath, 'utf8')
  const index = buildAnalyticsIndexFromCsv(csvContent, path.basename(csvPath))

  try {
    fs.mkdirSync(cacheDir, { recursive: true })
    const envelope: CachedIndexEnvelope = {
      fileSize: stat.size,
      mtimeMs,
      snapshot: index.toSnapshot(),
    }
    fs.writeFileSync(cacheFile, JSON.stringify(envelope), 'utf8')
  } catch {
    // Ignore disk cache write errors in read-only deployment environments
  }

  cachedInstance = index
  cachedFileSignature = signature
  return index
}
