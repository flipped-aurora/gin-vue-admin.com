<template>
  <section class="gva-stage-wrap relative mt-0 z-10 pt-2 px-6 pb-20 min-[861px]:bg-[linear-gradient(to_bottom,#F9F9F9_67%,transparent_67%)] min-[861px]:dark:bg-[linear-gradient(to_bottom,var(--gva-bg-base)_67%,transparent_67%)] max-[860px]:mt-0 max-[860px]:bg-[var(--gva-bg-base)] max-[860px]:pt-5 max-[860px]:px-4 max-[860px]:pb-0">
    <div class="gva-stage-card max-w-[860px] min-[2560px]:max-w-[1100px] mx-auto p-4 bg-white rounded-2xl shadow-[shadow:var(--gva-shadow-sm)] dark:bg-[var(--gva-bg-dark-soft)] max-[860px]:rounded-[14px]">
      <!-- 标题行：左对齐，红底 YouTube 图标 + 文案 -->
      <div class="flex items-center gap-2.5 mb-2.5 max-[860px]:mb-3">
        <span class="inline-flex items-center justify-center shrink-0" aria-hidden="true">
          <svg class="block w-[22px] h-[16px]" viewBox="0 0 24 17" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M23.5 2.66A3.01 3.01 0 0 0 21.38.53C19.5 0 12 0 12 0S4.5 0 2.62.53A3.01 3.01 0 0 0 .5 2.66C0 4.55 0 8.5 0 8.5s0 3.95.5 5.84a3.01 3.01 0 0 0 2.12 2.13C4.5 17 12 17 12 17s7.5 0 9.38-.53a3.01 3.01 0 0 0 2.12-2.13c.5-1.89.5-5.84.5-5.84s0-3.95-.5-5.84Z" fill="#FF0000" />
            <path d="M9.6 12.14 15.84 8.5 9.6 4.86v7.28Z" fill="#FFFFFF" />
          </svg>
        </span>
        <span class="text-[14px] font-medium text-[var(--gva-text-strong)] max-[860px]:font-semibold">观看视频演示</span>
      </div>

      <!-- 视频封面 + 遮罩层 + 播放按钮 -->
      <div
        class="group relative w-full aspect-[16/9] rounded-[4px] overflow-hidden bg-[#eef1f6] dark:bg-[#0b101e] cursor-pointer max-[860px]:rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gva-primary)]"
        role="button"
        tabindex="0"
        aria-label="播放视频演示"
        @click="open = true"
        @keydown.enter.prevent="open = true"
        @keydown.space.prevent="open = true"
      >
        <!-- 浅色模式封面 -->
        <img
          :src="lightCover"
          alt="Gin-Vue-Admin 3.0 从业务系统到AI能力平台"
          class="block dark:hidden w-full h-full object-cover select-none transition-transform duration-500 ease-out group-hover:scale-[1.015]"
          draggable="false"
        />
        <!-- 暗黑模式封面 -->
        <img
          :src="darkCover"
          alt="Gin-Vue-Admin 3.0 从业务系统到AI能力平台"
          class="hidden dark:block w-full h-full object-cover select-none transition-transform duration-500 ease-out group-hover:scale-[1.015]"
          draggable="false"
        />

        <!-- 透明度 70% 遮罩层（浅色模式为黑色，暗黑模式为白色） -->
        <div
          class="absolute inset-0 bg-black/30 dark:bg-white/30 transition-colors duration-200 group-hover:bg-black/20 dark:group-hover:bg-white/20"
          aria-hidden="true"
        ></div>

        <!-- 居中播放按钮 -->
        <button
          type="button"
          class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[68px] h-[68px] rounded-full border border-white/60 dark:border-white/25 cursor-pointer bg-white/90 dark:bg-[#0d1320]/85 backdrop-blur-md grid place-items-center shadow-[0_12px_32px_rgba(15,23,42,0.28)] transition-[transform,box-shadow,background-color] duration-200 group-hover:scale-[1.08] group-hover:shadow-[0_16px_40px_rgba(15,23,42,0.36)] max-[860px]:w-12 max-[860px]:h-12"
          aria-label="播放视频演示"
          @click.stop="open = true"
        >
          <svg
            class="w-7 h-7 ml-1 text-[var(--gva-primary)] max-[860px]:w-5 max-[860px]:h-5 max-[860px]:ml-[3px]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 视频播放弹层 -->
    <Teleport to="body">
      <Transition name="vsec-modal">
        <div
          v-if="open"
          class="fixed inset-0 z-[9999] bg-[rgba(6,8,15,0.76)] backdrop-blur-[6px] grid place-items-center p-6 max-[860px]:p-3"
          @click.self="open = false"
        >
          <div class="relative w-full max-w-[1040px] bg-[#0f1628] rounded-2xl overflow-hidden shadow-[0_40px_90px_rgba(0,0,0,0.55)] border border-[rgba(255,255,255,0.08)]">
            <button
              type="button"
              class="absolute right-3 top-3 z-[2] w-8 h-8 rounded-lg border-none cursor-pointer bg-[rgba(255,255,255,0.12)] text-white text-[14px] hover:bg-[rgba(255,255,255,0.22)] transition-colors"
              aria-label="关闭视频"
              @click="open = false"
            >✕</button>
            <div class="relative aspect-[16/9] bg-[#060810] grid place-items-center">
              <video
                class="w-full h-full"
                :src="videoSrc"
                controls
                autoplay
                playsinline
              ></video>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

const lightCover = '/home/video-cover-light.jpg'
const darkCover = '/home/video-cover-dark.png'
const videoSrc = 'https://cdn.gin-vue-a.site/GVA-Enterprise-AI-v3.mp4'

const open = ref(false)

const onKey = (e) => {
  if (e.key === 'Escape') open.value = false
}

watch(open, (v) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = v ? 'hidden' : ''
})

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (typeof document !== 'undefined') document.body.style.overflow = ''
})
</script>

<style scoped>
.vsec-modal-enter-active,
.vsec-modal-leave-active {
  transition: opacity 0.2s ease;
}
.vsec-modal-enter-from,
.vsec-modal-leave-to {
  opacity: 0;
}
</style>
