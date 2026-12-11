<script setup lang="ts">
import { computed } from 'vue'
import { Calendar, CheckCircle2, ChevronDown, Clock, RotateCcw } from 'lucide-vue-next'
import type { PeriodPreset, ResolvedPeriod } from '#shared/types/analytics'
import { formatDateFr, formatDateRangeFr } from '#shared/utils/formatters'

const props = defineProps<{
  activePreset: PeriodPreset
  resolvedPeriod?: ResolvedPeriod
  datasetMinDate?: string
  datasetMaxDate?: string
  customRangeError: string | null
  asOf: string
  loading?: boolean
}>()

const customStart = defineModel<string>('customStart', { required: true })
const customEnd = defineModel<string>('customEnd', { required: true })

const emit = defineEmits<{
  selectPreset: [preset: PeriodPreset]
  applyCustom: []
  changeAsOf: [nextAsOf: string]
}>()

const presets: ReadonlyArray<{ id: PeriodPreset; label: string; shortHint?: string }> = [
  { id: 'today', label: "Aujourd'hui" },
  { id: 'yesterday', label: 'Hier' },
  { id: 'last_week', label: 'Semaine dernière', shortHint: '7j' },
  { id: 'last_28_days', label: '28 derniers jours', shortHint: '28j' },
  { id: 'custom', label: 'Plage personnalisée' },
]

const formattedActiveRange = computed(() => {
  if (!props.resolvedPeriod) return 'Chargement de la période…'
  return formatDateRangeFr(props.resolvedPeriod.startDate, props.resolvedPeriod.endDate)
})

const dayCountLabel = computed(() => {
  const days = props.resolvedPeriod?.dayCount ?? 0
  if (!days) return ''
  return days === 1 ? '1 jour calendaire' : `${days} jours calendaires`
})

const showExportAnchorBanner = computed(() => {
  if (!props.datasetMaxDate || !props.resolvedPeriod) return false
  if (props.asOf) return true
  return props.resolvedPeriod.referenceDate > props.datasetMaxDate
})
</script>

