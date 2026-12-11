<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { BarChart3, GitMerge, TrendingUp } from 'lucide-vue-next'
import type { ClientRankingItem, DailyPoint } from '#shared/types/analytics'
import {
  formatCompactFCFA,
  formatCurrencyFCFA,
  formatDateFr,
  formatNumberFr,
  formatPercent,
} from '#shared/utils/formatters'

const props = defineProps<{
  clients: ClientRankingItem[]
  dailySeries: DailyPoint[]
  sortBy: 'amount' | 'transactions'
}>()

const emit = defineEmits<{
  inspectClient: [clientKey: string]
}>()

const topTen = computed(() => props.clients.slice(0, 10))

const maxClientMetric = computed(() => {
  if (topTen.value.length === 0) return 1
  const values = topTen.value.map(c =>
    props.sortBy === 'transactions' ? c.transactionCount : c.totalAmount,
  )
  return Math.max(...values, 1)
})

function barWidthPercent(client: ClientRankingItem): number {
  const val = props.sortBy === 'transactions' ? client.transactionCount : client.totalAmount
  return Math.max(4, Math.round((val / maxClientMetric.value) * 100))
}

const maxDailyAmount = computed(() => {
  if (props.dailySeries.length === 0) return 1
  return Math.max(...props.dailySeries.map(d => d.amount), 1)
})

const peakDay = computed<DailyPoint | null>(() => {
  if (props.dailySeries.length === 0) return null
  let best = props.dailySeries[0]
  for (const pt of props.dailySeries) {
    if (pt.amount > best.amount) best = pt
  }
  return best.amount > 0 ? best : null
})

const dailyAverageAmount = computed(() => {
  if (props.dailySeries.length === 0) return 0
  const total = props.dailySeries.reduce((sum, pt) => sum + pt.amount, 0)
  return Math.round(total / props.dailySeries.length)
})

const averageLineHeightPercent = computed(() => {
  if (!dailyAverageAmount.value || !maxDailyAmount.value) return 0
  return Math.min(98, Math.max(4, Math.round((dailyAverageAmount.value / maxDailyAmount.value) * 100)))
})

const inspectedDayIndex = shallowRef<number | null>(null)

watch(
  () => props.dailySeries,
  () => {
    inspectedDayIndex.value = null
  },
)

const activeDay = computed<DailyPoint | null>(() => {
  if (props.dailySeries.length === 0) return null
  if (
    inspectedDayIndex.value !== null
    && props.dailySeries[inspectedDayIndex.value]
  ) {
    return props.dailySeries[inspectedDayIndex.value]
  }
  return peakDay.value ?? props.dailySeries[props.dailySeries.length - 1]
})
</script>

