<script setup lang="ts">
const { t } = useI18n()
const client = useSupabaseClient()

const { data: projects, status, error, refresh } = await useAsyncData(
  'portfolio-projects',
  () => fetchPublishedProjects(client),
)

useSeoMeta({
  title: () => t('portfolio.seoTitle'),
  description: () => t('portfolio.seoDescription'),
})
</script>

<template>
  <div>
    <PagesPortfolioHero />

    <div class="mx-auto max-w-content px-6 py-10 sm:px-10">
      <PagesPortfolioProjectsGrid
        :status="status"
        :error="error"
        :projects="projects"
        @retry="refresh()"
      />
    </div>
  </div>
</template>