<template>
  <section
    aria-label="Sélecteur de période d'analyse"
    class="panel-card rounded-xl p-4 sm:p-5"
  >
    <div class="flex flex-col gap-3">
      <!-- Sélecteur compact sur mobile (< 640px) -->
      <div class="sm:hidden">
        <label for="mobile-period-select" class="sr-only">
          Période d’analyse
        </label>
        <div class="relative">
          <Calendar class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
          <select
            id="mobile-period-select"
            :value="activePreset"
            class="w-full appearance-none rounded-lg border border-slate-300 bg-slate-900 py-2.5 pl-9 pr-9 text-sm font-semibold text-white shadow-xs focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/30 cursor-pointer"
            @change="emit('selectPreset', ($event.target as HTMLSelectElement).value as PeriodPreset)"
          >
            <option
              v-for="item in presets"
              :key="item.id"
              :value="item.id"
              class="bg-white text-slate-900"
            >
              {{ item.shortHint ? `${item.label} (${item.shortHint})` : item.label }}
            </option>
          </select>
          <ChevronDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
        </div>
      </div>

      <!-- Boutons directs sur tablette & desktop (>= 640px) -->
      <div class="hidden sm:flex flex-wrap items-center gap-1.5" role="group" aria-label="Périodes prédéfinies">
        <button
          v-for="item in presets"
          :key="item.id"
          type="button"
          :aria-pressed="activePreset === item.id"
          class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 cursor-pointer"
          :class="
            activePreset === item.id
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-950'
          "
          @click="emit('selectPreset', item.id)"
        >
          <Calendar v-if="item.id === 'custom'" class="h-3.5 w-3.5 opacity-80" />
          <span>{{ item.label }}</span>
          <span
            v-if="item.shortHint"
            class="rounded px-1.5 py-0.5 font-mono text-[11px]"
            :class="
              activePreset === item.id
                ? 'bg-white/15 text-slate-100'
                : 'bg-slate-200/90 text-slate-600'
            "
          >
            {{ item.shortHint }}
          </span>
        </button>
      </div>

      <div
        v-if="resolvedPeriod"
        class="flex flex-wrap items-center gap-2 text-xs text-slate-600"
      >
        <span class="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-800">
          <Clock class="h-3.5 w-3.5 text-emerald-700 shrink-0" />
          <span class="tabular-figures whitespace-nowrap">{{ formattedActiveRange }}</span>
          <span v-if="dayCountLabel" class="text-slate-400">·</span>
          <span v-if="dayCountLabel" class="text-slate-600 whitespace-nowrap">{{ dayCountLabel }}</span>
        </span>

        <span
          v-if="resolvedPeriod.preset === 'last_week' || resolvedPeriod.preset === 'last_28_days'"
          class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 class="h-3.5 w-3.5 text-emerald-700 shrink-0" />
          Journée en cours ({{ formatDateFr(resolvedPeriod.referenceDate) }}) exclue
        </span>
      </div>
    </div>

    <form
      v-if="activePreset === 'custom'"
      class="mt-4 border-t border-slate-200/80 pt-4"
      @submit.prevent="emit('applyCustom')"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end lg:gap-3">
        <div class="flex flex-col gap-1">
          <label for="custom-start-date" class="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Date de début
          </label>
          <input
            id="custom-start-date"
            v-model="customStart"
            type="date"
            :min="datasetMinDate"
            :max="customEnd || datasetMaxDate"
            required
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          >
        </div>

        <div class="flex flex-col gap-1">
          <label for="custom-end-date" class="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Date de fin
          </label>
          <input
            id="custom-end-date"
            v-model="customEnd"
            type="date"
            :min="customStart || datasetMinDate"
            :max="datasetMaxDate"
            required
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          >
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 cursor-pointer sm:col-span-2 lg:w-auto"
        >
          Appliquer la plage
        </button>

        <p
          v-if="datasetMinDate && datasetMaxDate"
          class="text-xs text-slate-500 sm:col-span-2 lg:ml-auto lg:pb-2"
        >
          Export disponible du <span class="font-mono text-slate-700">{{ formatDateFr(datasetMinDate) }}</span> au <span class="font-mono text-slate-700">{{ formatDateFr(datasetMaxDate) }}</span>
        </p>
      </div>

      <p
        v-if="customRangeError"
        role="alert"
        class="mt-2.5 text-xs font-medium text-red-700"
      >
        {{ customRangeError }}
      </p>
    </form>

    <div
      v-if="showExportAnchorBanner && datasetMaxDate"
      class="mt-3.5 flex flex-col gap-2 rounded-lg border border-amber-200/90 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
    >
      <p v-if="!asOf">
        La date système dépasse la dernière transaction de l’export (<span class="font-mono font-semibold">{{ formatDateFr(datasetMaxDate) }}</span>). Vous pouvez ancrer « Aujourd’hui » sur la date de l’export pour tester les vues relatives.
      </p>
      <p v-else>
        Date de référence fixée au <span class="font-mono font-semibold">{{ formatDateFr(asOf) }}</span> (fin de l’export CSV).
      </p>

      <button
        v-if="!asOf"
        type="button"
        class="inline-flex items-center gap-1.5 self-start rounded-md bg-amber-900 px-2.5 py-1 font-medium text-white hover:bg-amber-950 cursor-pointer sm:self-auto shrink-0"
        @click="emit('changeAsOf', datasetMaxDate)"
      >
        Tester au {{ formatDateFr(datasetMaxDate) }}
      </button>
      <button
        v-else
        type="button"
        class="inline-flex items-center gap-1.5 self-start rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer sm:self-auto shrink-0"
        @click="emit('changeAsOf', '')"
      >
        <RotateCcw class="h-3 w-3" />
        Revenir à la date système
      </button>
    </div>
  </section>
</template>
