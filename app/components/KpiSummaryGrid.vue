<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Banknote, CheckCheck, Smartphone, Users } from 'lucide-vue-next'
import type { TopClientsSummary } from '#shared/types/analytics'
import {
  formatCompactFCFA,
  formatCurrencyFCFA,
  formatNumberFr,
  formatPercent,
} from '#shared/utils/formatters'

const props = defineProps<{
  summary: TopClientsSummary
  dayCount: number
}>()

const dailyAverageAmount = computed(() => {
  if (!props.dayCount || props.dayCount < 1) return 0
  return Math.round(props.summary.totalAmount / props.dayCount)
})

const dailyAverageTx = computed(() => {
  if (!props.dayCount || props.dayCount < 1) return 0
  return Math.round(props.summary.totalTransactions / props.dayCount)
})

const averagePerClient = computed(() => {
  if (!props.summary.activeClients) return 0
  return Math.round(props.summary.totalAmount / props.summary.activeClients)
})

const orangeShare = computed(() => {
  if (!props.summary.totalAmount) return 0
  return (props.summary.wallets.orangeMoney.amount / props.summary.totalAmount) * 100
})

const mtnShare = computed(() => {
  if (!props.summary.totalAmount) return 0
  return (props.summary.wallets.mtnMomo.amount / props.summary.totalAmount) * 100
})
</script>

<template>
  <section aria-label="Indicateurs clés de la période" class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
    <article class="panel-card rounded-xl p-4 sm:p-5 border-l-4 border-l-emerald-700">
      <div class="flex items-center justify-between text-slate-500">
        <span class="text-xs font-semibold uppercase tracking-wider">Volume encaissé</span>
        <span class="rounded-lg bg-emerald-50 p-2 text-emerald-700">
          <Banknote class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-figures">
        {{ formatCurrencyFCFA(summary.totalAmount) }}
      </p>
      <p class="mt-1.5 flex items-center gap-1 text-xs text-slate-600 tabular-figures">
        <ArrowUpRight class="h-3.5 w-3.5 text-emerald-700 shrink-0" />
        <span>Moy. {{ formatCompactFCFA(dailyAverageAmount) }} / jour</span>
      </p>
    </article>

    <article class="panel-card rounded-xl p-4 sm:p-5">
      <div class="flex items-center justify-between text-slate-500">
        <span class="text-xs font-semibold uppercase tracking-wider">Transactions réussies</span>
        <span class="rounded-lg bg-slate-100 p-2 text-slate-700">
          <CheckCheck class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-figures">
        {{ formatNumberFr(summary.totalTransactions) }}
      </p>
      <p class="mt-1.5 text-xs text-slate-600 tabular-figures">
        Panier moyen : <span class="font-semibold text-slate-800">{{ formatCurrencyFCFA(summary.averageAmount) }}</span>
        <span v-if="dayCount > 1" class="text-slate-400"> · {{ formatNumberFr(dailyAverageTx) }}/j</span>
      </p>
    </article>

    <article class="panel-card rounded-xl p-4 sm:p-5">
      <div class="flex items-center justify-between text-slate-500">
        <span class="text-xs font-semibold uppercase tracking-wider">Clients actifs</span>
        <span class="rounded-lg bg-slate-100 p-2 text-slate-700">
          <Users class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-figures">
        {{ formatNumberFr(summary.activeClients) }}
      </p>
      <p class="mt-1.5 text-xs text-slate-600 tabular-figures">
        CA moy. / client : <span class="font-semibold text-slate-800">{{ formatCompactFCFA(averagePerClient) }}</span>
      </p>
    </article>

    <article class="panel-card rounded-xl p-4 sm:p-5">
      <div class="flex items-center justify-between text-slate-500">
        <span class="text-xs font-semibold uppercase tracking-wider">Mix Mobile Money</span>
        <span class="rounded-lg bg-slate-100 p-2 text-slate-700">
          <Smartphone class="h-4 w-4" />
        </span>
      </div>

      <div class="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          class="bg-orange-600 transition-all duration-300"
          :style="{ width: `${orangeShare}%` }"
          :title="`Orange Money : ${formatPercent(orangeShare)}`"
        />
        <div
          class="bg-yellow-500 transition-all duration-300"
          :style="{ width: `${mtnShare}%` }"
          :title="`MTN MoMo : ${formatPercent(mtnShare)}`"
        />
      </div>

      <div class="mt-2.5 grid grid-cols-2 gap-2 text-xs tabular-figures">
        <div>
          <div class="flex items-center gap-1.5 text-slate-600">
            <span class="h-2 w-2 rounded-full bg-orange-600 shrink-0" />
            <span class="font-medium text-slate-800">Orange</span>
            <span class="text-slate-500">{{ formatPercent(orangeShare) }}</span>
          </div>
          <p class="mt-0.5 font-semibold text-slate-900">
            {{ formatCompactFCFA(summary.wallets.orangeMoney.amount) }}
          </p>
        </div>

        <div>
          <div class="flex items-center gap-1.5 text-slate-600">
            <span class="h-2 w-2 rounded-full bg-yellow-500 shrink-0" />
            <span class="font-medium text-slate-800">MTN</span>
            <span class="text-slate-500">{{ formatPercent(mtnShare) }}</span>
          </div>
          <p class="mt-0.5 font-semibold text-slate-900">
            {{ formatCompactFCFA(summary.wallets.mtnMomo.amount) }}
          </p>
        </div>
      </div>
    </article>
  </section>
</template>
