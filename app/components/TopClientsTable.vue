<script setup lang="ts">
import { computed } from 'vue'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  GitMerge,
  Search,
  X,
} from 'lucide-vue-next'
import type { ClientRankingItem, SortField, WalletFilter } from '#shared/types/analytics'
import {
  formatCompactFCFA,
  formatCurrencyFCFA,
  formatDateTimeFr,
  formatNumberFr,
  formatPercent,
} from '#shared/utils/formatters'

const props = defineProps<{
  clients: ClientRankingItem[]
  sortBy: SortField
  wallet: WalletFilter
  limit: number
  offset: number
  total: number
  exportCsvUrl: string
  loading?: boolean
}>()

const searchQuery = defineModel<string>('search', { required: true })

const emit = defineEmits<{
  changeSort: [sort: SortField]
  changeWallet: [wallet: WalletFilter]
  changeLimit: [limit: number]
  changeOffset: [offset: number]
  inspectClient: [clientKey: string]
}>()

const walletOptions: ReadonlyArray<{ id: WalletFilter; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'orange-money', label: 'Orange Money' },
  { id: 'mtn-momo', label: 'MTN MoMo' },
]

const limitOptions = [10, 20, 50, 100] as const

const rangeStart = computed(() => (props.total === 0 ? 0 : props.offset + 1))
const rangeEnd = computed(() => Math.min(props.offset + props.clients.length, props.total))
const hasPrev = computed(() => props.offset > 0)
const hasNext = computed(() => props.offset + props.limit < props.total)

function orangeRatio(client: ClientRankingItem): number {
  if (!client.totalAmount) return 0
  return Math.round((client.wallets.orangeMoney.amount / client.totalAmount) * 100)
}

function mtnRatio(client: ClientRankingItem): number {
  if (!client.totalAmount) return 0
  return Math.max(0, 100 - orangeRatio(client))
}
</script>

