<script setup lang="ts">
// Hassan Adel's Arabic calligraphy signature, vectorised from the logo of the
// previous portfolio. Two SVG files so each theme gets the right ink colour;
// they're tiny, cached, and keep the page HTML light.
withDefaults(defineProps<{ class?: string }>(), {
  class: 'h-8 w-auto',
})
</script>

<template>
  <span class="inline-flex shrink-0" aria-hidden="true">
    <img src="/logo-light.svg" alt="" width="946" height="378" :class="class" class="dark:hidden" decoding="async">
    <img src="/logo-dark.svg" alt="" width="946" height="378" :class="class" class="hidden dark:block" decoding="async">
  </span>
</template>
