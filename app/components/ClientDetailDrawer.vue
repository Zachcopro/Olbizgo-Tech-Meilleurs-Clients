<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { GitMerge, ShieldCheck, X } from 'lucide-vue-next'
import type { ClientDetailResponse } from '#shared/types/analytics'
import {
  formatCurrencyFCFA,
  formatDateRangeFr,
  formatDateTimeFr,
  formatNumberFr,
  formatPercent,
} from '#shared/utils/formatters'

const props = defineProps<{
  open: boolean
  detail: ClientDetailResponse | null
  pending: boolean
  error: string | null
}>()

const emit = defineEmits<{
  close: []
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})

watch(
  () => props.open,
  (isOpen) => {
    if (import.meta.client) {
      document.body.style.overflow = isOpen ? 'hidden' : ''
    }
  },
)

function labelShare(amount: number, total: number): number {
  if (!total) return 0
  return (amount / total) * 100
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-client-title"
    >
      <div
        class="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
        aria-hidden="true"
        @click="emit('close')"
      />

      <aside class="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <header class="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div class="min-w-0">
            <div v-if="detail" class="flex flex-wrap items-center gap-2">
              <span
                v-if="detail.client.rank > 0"
                class="rounded bg-emerald-700 px-2 py-0.5 font-mono text-xs font-bold text-white"
              >
                Rang #{{ detail.client.rank }}
              </span>
              <span
                v-if="detail.client.clientCode"
                class="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700"
              >
                Code {{ detail.client.clientCode }}
              </span>
            </div>

            <h2 id="drawer-client-title" class="mt-1.5 truncate text-lg font-bold text-slate-950">
              {{ detail?.client.clientName ?? 'Chargement du client…' }}
            </h2>

            <p v-if="detail" class="mt-0.5 text-xs text-slate-500">
              Période : {{ formatDateRangeFr(detail.period.startDate, detail.period.endDate) }}
            </p>
          </div>

          <button
            type="button"
            aria-label="Fermer le panneau de détail"
            class="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto p-5">
          <div v-if="pending && !detail" class="py-16 text-center text-sm text-slate-500">
            Chargement des transactions consolidées…
          </div>

          <div
            v-else-if="error"
            role="alert"
            class="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {{ error }}
          </div>

          <div v-else-if="detail" class="flex flex-col gap-5">
            <!-- Key metrics -->
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Volume encaissé
                </span>
                <p class="mt-1 text-base font-bold text-slate-950 tabular-figures">
                  {{ formatCurrencyFCFA(detail.client.totalAmount) }}
                </p>
              </div>

              <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Transactions
                </span>
                <p class="mt-1 text-base font-bold text-slate-950 tabular-figures">
                  {{ formatNumberFr(detail.client.transactionCount) }}
                </p>
              </div>

              <div class="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Taux de succès
                </span>
                <p class="mt-1 flex items-center gap-1.5 text-base font-bold text-emerald-800 tabular-figures">
                  <ShieldCheck class="h-4 w-4 text-emerald-700" />
                  {{ formatPercent(detail.client.successRate) }}
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500 tabular-figures">
                  {{
                    detail.client.failedCount > 0
                      ? `${formatNumberFr(detail.client.failedCount)} échec(s) exclu(s)`
                      : 'Aucun échec sur la période'
                  }}
                </p>
              </div>
            </div>

            <!-- Proof of CLIENT_NAME + XXX - CLIENT_NAME merge -->
            <section class="rounded-xl border border-emerald-200/90 bg-emerald-50/40 p-4">
              <h3 class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-950">
                <GitMerge class="h-4 w-4 text-emerald-700" />
                Consolidation des libellés bruts ({{ detail.client.labelBreakdown.length }})
              </h3>
              <p class="mt-1 text-xs text-slate-600">
                Répartition du chiffre d’affaires par libellé exact présent dans le fichier CSV sur la période :
              </p>

              <ul v-if="detail.client.labelBreakdown.length > 0" class="mt-3 flex flex-col gap-2.5">
                <li
                  v-for="item in detail.client.labelBreakdown"
                  :key="item.label"
                  class="rounded-lg border border-emerald-200/70 bg-white p-3"
                >
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="font-mono font-semibold text-slate-900">{{ item.label }}</span>
                    <span class="font-bold text-slate-950 tabular-figures">
                      {{ formatCurrencyFCFA(item.amount) }}
                    </span>
                  </div>
                  <div class="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-figures">
                    <span>{{ formatNumberFr(item.transactions) }} transaction(s)</span>
                    <span>{{ formatPercent(labelShare(item.amount, detail.client.totalAmount)) }}</span>
                  </div>
                </li>
              </ul>
              <p v-else class="mt-2 text-xs text-slate-500">
                Aucune transaction sur cette période.
              </p>
            </section>

            <!-- Wallet breakdown -->
            <section class="rounded-xl border border-slate-200 p-4">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-600">
                Répartition par opérateur Mobile Money
              </h3>
              <div class="mt-3 grid grid-cols-2 gap-3 text-xs tabular-figures">
                <div class="rounded-lg bg-orange-50/70 border border-orange-200/70 p-3">
                  <span class="font-semibold text-orange-950">Orange Money</span>
                  <p class="mt-1 text-sm font-bold text-slate-950">
                    {{ formatCurrencyFCFA(detail.client.wallets.orangeMoney.amount) }}
                  </p>
                  <p class="text-[11px] text-slate-600">
                    {{ formatNumberFr(detail.client.wallets.orangeMoney.transactions) }} paiements
                  </p>
                </div>

                <div class="rounded-lg bg-yellow-50/70 border border-yellow-200/80 p-3">
                  <span class="font-semibold text-yellow-950">MTN MoMo</span>
                  <p class="mt-1 text-sm font-bold text-slate-950">
                    {{ formatCurrencyFCFA(detail.client.wallets.mtnMomo.amount) }}
                  </p>
                  <p class="text-[11px] text-slate-600">
                    {{ formatNumberFr(detail.client.wallets.mtnMomo.transactions) }} paiements
                  </p>
                </div>
              </div>
            </section>

            <!-- Recent transactions -->
            <section>
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Derniers paiements réussis
                </h3>
                <span class="text-[11px] text-slate-500">
                  {{ detail.recentTransactions.length }} affiché(s)
                </span>
              </div>

              <div
                v-if="detail.recentTransactions.length === 0"
                class="mt-2 rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500"
              >
                Aucun paiement réussi sur cette plage.
              </div>

              <ul v-else class="mt-2.5 divide-y divide-slate-200 rounded-xl border border-slate-200">
                <li
                  v-for="tx in detail.recentTransactions"
                  :key="tx.id"
                  class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="inline-block h-2 w-2 rounded-full shrink-0"
                        :class="tx.wallet === 'orange-money' ? 'bg-orange-600' : 'bg-yellow-500'"
                      />
                      <span class="truncate font-mono font-medium text-slate-900">
                        {{ tx.rawLabel }}
                      </span>
                    </div>
                    <p class="mt-0.5 font-mono text-[11px] text-slate-500">
                      {{ formatDateTimeFr(tx.createdOn) }} · #{{ tx.id }}
                    </p>
                  </div>

                  <span class="shrink-0 font-bold text-slate-950 tabular-figures">
                    {{ formatCurrencyFCFA(tx.amount) }}
                  </span>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
