<script setup>
import { nextTick, ref, watch } from 'vue'
import { productTypes, toggleProduct } from './request.mjs'

const selected = defineModel({ type: Array, required: true })
const open = ref(false)
const root = ref(null)
const trigger = ref(null)
const menu = ref(null)

function close() {
  open.value = false
  trigger.value.focus({ preventScroll: true })
}

function closeOutside(event) {
  if (!root.value.contains(event.target)) open.value = false
}

watch(open, (expanded, _, onCleanup) => {
  if (!expanded) return
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('focusin', closeOutside)
  onCleanup(() => {
    document.removeEventListener('pointerdown', closeOutside)
    document.removeEventListener('focusin', closeOutside)
  })
  // 等 v-show 恢复菜单高度，再将底部操作栏滚入视口。
  nextTick(() => menu.value?.scrollIntoView({ block: 'nearest' }))
})

async function moveFocus(direction) {
  open.value = true
  await nextTick()
  const options = [...menu.value.querySelectorAll('input')]
  const index = options.indexOf(document.activeElement)
  const next = index < 0 ? (direction > 0 ? 0 : options.length - 1) : index + direction
  options[(next + options.length) % options.length].focus()
}
</script>

<template>
  <div ref="root" class="picker" @keydown.esc="close"
       @keydown.down.prevent="moveFocus(1)" @keydown.up.prevent="moveFocus(-1)">
    <button
      id="product" ref="trigger" type="button" class="trigger"
      aria-labelledby="product-label product-value" aria-describedby="product-hint"
      :aria-expanded="open" aria-controls="product-menu" @click="open = !open"
    >
      <span id="product-value" :class="{ placeholder: !selected.length }">
        {{ selected.length ? selected.join('、') : '请选择产品类型（可多选）' }}
      </span>
    </button>
    <div v-show="open" id="product-menu" ref="menu" class="dropdown">
      <div class="options" role="group" aria-labelledby="product-label">
        <label v-for="[name, hint] in productTypes" :key="name" :class="{ checked: selected.includes(name) }">
          <input type="checkbox" :checked="selected.includes(name)" @change="selected = toggleProduct(selected, name)">
          <span>{{ name }}<small>{{ hint }}</small></span>
        </label>
      </div>
      <div class="toolbar">
        <span aria-live="polite">已选 {{ selected.length }} 项</span>
        <button type="button" :disabled="!selected.length" @click="selected = []">清空</button>
        <button type="button" class="done" @click="close">完成</button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.picker {
  position: relative;
  margin-top: 12px;
}
.trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 50px;
  padding: 10px 16px 10px 14px;
  text-align: left;
  border: 1px solid var(--outline);
  border-radius: 3px;
  color: var(--ink);
  .placeholder { color: var(--muted); }
  &::after {
    content: '';
    flex: none;
    width: 7px;
    height: 7px;
    margin-left: auto;
    border: solid var(--muted);
    border-width: 0 1px 1px 0;
    transform: rotate(45deg);
  }
  &:focus-visible, &[aria-expanded=true] {
    border-color: var(--gva-primary);
    box-shadow: 0 0 0 3px var(--gva-primary-soft);
  }
  &[aria-expanded=true] {
    &::after { transform: rotate(225deg); }
    span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  }
}
.dropdown {
  position: absolute;
  z-index: 2;
  inset: calc(100% + 6px) 0 auto;
  scroll-margin-block: 12px;
  border: 1px solid var(--outline);
  border-radius: 6px;
  background: var(--gva-bg-base);
  box-shadow: var(--gva-shadow);
  font-size: var(--small);
}
.options {
  max-height: min(42vh, 24em);
  overflow-y: auto;
  overscroll-behavior: contain;
  label {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    cursor: pointer;
    font-weight: 500;
    &:hover { background: var(--tint); }
    &.checked { background: var(--gva-primary-soft); color: var(--gva-primary); }
    &:focus-within { box-shadow: inset 3px 0 var(--gva-primary); }
  }
  input { flex: none; width: 17px; height: 17px; accent-color: var(--gva-primary); cursor: pointer; }
  small { display: block; color: var(--muted); font-size: var(--caption); font-weight: 400; }
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  span { margin-right: auto; }
  button { min-height: 34px; }
  button:disabled { opacity: .55; cursor: default; }
  .done { padding: 0 16px; background: var(--vp-c-brand); color: white; border-radius: 4px; }
  .done:hover { background: var(--vp-c-brand-dark); }
}
@media (min-width: 2560px) {
  .trigger { min-height: 66px; }
}
</style>