<template>
  <section aria-label="Classement détaillé des meilleurs clients" class="panel-card rounded-xl overflow-hidden">
    <div class="border-b border-slate-200/80 p-4 sm:p-5">
      <div class="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 class="text-base font-bold text-slate-950">
            Classement consolidé des clients
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            Regroupement automatique des comptes avec ou sans préfixe numérique d’identification.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <a
            :href="exportCsvUrl"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <Download class="h-3.5 w-3.5 text-emerald-700" />
            Exporter CSV
          </a>
        </div>
      </div>

      <div class="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div class="relative flex-1 max-w-md">
          <label for="client-search-input" class="sr-only">Rechercher un client ou un code</label>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="client-search-input"
            v-model="searchQuery"
            type="search"
            placeholder="Rechercher un client ou un code (ex. DINOSAT, 68)…"
            class="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          >
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Effacer la recherche"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            @click="searchQuery = ''"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Filtrer par opérateur">
            <button
              v-for="opt in walletOptions"
              :key="opt.id"
              type="button"
              :aria-pressed="wallet === opt.id"
              class="rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
              :class="
                wallet === opt.id
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="emit('changeWallet', opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>

          <label class="sr-only" for="sort-by-select">Critère de tri</label>
          <select
            id="sort-by-select"
            :value="sortBy"
            class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
            @change="emit('changeSort', ($event.target as HTMLSelectElement).value as SortField)"
          >
            <option value="amount">Tri : Volume FCFA</option>
            <option value="transactions">Tri : Transactions</option>
          </select>

          <label class="sr-only" for="limit-select">Nombre de lignes</label>
          <select
            id="limit-select"
            :value="limit"
            class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
            @change="emit('changeLimit', Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="size in limitOptions" :key="size" :value="size">
              Top {{ size }}
            </option>
          </select>
        </div>
      </div>
    </div>

    <div v-if="clients.length === 0" class="px-6 py-14 text-center">
      <p class="text-sm font-medium text-slate-800">Aucun client trouvé sur cette période</p>
      <p class="mt-1 text-xs text-slate-500">
        Essayez d’élargir la plage calendaire ou de réinitialiser les filtres de recherche.
      </p>
    </div>

    <template v-else>
      <!-- Desktop Table -->
      <div class="hidden md:block overflow-x-auto">
        <table class="w-full border-collapse text-left text-sm">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th scope="col" class="py-3 pl-5 pr-3 w-16">Rang</th>
              <th scope="col" class="px-3 py-3">Client &amp; Identifiants</th>
              <th scope="col" class="px-3 py-3 text-right">Montant encaissé</th>
              <th scope="col" class="px-3 py-3 text-right">Paiements</th>
              <th scope="col" class="px-3 py-3 text-right">Part CA</th>
              <th scope="col" class="px-3 py-3 w-44 whitespace-nowrap">Opérateurs</th>
              <th scope="col" class="py-3 pl-3 pr-5 text-right">Dernier paiement</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200/75">
            <tr
              v-for="client in clients"
              :key="client.clientKey"
              tabindex="0"
              role="button"
              :aria-label="`Inspecter le détail de ${client.clientName}`"
              class="group transition-colors hover:bg-emerald-50/40 focus-visible:bg-emerald-50/60 focus-visible:outline-none cursor-pointer"
              @click="emit('inspectClient', client.clientKey)"
              @keydown.enter.prevent="emit('inspectClient', client.clientKey)"
              @keydown.space.prevent="emit('inspectClient', client.clientKey)"
            >
              <td class="py-3.5 pl-5 pr-3">
                <span
                  class="inline-flex h-6 min-w-7 items-center justify-center rounded-md px-1.5 font-mono text-xs font-bold"
                  :class="
                    client.rank === 1
                      ? 'bg-emerald-700 text-white'
                      : client.rank <= 3
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-700'
                  "
                >
                  #{{ client.rank }}
                </span>
              </td>

              <td class="px-3 py-3.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold text-slate-950 group-hover:text-emerald-800">
                    {{ client.clientName }}
                  </span>
                  <span
                    v-if="client.clientCode"
                    class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600"
                  >
                    Code {{ client.clientCode }}
                  </span>
                  <span
                    v-if="client.rawLabels.length > 1"
                    class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                  >
                    <GitMerge class="h-3 w-3" />
                    {{ client.rawLabels.length }} libellés fusionnés
                  </span>
                </div>
                <p v-if="client.rawLabels.length > 1" class="mt-0.5 font-mono text-[11px] text-slate-500">
                  {{ client.rawLabels.join(' · ') }}
                </p>
              </td>

              <td class="px-3 py-3.5 text-right font-bold text-slate-950 tabular-figures">
                {{ formatCurrencyFCFA(client.totalAmount) }}
              </td>

              <td class="px-3 py-3.5 text-right tabular-figures">
                <span class="font-semibold text-slate-900">{{ formatNumberFr(client.transactionCount) }}</span>
                <span class="block text-[11px] text-slate-500">
                  Moy. {{ formatCompactFCFA(client.averageAmount) }} ·
                  <span :class="client.successRate >= 80 ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'">
                    {{ formatPercent(client.successRate) }} OK
                  </span>
                </span>
              </td>

              <td class="px-3 py-3.5 text-right font-mono text-xs font-medium text-slate-700 tabular-figures">
                {{ formatPercent(client.sharePercent) }}
              </td>

              <td class="px-3 py-3.5">
                <div class="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    class="bg-orange-600"
                    :style="{ width: `${orangeRatio(client)}%` }"
                  />
                  <div
                    class="bg-yellow-500"
                    :style="{ width: `${mtnRatio(client)}%` }"
                  />
                </div>
                <div class="mt-1 flex justify-between font-mono text-[11px] text-slate-500 tabular-figures">
                  <span>OM {{ orangeRatio(client) }}%</span>
                  <span>MTN {{ mtnRatio(client) }}%</span>
                </div>
              </td>

              <td class="py-3.5 pl-3 pr-5 text-right font-mono text-xs text-slate-600 tabular-figures">
                {{ formatDateTimeFr(client.lastTransactionAt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile Cards (< md) -->
      <div class="divide-y divide-slate-200/80 md:hidden">
        <button
          v-for="client in clients"
          :key="client.clientKey"
          type="button"
          class="w-full p-4 text-left transition-colors active:bg-slate-100 hover:bg-slate-50 cursor-pointer"
          @click="emit('inspectClient', client.clientKey)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  class="inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono text-xs font-bold"
                  :class="
                    client.rank <= 3
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  "
                >
                  #{{ client.rank }}
                </span>
                <span class="font-bold text-slate-950 break-words">
                  {{ client.clientName }}
                </span>
                <span
                  v-if="client.clientCode"
                  class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                >
                  #{{ client.clientCode }}
                </span>
              </div>

              <span
                v-if="client.rawLabels.length > 1"
                class="mt-1.5 inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
              >
                <GitMerge class="h-3 w-3" />
                {{ client.rawLabels.join(' + ') }}
              </span>
            </div>

            <div class="text-right shrink-0 tabular-figures">
              <p class="font-bold text-slate-950 text-sm">
                {{ formatCurrencyFCFA(client.totalAmount) }}
              </p>
              <p class="text-xs text-slate-500">
                {{ formatNumberFr(client.transactionCount) }} tx · {{ formatPercent(client.sharePercent) }} ·
                <span :class="client.successRate >= 80 ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'">
                  {{ formatPercent(client.successRate) }} OK
                </span>
              </p>
            </div>
          </div>

          <div class="mt-3 flex items-center gap-3">
            <div class="flex h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div class="bg-orange-600" :style="{ width: `${orangeRatio(client)}%` }" />
              <div class="bg-yellow-500" :style="{ width: `${mtnRatio(client)}%` }" />
            </div>
            <span class="font-mono text-[11px] text-emerald-800 font-medium shrink-0">
              Détails →
            </span>
          </div>
        </button>
      </div>

      <!-- Pagination Footer -->
      <div class="flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p class="tabular-figures">
          Affichage de <span class="font-semibold text-slate-900">{{ rangeStart }}</span> à
          <span class="font-semibold text-slate-900">{{ rangeEnd }}</span> sur
          <span class="font-semibold text-slate-900">{{ formatNumberFr(total) }}</span> clients actifs
        </p>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="!hasPrev || loading"
            class="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            @click="emit('changeOffset', Math.max(0, offset - limit))"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            Précédent
          </button>
          <button
            type="button"
            :disabled="!hasNext || loading"
            class="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            @click="emit('changeOffset', offset + limit)"
          >
            Suivant
            <ChevronRight class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </template>
  </section>
</template>
