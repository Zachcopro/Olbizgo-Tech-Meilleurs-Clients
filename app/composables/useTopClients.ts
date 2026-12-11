import { computed, onWatcherCleanup, shallowRef, watch } from 'vue'
import type {
  ClientDetailResponse,
  PeriodPreset,
  SortField,
  TopClientsResponse,
  WalletFilter,
} from '#shared/types/analytics'

export function useTopClients() {
  const route = useRoute()
  const router = useRouter()

  const initialPreset = (route.query.period as PeriodPreset) || 'last_28_days'
  const period = shallowRef<PeriodPreset>(
    ['today', 'yesterday', 'last_week', 'last_28_days', 'custom'].includes(initialPreset)
      ? initialPreset
      : 'last_28_days',
  )
  const customStart = shallowRef<string>((route.query.startDate as string) || '2026-11-20')
  const customEnd = shallowRef<string>((route.query.endDate as string) || '2026-12-10')
  const appliedCustomStart = shallowRef<string>(customStart.value)
  const appliedCustomEnd = shallowRef<string>(customEnd.value)
  const customRangeError = shallowRef<string | null>(null)

  const sortBy = shallowRef<SortField>(
    route.query.sortBy === 'transactions' ? 'transactions' : 'amount',
  )
  const wallet = shallowRef<WalletFilter>(
    route.query.wallet === 'orange-money' || route.query.wallet === 'mtn-momo'
      ? route.query.wallet
      : 'all',
  )
  const searchInput = shallowRef<string>((route.query.search as string) || '')
  const debouncedSearch = shallowRef<string>(searchInput.value.trim())
  const limit = shallowRef<number>(Number(route.query.limit) || 20)
  const offset = shallowRef<number>(0)
  const asOf = shallowRef<string>((route.query.asOf as string) || '')

  watch(searchInput, (next) => {
    const timer = setTimeout(() => {
      debouncedSearch.value = next.trim()
      offset.value = 0
    }, 220)
    onWatcherCleanup(() => clearTimeout(timer))
  })

  const apiQuery = computed(() => {
    const q: Record<string, string | number> = {
      period: period.value,
      limit: limit.value,
      offset: offset.value,
      sortBy: sortBy.value,
      wallet: wallet.value,
    }
    if (period.value === 'custom') {
      q.startDate = appliedCustomStart.value
      q.endDate = appliedCustomEnd.value
    }
    if (debouncedSearch.value) {
      q.search = debouncedSearch.value
    }
    if (asOf.value) {
      q.asOf = asOf.value
    }
    return q
  })

  const {
    data,
    status,
    error,
    refresh,
  } = useFetch<TopClientsResponse>('/api/top-clients', {
    key: 'top-clients-analytics',
    query: apiQuery,
  })

  function syncUrlQuery() {
    if (import.meta.server) return
    const queryObj: Record<string, string> = {
      period: period.value,
    }
    if (period.value === 'custom') {
      queryObj.startDate = appliedCustomStart.value
      queryObj.endDate = appliedCustomEnd.value
    }
    if (sortBy.value !== 'amount') queryObj.sortBy = sortBy.value
    if (wallet.value !== 'all') queryObj.wallet = wallet.value
    if (debouncedSearch.value) queryObj.search = debouncedSearch.value
    if (limit.value !== 20) queryObj.limit = String(limit.value)
    if (asOf.value) queryObj.asOf = asOf.value
    router.replace({ query: queryObj })
  }

  watch(apiQuery, () => {
    syncUrlQuery()
  })

  function selectPreset(nextPreset: PeriodPreset) {
    customRangeError.value = null
    if (nextPreset === 'custom') {
      if (!customStart.value && data.value) {
        customStart.value = data.value.period.startDate
      }
      if (!customEnd.value && data.value) {
        customEnd.value = data.value.period.endDate
      }
      if (customStart.value > customEnd.value) {
        customEnd.value = customStart.value
      }
      appliedCustomStart.value = customStart.value
      appliedCustomEnd.value = customEnd.value
    }
    period.value = nextPreset
    offset.value = 0
  }

  function applyCustomRange() {
    if (!customStart.value || !customEnd.value) {
      customRangeError.value = 'Veuillez renseigner les deux dates calendaires.'
      return
    }
    if (customStart.value > customEnd.value) {
      customRangeError.value = 'La date de début doit précéder ou égaler la date de fin.'
      return
    }
    customRangeError.value = null
    appliedCustomStart.value = customStart.value
    appliedCustomEnd.value = customEnd.value
    period.value = 'custom'
    offset.value = 0
  }

  function setSortBy(nextSort: SortField) {
    sortBy.value = nextSort
    offset.value = 0
  }

  function setWallet(nextWallet: WalletFilter) {
    wallet.value = nextWallet
    offset.value = 0
  }

  function setLimit(nextLimit: number) {
    limit.value = nextLimit
    offset.value = 0
  }

  function setPageOffset(nextOffset: number) {
    offset.value = Math.max(0, nextOffset)
  }

  function setReferenceDate(nextAsOf: string) {
    asOf.value = nextAsOf
    offset.value = 0
  }

  const exportCsvUrl = computed(() => {
    const params = new URLSearchParams()
    for (const [key, val] of Object.entries(apiQuery.value)) {
      if (key === 'limit' || key === 'offset') continue
      params.set(key, String(val))
    }
    return `/api/top-clients/export?${params.toString()}`
  })

  const selectedClientKey = shallowRef<string | null>(null)
  const clientDetail = shallowRef<ClientDetailResponse | null>(null)
  const detailPending = shallowRef(false)
  const detailError = shallowRef<string | null>(null)
  let detailAbortController: AbortController | null = null

  async function openClientDetail(clientKey: string) {
    if (detailAbortController) {
      detailAbortController.abort()
    }
    const controller = new AbortController()
    detailAbortController = controller

    selectedClientKey.value = clientKey
    detailPending.value = true
    detailError.value = null

    try {
      const encoded = encodeURIComponent(clientKey)
      const detailQuery: Record<string, string> = {
        period: period.value,
        wallet: wallet.value,
        sortBy: sortBy.value,
      }
      if (period.value === 'custom') {
        detailQuery.startDate = appliedCustomStart.value
        detailQuery.endDate = appliedCustomEnd.value
      }
      if (asOf.value) {
        detailQuery.asOf = asOf.value
      }

      const response = await $fetch<ClientDetailResponse>(`/api/clients/${encoded}`, {
        query: detailQuery,
        signal: controller.signal,
      })
      if (!controller.signal.aborted) {
        clientDetail.value = response
      }
    } catch (err) {
      if (controller.signal.aborted) return
      detailError.value =
        err instanceof Error ? err.message : 'Impossible de charger le détail du client.'
    } finally {
      if (!controller.signal.aborted) {
        detailPending.value = false
      }
    }
  }

  function closeClientDetail() {
    if (detailAbortController) {
      detailAbortController.abort()
      detailAbortController = null
    }
    selectedClientKey.value = null
    clientDetail.value = null
    detailError.value = null
    detailPending.value = false
  }

  watch(apiQuery, () => {
    if (selectedClientKey.value) {
      openClientDetail(selectedClientKey.value)
    }
  })

  return {
    period,
    customStart,
    customEnd,
    customRangeError,
    sortBy,
    wallet,
    searchInput,
    limit,
    offset,
    asOf,
    data,
    status,
    error,
    exportCsvUrl,
    selectedClientKey,
    clientDetail,
    detailPending,
    detailError,
    refresh,
    selectPreset,
    applyCustomRange,
    setSortBy,
    setWallet,
    setLimit,
    setPageOffset,
    setReferenceDate,
    openClientDetail,
    closeClientDetail,
  }
}
