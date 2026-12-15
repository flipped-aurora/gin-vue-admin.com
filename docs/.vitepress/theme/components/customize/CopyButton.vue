<script setup>
import { onUnmounted, ref } from 'vue'

const props = defineProps({ text: String, label: String })
const feedback = ref('')
let timer

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
    feedback.value = '已复制'
  } catch {
    feedback.value = '请手动复制'
  }
  clearTimeout(timer)
  timer = setTimeout(() => { feedback.value = '' }, 2400)
}
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <button type="button" class="copy-btn" aria-live="polite" @click="copy">
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
      <rect x="5" y="5" width="9" height="9" rx="1.5"/>
      <path d="M10 5V2H2v8h3"/>
    </svg>
    {{ feedback || label }}
  </button>
</template>

<style scoped>
.copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid var(--outline);
  border-radius: 4px;
  font-size: var(--caption);
  font-weight: 500;
  background: var(--gva-bg-base);
}
.copy-btn:hover { color: var(--gva-primary); border-color: currentColor; }
</style>
