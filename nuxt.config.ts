import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'Olbizgo Tech · Meilleurs Clients',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ],
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: 'Tableau de bord analytique et API REST d’identification des meilleurs clients Olbizgo Tech sur une période donnée.',
        },
      ],
    },
  },
  runtimeConfig: {
    transactionsCsvPath: process.env.TRANSACTIONS_CSV_PATH || '',
    referenceDate: process.env.REFERENCE_DATE || '',
  },
})