<template>
  <section aria-label="Visualisations analytiques" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <article class="panel-card rounded-xl p-4 sm:p-5 lg:col-span-7">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h2 class="flex items-center gap-2 text-base font-bold text-slate-950">
            <BarChart3 class="h-4 w-4 text-emerald-700" />
            <span>Top 10 des meilleurs clients</span>
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            Cliquez sur un client pour auditer ses libellés fusionnés et ses transactions.
          </p>
        </div>
        <span class="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600">
          {{ sortBy === 'transactions' ? 'Par volume de tx' : 'Par volume FCFA' }}
        </span>
      </div>

      <div v-if="topTen.length === 0" class="py-12 text-center text-sm text-slate-500">
        Aucune transaction réussie sur cette période pour les critères sélectionnés.
      </div>

      <ul v-else class="mt-4 flex flex-col gap-2.5">
        <li v-for="client in topTen" :key="client.clientKey">
          <button
            type="button"
            class="group w-full rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-slate-200 hover:bg-slate-50/90 focus-visible:outline-2 focus-visible:outline-emerald-700 cursor-pointer"
            @click="emit('inspectClient', client.clientKey)"
          >
            <div class="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <div class="flex min-w-0 items-center gap-2">
                <span
                  class="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-bold"
                  :class="
                    client.rank <= 3
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  "
                >
                  {{ client.rank }}
                </span>
                <span class="truncate font-semibold text-slate-900 group-hover:text-emerald-800">
                  {{ client.clientName }}
                </span>
                <span
                  v-if="client.clientCode"
                  class="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                >
                  #{{ client.clientCode }}
                </span>
                <span
                  v-if="client.rawLabels.length > 1"
                  class="hidden sm:inline-flex shrink-0 items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800"
                  :title="`Libellés regroupés : ${client.rawLabels.join(' + ')}`"
                >
                  <GitMerge class="h-3 w-3" />
                  {{ client.rawLabels.length }}
                </span>
              </div>

              <div class="flex shrink-0 items-baseline gap-2 tabular-figures">
                <span class="font-bold text-slate-950">
                  {{
                    sortBy === 'transactions'
                      ? `${formatNumberFr(client.transactionCount)} tx`
                      : formatCurrencyFCFA(client.totalAmount)
                  }}
                </span>
                <span class="w-12 text-right font-mono text-xs text-slate-500">
                  {{ formatPercent(client.sharePercent) }}
                </span>
              </div>
            </div>

            <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                class="h-full rounded-full bg-emerald-600 transition-all duration-300 group-hover:bg-emerald-700"
                :style="{ width: `${barWidthPercent(client)}%` }"
              />
            </div>
          </button>
        </li>
      </ul>
    </article>

    <article class="panel-card rounded-xl p-4 sm:p-5 lg:col-span-5 flex flex-col">
      <div>
        <div class="flex items-start justify-between gap-2">
          <div>
            <h2 class="flex items-center gap-2 text-base font-bold text-slate-950">
              <TrendingUp class="h-4 w-4 text-emerald-700" />
              <span>Dynamique journalière</span>
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              {{
                dailySeries.length <= 1
                  ? 'Synthèse de la journée sélectionnée'
                  : 'Survolez ou touchez une barre pour inspecter la journée'
              }}
            </p>
          </div>
        </div>

        <div
          v-if="activeDay"
          class="mt-4 rounded-lg border border-slate-200/80 bg-slate-50/90 p-3.5 tabular-figures"
        >
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span class="font-mono font-medium text-slate-700">{{ formatDateFr(activeDay.date) }}</span>
            <span>{{ formatNumberFr(activeDay.transactions) }} paiement(s)</span>
          </div>
          <div class="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <p class="text-lg font-bold text-slate-950">
              {{ formatCurrencyFCFA(activeDay.amount) }}
            </p>
            <p v-if="dailySeries.length > 1" class="text-xs text-slate-500">
              Moy. période : <span class="font-semibold text-slate-700">{{ formatCompactFCFA(dailyAverageAmount) }}/j</span>
            </p>
          </div>
        </div>
      </div>

      <div v-if="dailySeries.length === 0" class="flex-1 flex items-center justify-center py-12 text-center text-sm text-slate-500">
        Aucune donnée journalière.
      </div>

      <div v-else-if="dailySeries.length === 1" class="mt-4 flex-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 p-6 text-center">
        <p class="text-xs font-medium uppercase tracking-wider text-slate-500">
          Fenêtre d’un seul jour calendaire
        </p>
        <p class="mt-2 text-2xl font-bold text-emerald-800 tabular-figures">
          {{ formatCompactFCFA(dailySeries[0].amount) }}
        </p>
        <p class="mt-1 text-xs text-slate-600 tabular-figures">
          {{ formatNumberFr(dailySeries[0].transactions) }} transactions validées le {{ formatDateFr(dailySeries[0].date) }}
        </p>
      </div>

      <div v-else class="mt-5 flex-1 flex flex-col justify-end">
        <div
          class="relative flex min-h-48 lg:min-h-64 flex-1 items-end gap-1 border-b border-slate-200 pb-1 pt-4"
          role="img"
          aria-label="Histogramme journalier du chiffre d'affaires"
        >
          <div
            v-if="averageLineHeightPercent > 0"
            class="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-300"
            :style="{ bottom: `${averageLineHeightPercent}%` }"
          />
          <button
            v-for="(pt, idx) in dailySeries"
            :key="pt.date"
            type="button"
            class="group relative z-10 flex h-full flex-1 items-end focus:outline-none cursor-pointer"
            :aria-label="`${formatDateFr(pt.date)} : ${formatCurrencyFCFA(pt.amount)}`"
            @mouseenter="inspectedDayIndex = idx"
            @focus="inspectedDayIndex = idx"
            @click="inspectedDayIndex = idx"
          >
            <span
              class="w-full rounded-t transition-colors"
              :class="
                inspectedDayIndex === idx
                  ? 'bg-slate-900'
                  : peakDay?.date === pt.date
                    ? 'bg-emerald-600 group-hover:bg-slate-800'
                    : 'bg-emerald-500/65 group-hover:bg-emerald-700'
              "
              :style="{
                height: `${pt.amount > 0 ? Math.max(6, Math.round((pt.amount / maxDailyAmount) * 100)) : 2}%`,
              }"
            />
          </button>
        </div>

        <div class="mt-2.5 flex items-center justify-between font-mono text-[11px] text-slate-500">
          <span>{{ formatDateFr(dailySeries[0].date) }}</span>
          <span v-if="peakDay" class="text-emerald-800 font-medium">
            Pic : {{ formatDateFr(peakDay.date) }}
          </span>
          <span>{{ formatDateFr(dailySeries[dailySeries.length - 1].date) }}</span>
        </div>
      </div>
    </article>
  </section>
</template>
