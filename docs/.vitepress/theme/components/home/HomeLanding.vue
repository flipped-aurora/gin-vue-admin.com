<template>
  <div ref="rootRef" class="gva-landing">
    <HeroSection />
    <VideoSection />
    <ToolCompat />
    <SkillsSystem />
    <LiveGenerate />
    <ApiCli />
    <CallDeps />
    <Permissions />
    <CoreFeatures />
    <LicensedEdition />
    <Ecosystem />
    <Community />
    <Trust />
    <StarUsers />
    <FinalCta />
    <SiteFooter />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import HeroSection from './sections/HeroSection.vue'
import VideoSection from './sections/VideoSection.vue'
import ToolCompat from './sections/ToolCompat.vue'
import SkillsSystem from './sections/SkillsSystem.vue'
import LiveGenerate from './sections/LiveGenerate.vue'
import ApiCli from './sections/ApiCli.vue'
import CallDeps from './sections/CallDeps.vue'
import Permissions from './sections/Permissions.vue'
import CoreFeatures from './sections/CoreFeatures.vue'
import LicensedEdition from './sections/LicensedEdition.vue'
import Ecosystem from './sections/Ecosystem.vue'
import Community from './sections/Community.vue'
import Trust from './sections/Trust.vue'
import StarUsers from './sections/StarUsers.vue'
import FinalCta from './sections/FinalCta.vue'
import SiteFooter from './sections/SiteFooter.vue'

const rootRef = ref(null)
let revealObserver = null
let cleanups = []

function onSpotlightMove(e) {
  const card = e.currentTarget
  const rect = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${e.clientX - rect.left}px`)
  card.style.setProperty('--my', `${e.clientY - rect.top}px`)
}

onMounted(() => {
  const rootEl = rootRef.value
  if (!rootEl) return

  // 卡片鼠标追光（与 AI 桌面端页面 bento-card 一致）
  const spotlightCards = Array.from(rootEl.querySelectorAll('[data-spotlight]'))
  spotlightCards.forEach((card) => {
    card.addEventListener('pointermove', onSpotlightMove, { passive: true })
    cleanups.push(() => card.removeEventListener('pointermove', onSpotlightMove))
  })

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion || !('IntersectionObserver' in window)) return

  const revealEls = Array.from(rootEl.querySelectorAll('[data-reveal]'))
  if (!revealEls.length) return

  document.documentElement.classList.add('gva-home-motion-ok')

  revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in')
          observer.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.1, rootMargin: '0px 0px -36px 0px' }
  )

  revealEls.forEach((el) => {
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      el.classList.add('is-in')
    } else {
      revealObserver.observe(el)
    }
  })
})

onBeforeUnmount(() => {
  cleanups.forEach((off) => off())
  cleanups = []
  if (revealObserver) {
    revealObserver.disconnect()
    revealObserver = null
  }
  document.documentElement.classList.remove('gva-home-motion-ok')
})
</script>
