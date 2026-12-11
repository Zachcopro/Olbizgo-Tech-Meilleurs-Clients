<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, Database, RefreshCw } from 'lucide-vue-next'
import { formatDateFr } from '#shared/utils/formatters'

const {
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
} = useTopClients()

const isLoading = computed(() => status.value === 'pending')
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="border-b border-slate-200/90 bg-white">
      <div class="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 font-mono text-sm font-bold tracking-tight text-emerald-400">
            ik
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                OlbizTech · Meilleurs Clients
              </h1>
              <span class="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                Paiements validés
              </span>
            </div>
            <p class="text-xs text-slate-500">
              Suivi consolidé des encaissements Mobile Money par client
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span
            v-if="data?.dataset.minDate && data?.dataset.maxDate"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-700"
          >
            <Database class="h-3.5 w-3.5 text-emerald-700" />
            Export : {{ formatDateFr(data.dataset.minDate) }} – {{ formatDateFr(data.dataset.maxDate) }}
          </span>

          <button
            type="button"
            :disabled="isLoading"
            aria-label="Actualiser les données"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            @click="refresh()"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': isLoading }" />
            Actualiser
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
      <PeriodSelector
        v-model:custom-start="customStart"
        v-model:custom-end="customEnd"
        :active-preset="period"
        :resolved-period="data?.period"
        :dataset-min-date="data?.dataset.minDate"
        :dataset-max-date="data?.dataset.maxDate"
        :custom-range-error="customRangeError"
        :as-of="asOf"
        :loading="isLoading"
        @select-preset="selectPreset"
        @apply-custom="applyCustomRange"
        @change-as-of="setReferenceDate"
      />

      <div
        v-if="error"
        role="alert"
        class="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
      >
        <AlertCircle class="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
        <div>
          <p class="font-semibold">Impossible de récupérer le classement</p>
          <p class="mt-0.5 text-xs text-red-800">
            {{ error.data?.error || error.message }}
          </p>
        </div>
      </div>

      <template v-if="data">
        <div
          class="flex flex-col gap-5 transition-opacity duration-150"
          :class="{ 'opacity-65': isLoading }"
        >
          <KpiSummaryGrid
            :summary="data.summary"
            :day-count="data.period.dayCount"
          />

          <AnalyticsCharts
            :clients="data.clients"
            :daily-series="data.summary.dailySeries"
            :sort-by="sortBy"
            @inspect-client="openClientDetail"
          />

          <TopClientsTable
            v-model:search="searchInput"
            :clients="data.clients"
            :sort-by="sortBy"
            :wallet="wallet"
            :limit="limit"
            :offset="offset"
            :total="data.pagination.total"
            :export-csv-url="exportCsvUrl"
            :loading="isLoading"
            @change-sort="setSortBy"
            @change-wallet="setWallet"
            @change-limit="setLimit"
            @change-offset="setPageOffset"
            @inspect-client="openClientDetail"
          />
        </div>
      </template>
    </main>

    <footer class="mt-8 border-t border-slate-200/80 bg-white py-4">
      <div class="mx-auto flex max-w-7xl flex-col gap-1.5 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>
          OlbizTech Analytics · Consolidation des paiements Mobile Money
        </p>
        <p class="font-mono">
          Paiements validés uniquement (Success) · Devise : FCFA (XAF)
        </p>
      </div>
    </footer>

    <ClientDetailDrawer
      :open="Boolean(selectedClientKey)"
      :detail="clientDetail"
      :pending="detailPending"
      :error="detailError"
      @close="closeClientDetail"
    />
  </div>
</template>
