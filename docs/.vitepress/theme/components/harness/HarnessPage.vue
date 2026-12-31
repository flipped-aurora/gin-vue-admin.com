<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  DEFAULT_DOWNLOAD_SOURCE,
  DOWNLOAD_OPTIONS,
  DOWNLOAD_SOURCES,
  RELEASES_PAGE_URL,
  detectPlatformKey,
  resolveDownloadUrl,
  triggerDownload
} from './download.mjs'
import { showToast, toastState } from './toast.mjs'

const fullText = '统计本月各渠道订单成交额，看看最近的趋势。'

const appTabTitles = {
  chat: '本月渠道成交额汇总',
  dashboard: '营收与订单总览',
  skills: '技能与插件中心',
  schedule: '定时任务',
  capabilities: '角色能力目录',
  audit: '审批与审计日志'
}

const moreTabLabels = {
  capabilities: '角色能力目录',
  audit: '审批与审计'
}

const modelTags = ['DeepSeek', '通义千问', 'OpenAI', 'Anthropic', 'Gemini', 'Ollama', 'OpenRouter', 'NewAPI']
const scenarioList = [
  { key: 'query', num: '01', title: '查数据 · 自动汇总成图', desc: '跨模块问数，直接生成内联图表与统计卡片。' },
  { key: 'write', num: '02', title: '办业务 · 写前先确认', desc: '批量调整参数一目了然，核对无误再点放行。' },
  { key: 'auto', num: '03', title: '定时巡检 · 按计划执行', desc: '定时任务自动触发，结果沉淀为可复用技能。' }
]

const activeAppTab = ref('chat')
const appViewTitle = ref(appTabTitles.chat)
const moreMenuOpen = ref(false)
const moreMenuRef = ref(null)
const activeMoreLabel = computed(() => moreTabLabels[activeAppTab.value] || '')
const openDlSource = ref(null)
const dlActionsRef = ref(null)
const detectedPlatformKey = ref('')
const detectedPlatformLabel = computed(() => {
  const found = DOWNLOAD_OPTIONS.find((opt) => opt.key === detectedPlatformKey.value)
  return found ? `${found.label} ${found.sub}` : ''
})

const approvalStatus = ref('pending')
const sideAuditBadge = ref('待审')
const dynamicAudit = ref(null)
const approvalTechOpen = ref(false)
const traceExpanded = ref(false)
const demoStreaming = ref(false)

const demoTypedTextRef = ref(null)
const demoCaretRef = ref(null)
const demoSteps = ref([])
const appWindowRef = ref(null)
const appBodyRef = ref(null)
const rootRef = ref(null)

const activeScenario = ref('query')
const scenTabRefs = ref([])

let revealObserver = null
let previewObserver = null
let demoInterval = null
let reduceMotionQuery = null
let cycleTimers = []
let previewInView = false
let demoRunning = false
let userInteractedAt = 0
let listeners = []

function setDemoSteps(el) {
  if (el && !demoSteps.value.includes(el)) demoSteps.value.push(el)
}

function getDownloadHref(key, source = DEFAULT_DOWNLOAD_SOURCE) {
  return resolveDownloadUrl(key, {
    source,
    platformKey: detectedPlatformKey.value
  })
}

function onDownload(key, source = DEFAULT_DOWNLOAD_SOURCE) {
  const sourceMeta = DOWNLOAD_SOURCES[source] || DOWNLOAD_SOURCES[DEFAULT_DOWNLOAD_SOURCE]
  const ok = triggerDownload(key, {
    source,
    platformKey: detectedPlatformKey.value,
    onEmpty: () => showToast('下载安装包即将开放，敬请期待')
  })
  if (ok) {
    openDlSource.value = null
    showToast(`正在通过${sourceMeta.label}开始下载`)
  }
}

const macQuarantineCmd = 'xattr -cr "/Applications/GVA Harness.app"'

async function onCopyMacCmd() {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(macQuarantineCmd)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = macQuarantineCmd
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    showToast('已复制 macOS 放行命令，粘贴到「终端」执行即可')
  } catch {
    showToast('复制失败，请手动选中命令复制')
  }
}

function onDefaultDownload(e, source = DEFAULT_DOWNLOAD_SOURCE) {
  e.preventDefault()
  onDownload('default', source)
}

function onToggleDl(e, source = DEFAULT_DOWNLOAD_SOURCE) {
  e.stopPropagation()
  openDlSource.value = openDlSource.value === source ? null : source
}

function onGlobalClick(e) {
  if (!dlActionsRef.value || !dlActionsRef.value.contains(e.target)) {
    openDlSource.value = null
  }
  if (!moreMenuRef.value || !moreMenuRef.value.contains(e.target)) {
    moreMenuOpen.value = false
  }
}

function onGlobalKeydown(e) {
  if (e.key === 'Escape') {
    openDlSource.value = null
    moreMenuOpen.value = false
  }
}

function switchAppTab(key) {
  activeAppTab.value = key
  appViewTitle.value = appTabTitles[key] || 'GVA Harness'
  moreMenuOpen.value = false
  if (appBodyRef.value) appBodyRef.value.scrollTop = 0
  stopDemo(true)
}

function toggleMoreMenu(e) {
  e.stopPropagation()
  moreMenuOpen.value = !moreMenuOpen.value
}

function appendAuditResult(text, ok) {
  if (dynamicAudit.value) return
  dynamicAudit.value = { text, ok }
}

function decideApproval(kind) {
  if (approvalStatus.value !== 'pending') return
  if (kind === 'deny') {
    approvalStatus.value = 'denied'
    sideAuditBadge.value = '已记录'
    appendAuditResult('已拒绝', false)
    showToast('已拒绝该操作，未发送任何接口请求')
  } else {
    approvalStatus.value = 'done'
    sideAuditBadge.value = '已留痕'
    appendAuditResult('已放行', true)
    showToast(kind === 'session' ? '本次会话内同类写操作已放行，并已记入审计日志' : '已允许本次执行，参数已脱敏并写入审计日志')
  }
}

function resetApproval() {
  approvalStatus.value = 'pending'
  sideAuditBadge.value = '待审'
  dynamicAudit.value = null
}

function onApprovalFeedbackHint() {
  userInteractedAt = Date.now()
  stopDemo()
  showToast('桌面端支持填写修改意见后退回 AI 自动重做参数')
}

function onMockSend() {
  showToast('界面预览演示：审批卡片与技术参数均可直接点击体验')
}

function activateScenario(key, focus = false) {
  activeScenario.value = key
  const index = scenarioList.findIndex((item) => item.key === key)
  if (focus && scenTabRefs.value[index]) scenTabRefs.value[index].focus()
}

function onScenarioKeydown(e, index) {
  const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft']
  if (!keys.includes(e.key)) return
  e.preventDefault()
  const dir = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1
  const next = (index + dir + scenarioList.length) % scenarioList.length
  activateScenario(scenarioList[next].key, true)
}

function clearCycleTimers() {
  cycleTimers.forEach((t) => clearTimeout(t))
  cycleTimers = []
}

function later(fn, ms) {
  cycleTimers.push(setTimeout(fn, ms))
}

function resetDemoVisuals() {
  clearCycleTimers()
  demoRunning = false
  demoStreaming.value = false
  if (appWindowRef.value) appWindowRef.value.classList.remove('is-cycling')
  demoSteps.value.forEach((el) => {
    el.style.opacity = ''
    el.style.transform = ''
  })
  if (demoCaretRef.value) demoCaretRef.value.hidden = true
  if (demoTypedTextRef.value) demoTypedTextRef.value.textContent = fullText
}

function finishDemo() {
  clearCycleTimers()
  demoRunning = false
  demoStreaming.value = false
  if (demoCaretRef.value) demoCaretRef.value.hidden = true
}

function runDemoSequence() {
  const win = appWindowRef.value
  if (!win || demoRunning || !previewInView || document.hidden) return
  if (activeAppTab.value !== 'chat') return
  if (Date.now() - userInteractedAt < 30000) return

  demoRunning = true
  demoStreaming.value = false
  win.classList.add('is-cycling')
  demoSteps.value.forEach((el) => {
    el.style.opacity = '0'
    el.style.transform = 'translateY(18px)'
  })
  if (demoCaretRef.value) demoCaretRef.value.hidden = false
  if (demoTypedTextRef.value) demoTypedTextRef.value.textContent = ''

  later(() => {
    win.classList.remove('is-cycling')
    let idx = 0
    const typeNext = () => {
      if (!previewInView || !demoRunning) {
        finishDemo()
        return
      }
      if (demoTypedTextRef.value && idx < fullText.length) {
        demoTypedTextRef.value.textContent += fullText[idx++]
        later(typeNext, 42)
      } else {
        if (demoCaretRef.value) demoCaretRef.value.hidden = true
        demoSteps.value.forEach((el, stepIdx) => {
          later(() => {
            el.style.transition = 'opacity 0.55s ease-out, transform 0.65s cubic-bezier(0.22,1,0.36,1)'
            el.style.opacity = '1'
            el.style.transform = 'translateY(0)'
            if (stepIdx === 0) {
              demoStreaming.value = true
              win.querySelectorAll('.bar-fill').forEach((b) => {
                b.style.animation = 'none'
                void b.offsetWidth
                b.style.animation = ''
              })
              later(() => {
                demoStreaming.value = false
              }, 1750)
            }
          }, stepIdx * 920)
        })
        later(finishDemo, demoSteps.value.length * 920 + 1800)
      }
    }
    typeNext()
  }, 260)
}

function stopDemo(forceFull = false) {
  finishDemo()
  if (forceFull || demoSteps.value.length) {
    if (demoCaretRef.value) demoCaretRef.value.hidden = true
    if (demoTypedTextRef.value) demoTypedTextRef.value.textContent = fullText
    demoSteps.value.forEach((el) => {
      el.style.opacity = ''
      el.style.transform = ''
    })
  }
}

function onCardPointerMove(e) {
  const card = e.currentTarget
  const rect = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${e.clientX - rect.left}px`)
  card.style.setProperty('--my', `${e.clientY - rect.top}px`)
}

onMounted(() => {
  document.addEventListener('click', onGlobalClick)
  document.addEventListener('keydown', onGlobalKeydown)
  listeners.push(() => {
    document.removeEventListener('click', onGlobalClick)
    document.removeEventListener('keydown', onGlobalKeydown)
  })

  void detectPlatformKey().then((key) => {
    if (key) detectedPlatformKey.value = key
  })

  // 离开首屏或滚动时关闭下载下拉，避免菜单悬浮在页面其他区域上方
  let lastY = window.scrollY
  const onWinScroll = () => {
    if (Math.abs(window.scrollY - lastY) > 40) {
      openDlSource.value = null
      lastY = window.scrollY
    }
  }
  window.addEventListener('scroll', onWinScroll, { passive: true })
  listeners.push(() => window.removeEventListener('scroll', onWinScroll))

  reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduceMotionQuery.matches || !('IntersectionObserver' in window)) return

  const rootEl = rootRef.value
  if (!rootEl) return

  const revealEls = Array.from(rootEl.querySelectorAll('[data-reveal]'))
  revealEls.forEach((el) => {
    if (el.classList.contains('bento-card') || el.classList.contains('step-card')) {
      const parent = el.parentElement
      const siblings = Array.from(parent.querySelectorAll(':scope > [data-reveal]'))
      const idx = siblings.indexOf(el)
      el.style.setProperty('--reveal-delay', `${(idx % 2) * 110 + Math.floor(idx / 2) * 40}ms`)
    }
  })
  rootEl.querySelectorAll('.scen-tabs, .scen-stage').forEach((el, i) => {
    el.setAttribute('data-reveal', '')
    el.style.setProperty('--reveal-delay', `${(i % 2) * 100}ms`)
    revealEls.push(el)
  })

  document.documentElement.classList.add('gva-harness-motion-ok')

  revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in')
        observer.unobserve(entry.target)
      }
    })
  }, { threshold: 0.14, rootMargin: '0px 0px -40px 0px' })
  revealEls.forEach((el) => revealObserver.observe(el))

  if (appWindowRef.value) {
    previewObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        previewInView = entry.isIntersecting
        if (previewInView) runDemoSequence()
        else if (demoRunning) finishDemo()
      })
    }, { threshold: 0.3 })
    previewObserver.observe(appWindowRef.value)
    demoInterval = setInterval(runDemoSequence, 14000)
  }
})

onBeforeUnmount(() => {
  listeners.forEach((off) => off())
  clearCycleTimers()
  if (demoInterval) clearInterval(demoInterval)
  if (revealObserver) revealObserver.disconnect()
  if (previewObserver) previewObserver.disconnect()
  document.documentElement.classList.remove('gva-harness-motion-ok')
})
</script>

<template>
  <div ref="rootRef" class="gva-harness">
    <!-- ===================== Hero ===================== -->
    <section class="hero">
      <div class="hero-aurora" aria-hidden="true">
        <div class="hero-blob b1"></div>
        <div class="hero-blob b2"></div>
        <div class="hero-blob b3"></div>
        <div class="hero-blob b4"></div>
      </div>
      <div class="container hero-inner">
        <h1 class="fade-up">
          <span class="h1-latin">GVA Harness</span><br>
          <span class="h1-cn">让业务，开口即行</span>
        </h1>
        <p class="hero-sub fade-up-d1">
          GVA 官方智能桌面端<br>
          原生读懂角色权限与业务接口<br>
          连上 <strong>GVA MCP</strong>，查数改单开口即办，关键操作由你拍板
        </p>
        <div ref="dlActionsRef" class="hero-actions fade-up-d2">
          <!-- 默认入口：国内镜像源 -->
          <div class="dl-wrap" :class="{ 'is-open': openDlSource === 'cn' }">
            <a
              class="btn btn-primary dl-main"
              :href="getDownloadHref('default', 'cn')"
              @click="onDefaultDownload($event, 'cn')"
            >
              <span>下载桌面端</span>
              <span class="dl-source-pill">国内镜像</span>
            </a>
            <button
              type="button"
              class="dl-toggle"
              aria-label="选择国内镜像源系统版本"
              :aria-expanded="String(openDlSource === 'cn')"
              @click="onToggleDl($event, 'cn')"
            >
              <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div v-show="openDlSource === 'cn'" class="dl-menu">
              <div class="dl-menu-head">国内镜像源 · 选择系统版本</div>
              <a
                v-for="opt in DOWNLOAD_OPTIONS"
                :key="`cn-${opt.key}`"
                :href="getDownloadHref(opt.key, 'cn')"
                @click.prevent="onDownload(opt.key, 'cn')"
              >
                <span class="dl-item-left">
                  <span>{{ opt.label }}</span>
                  <span v-if="detectedPlatformKey === opt.key" class="dl-rec-tag">推荐</span>
                </span>
                <span class="dl-item-sub">{{ opt.sub }}</span>
              </a>
              <div class="dl-menu-sep" aria-hidden="true"></div>
              <a
                class="dl-menu-foot"
                :href="DOWNLOAD_SOURCES.cn.pageUrl"
                target="_blank"
                rel="noopener"
                @click="openDlSource = null"
              >
                <span>全部版本与校验页</span>
                <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
              </a>
            </div>
          </div>

          <!-- 可选入口：国外源地址（GitHub Releases） -->
          <div class="dl-wrap is-secondary" :class="{ 'is-open': openDlSource === 'global' }">
            <a
              class="btn btn-secondary dl-main"
              :href="getDownloadHref('default', 'global')"
              @click="onDefaultDownload($event, 'global')"
            >
              <span>国外源下载</span>
              <span class="dl-source-pill is-subtle">GitHub</span>
            </a>
            <button
              type="button"
              class="dl-toggle is-secondary"
              aria-label="选择国外源系统版本"
              :aria-expanded="String(openDlSource === 'global')"
              @click="onToggleDl($event, 'global')"
            >
              <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div v-show="openDlSource === 'global'" class="dl-menu dl-menu-right">
              <div class="dl-menu-head">国外源（GitHub）· 选择系统版本</div>
              <a
                v-for="opt in DOWNLOAD_OPTIONS"
                :key="`global-${opt.key}`"
                :href="getDownloadHref(opt.key, 'global')"
                @click.prevent="onDownload(opt.key, 'global')"
              >
                <span class="dl-item-left">
                  <span>{{ opt.label }}</span>
                  <span v-if="detectedPlatformKey === opt.key" class="dl-rec-tag">推荐</span>
                </span>
                <span class="dl-item-sub">{{ opt.sub }}</span>
              </a>
              <div class="dl-menu-sep" aria-hidden="true"></div>
              <a
                class="dl-menu-foot"
                :href="DOWNLOAD_SOURCES.global.pageUrl"
                target="_blank"
                rel="noopener"
                @click="openDlSource = null"
              >
                <span>打开发布页（GitHub 源）</span>
                <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
              </a>
            </div>
          </div>
        </div>
        <div class="hero-meta fade-up-d2">
          <span>支持 macOS · Windows · Linux</span>
          <span v-if="detectedPlatformLabel">当前识别：{{ detectedPlatformLabel }}</span>
          <a class="hero-meta-link" :href="RELEASES_PAGE_URL" target="_blank" rel="noopener">
            完整下载页与 SHA256 校验
            <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </a>
          <a class="hero-meta-link" href="#install-trust">
            安装提示风险？查看放行方法
            <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
          </a>
        </div>
      </div>

      <!-- Hero 高保真桌面端预览（同步最新 GVA Harness 桌面端 UI） -->
      <div class="preview-stage fade-up-d2">
        <div ref="appWindowRef" class="app-window" role="region" aria-label="GVA Harness 桌面端界面预览">
          <aside class="app-sidebar" aria-label="桌面端功能导航">
            <!-- macOS hiddenInset 原生红黄绿窗口控制点 -->
            <div class="mac-traffic" aria-hidden="true"><i></i><i></i><i></i></div>

            <div class="h-brand">
              <div class="h-brand-mark">
                <img src="/logo.png" width="24" height="24" alt="" class="h-brand-logo">
              </div>
              <div class="h-brand-copy">
                <div class="h-brand-title">GVA Harness</div>
                <div class="h-brand-sub">智能业务操作桌面端</div>
              </div>
            </div>

            <nav class="side-nav">
              <!-- 1. AI 对话工作台 -->
              <button
                type="button"
                class="side-btn"
                :class="{ 'is-active': activeAppTab === 'chat' }"
                @click="switchAppTab('chat')"
              >
                <span class="side-btn-left">
                  <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4.5 3h9A2.25 2.25 0 0 1 15.75 5.25v5.5A2.25 2.25 0 0 1 13.5 13H7.4l-2.85 2.35a.45.45 0 0 1-.74-.35V13h-.06A1.5 1.5 0 0 1 2.25 11.5v-6.25A2.25 2.25 0 0 1 4.5 3Z"/>
                    <path d="M9 5.85c.2 1.15.65 1.6 1.8 1.8-1.15.2-1.6.65-1.8 1.8-.2-1.15-.65-1.6-1.8-1.8 1.15-.2 1.6-.65 1.8-1.8Z" stroke-width="1.15"/>
                  </svg>
                  <span>AI 对话工作台</span>
                </span>
                <span v-if="approvalStatus === 'pending'" class="side-pill is-warn">{{ sideAuditBadge }}</span>
                <span v-else class="side-new-hint" aria-hidden="true">
                  <svg class="od-icon" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                </span>
              </button>

              <!-- 2. 业务驾驶舱 Beta + 快捷看板 -->
              <button
                type="button"
                class="side-btn"
                :class="{ 'is-active': activeAppTab === 'dashboard' }"
                @click="switchAppTab('dashboard')"
              >
                <span class="side-btn-left">
                  <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="9" cy="9" r="6.5"/>
                    <circle cx="9" cy="9" r="1.65" stroke-width="1.3"/>
                    <path d="M2.6 8.05 7.4 8.75M15.4 8.05 10.6 8.75M9 10.65V15.5"/>
                  </svg>
                  <span>业务驾驶舱</span>
                  <span class="nav-beta-tag">Beta</span>
                </span>
                <span class="side-pill">2</span>
              </button>
              <div class="side-dash-list">
                <button
                  type="button"
                  class="side-dash-item"
                  :class="{ 'is-active': activeAppTab === 'dashboard' }"
                  @click="switchAppTab('dashboard')"
                >
                  <span class="side-dash-dot" aria-hidden="true"></span>
                  <span class="side-dash-name">营收与订单总览</span>
                  <svg class="od-icon side-dash-star" style="--od-icon-size:10px" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                </button>
              </div>

              <!-- 3. 技能与插件 -->
              <button
                type="button"
                class="side-btn"
                :class="{ 'is-active': activeAppTab === 'skills' }"
                @click="switchAppTab('skills')"
              >
                <span class="side-btn-left">
                  <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                    <rect x="2.5" y="2.75" width="5.25" height="5.25" rx="1.4"/>
                    <rect x="2.5" y="9.75" width="5.25" height="5.25" rx="1.4"/>
                    <rect x="9.75" y="9.75" width="5.25" height="5.25" rx="1.4"/>
                    <rect x="10.4" y="2.65" width="4.4" height="4.4" rx="1.15" transform="rotate(45 12.6 4.85)" stroke-width="1.3"/>
                  </svg>
                  <span>技能与插件</span>
                </span>
                <span class="side-pill">6</span>
              </button>

              <!-- 4. 定时任务 -->
              <button
                type="button"
                class="side-btn"
                :class="{ 'is-active': activeAppTab === 'schedule' }"
                @click="switchAppTab('schedule')"
              >
                <span class="side-btn-left">
                  <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M15.25 9a6.25 6.25 0 1 1-1.61-4.18"/>
                    <path d="M14.1 2.7v2.35h-2.35" stroke-width="1.3"/>
                    <path d="M9 5.75V9l2.15 1.4"/>
                  </svg>
                  <span>定时任务</span>
                </span>
                <span class="side-pill">3</span>
              </button>

              <!-- 5. 更多（浮层菜单：角色能力目录 / 审批与审计） -->
              <div ref="moreMenuRef" class="nav-more-wrap">
                <button
                  type="button"
                  class="side-btn"
                  :class="{ 'is-active': activeMoreLabel !== '' }"
                  :aria-expanded="String(moreMenuOpen)"
                  @click="toggleMoreMenu"
                >
                  <span class="side-btn-left">
                    <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                      <circle cx="4.5" cy="9" r="1.25"/><circle cx="9" cy="9" r="1.25"/><circle cx="13.5" cy="9" r="1.25"/>
                    </svg>
                    <span>更多</span>
                  </span>
                  <span class="side-btn-right">
                    <span v-if="activeMoreLabel" class="nav-more-active-label">{{ activeMoreLabel }}</span>
                    <svg class="od-icon nav-more-chev" :class="{ open: moreMenuOpen }" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </span>
                </button>

                <div v-show="moreMenuOpen" class="nav-more-popover" role="menu" aria-label="更多功能">
                  <div class="nav-more-pop-head">更多功能</div>
                  <button
                    type="button"
                    role="menuitem"
                    class="side-btn"
                    :class="{ 'is-active': activeAppTab === 'capabilities' }"
                    @click="switchAppTab('capabilities')"
                  >
                    <span class="side-btn-left">
                      <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M9 2.4 15.4 5.75 9 9.1 2.6 5.75 9 2.4Z"/>
                        <path d="M2.6 9.05 9 12.4l6.4-3.35"/>
                        <path d="M2.6 12.2 9 15.55l6.4-3.35"/>
                      </svg>
                      <span>角色能力目录</span>
                    </span>
                    <span class="side-pill">24</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="side-btn"
                    :class="{ 'is-active': activeAppTab === 'audit' }"
                    @click="switchAppTab('audit')"
                  >
                    <span class="side-btn-left">
                      <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M9 2.25 14.75 4.4v4.35c0 3.45-2.42 5.95-5.75 7-3.33-1.05-5.75-3.55-5.75-7V4.4L9 2.25Z"/>
                        <path d="m6.55 8.95 1.7 1.7 3.3-3.45"/>
                      </svg>
                      <span>审批与审计</span>
                    </span>
                    <span class="side-btn-right">
                      <span class="side-pill is-warn">{{ sideAuditBadge }}</span>
                      <span class="side-pill">22</span>
                    </span>
                  </button>
                </div>
              </div>
            </nav>

            <div class="side-rule" aria-hidden="true"></div>

            <!-- 项目 → 对话二级工作区树 -->
            <div class="side-section side-conv-section">
              <div class="side-conv-head">
                <span class="side-conv-head-left">
                  <svg class="od-icon" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  <span>项目与对话</span>
                  <span class="side-conv-count">1</span>
                </span>
                <span class="side-conv-actions" aria-hidden="true">
                  <svg class="od-icon" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
                </span>
              </div>
              <div class="h-project-row">
                <svg class="od-icon h-proj-chev" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                <svg class="od-icon h-proj-folder" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>
                <span class="h-proj-name">默认项目</span>
                <span class="h-proj-count">3</span>
              </div>
              <div class="h-project-children">
                <div class="conv-item" :class="{ 'is-current': activeAppTab === 'chat' }" @click="switchAppTab('chat')">
                  <span v-if="demoStreaming" class="conv-live-dot" aria-hidden="true"></span>
                  <span class="conv-title">本月渠道成交额汇总</span>
                  <span class="conv-time">刚刚</span>
                </div>
                <div class="conv-item">
                  <span class="conv-title">异常订单标记跟进</span>
                  <span class="conv-time">12m</span>
                </div>
                <div class="conv-item">
                  <span class="conv-title">每周权限变更巡检</span>
                  <span class="conv-time">昨天</span>
                </div>
              </div>
            </div>

            <!-- 左下角：账号与设置触发器（绿点代表 GVA + MCP 均在线） -->
            <div class="side-account-footer">
              <div class="h-account-trigger">
                <div class="h-account-avatar-wrap">
                  <div class="h-account-avatar">A</div>
                  <span class="h-account-dot ok" title="GVA MCP 引擎已连接" aria-hidden="true"></span>
                </div>
                <div class="h-account-info">
                  <div class="h-account-name">超级管理员</div>
                  <div class="h-account-sub">@admin · 超级管理员</div>
                </div>
                <svg class="od-icon h-account-chev" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>
              </div>
            </div>
          </aside>

          <div class="app-main">
            <div class="app-topbar">
              <div class="topbar-left">
                <div class="top-icon-group" aria-hidden="true">
                  <span class="top-icon-solo">
                    <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>
                  </span>
                  <span class="top-icon-solo">
                    <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  </span>
                </div>
                <div v-if="activeAppTab === 'chat'" class="topbar-title">
                  <span>{{ appViewTitle }}</span>
                </div>
              </div>
              <div class="topbar-tools">
                <span class="top-env-trigger">
                  <span class="dot ok"></span>
                  <span>本地环境</span>
                  <svg class="od-icon" style="--od-icon-size:11px;color:var(--h-fg-3)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </span>
                <span class="top-actions-sep" aria-hidden="true"></span>
                <span class="top-icon-solo is-accent" title="一键免登进入 GVA 后台">
                  <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
                </span>
                <span class="top-icon-solo" title="数据总结视图">
                  <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
                </span>
                <span class="top-icon-solo" title="右侧浏览器分屏">
                  <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg>
                </span>
                <span class="top-actions-sep" aria-hidden="true"></span>
                <span class="top-icon-solo" title="外观主题：暗夜模式">
                  <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                </span>
              </div>
            </div>

            <div ref="appBodyRef" class="app-body">
              <!-- 默认：AI 对话工作台 -->
              <div v-show="activeAppTab === 'chat'" class="h-chat-stream">
                <div class="msg-user demo-item"><span ref="demoTypedTextRef">{{ fullText }}</span><span ref="demoCaretRef" class="type-caret" hidden></span></div>

                <!-- 助手结构化回复卡片（同步 .answer + 流式品牌蓝绿流光边 + 可展开执行过程栏 + 新版柱状图） -->
                <article :ref="setDemoSteps" class="h-answer demo-item" :class="{ 'is-streaming': demoStreaming }">
                  <div class="h-answer-shell">
                    <div class="h-exec-trace">
                      <button
                        type="button"
                        class="h-exec-trace-bar"
                        :aria-expanded="String(traceExpanded)"
                        @click="userInteractedAt = Date.now(); stopDemo(); traceExpanded = !traceExpanded"
                      >
                        <svg v-if="demoStreaming" class="od-icon h-spin h-trace-spin" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                        <svg v-else class="od-icon h-trace-chev" :class="{ open: traceExpanded }" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                        <span class="h-trace-text">
                          <template v-if="demoStreaming">
                            <code>execute_gva_api</code> · <code>order.stats</code>
                            <span class="h-trace-inline-st">执行中</span>
                          </template>
                          <template v-else>已思考 · 调用 2 步工具（全部成功）</template>
                        </span>
                        <span v-if="demoStreaming" class="h-trace-stage">调用工具 1.2s</span>
                      </button>

                      <div v-if="traceExpanded && !demoStreaming" class="h-exec-trace-panel">
                        <div class="h-trace-row">
                          <span class="h-trace-tool mono">list_business_modules</span>
                          <span class="h-trace-cmd mono">按角色拉取授权模块</span>
                          <span class="h-trace-st-ok">成功</span>
                        </div>
                        <div class="h-trace-row">
                          <span class="h-trace-tool mono">execute_gva_api</span>
                          <span class="h-trace-cmd mono">order.stats</span>
                          <span class="h-trace-st-ok">成功</span>
                        </div>
                      </div>
                    </div>

                    <div class="h-answer-body">
                      <p class="msg-text">已按当前登录角色权限查询订单模块，本月各渠道成交额汇总如下：</p>

                      <!-- 新版 InlineChartCard 暗色扁平柱状图（GVA 蓝渐变 + 柱轨底槽） -->
                      <div class="h-chart-card">
                        <div class="h-chart-head">
                          <div class="h-chart-head-left">
                            <span class="h-chart-title">本月各渠道成交额</span>
                            <span class="h-chart-kind-pill">柱状对比</span>
                          </div>
                          <div class="h-chart-head-actions">
                            <span class="h-chart-act-btn">
                              <svg class="od-icon" style="--od-icon-size:10px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
                              <span>加入驾驶舱</span>
                            </span>
                            <span class="h-chart-act-btn">
                              <svg class="od-icon" style="--od-icon-size:10px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                              <span>保存图片</span>
                            </span>
                          </div>
                        </div>

                        <div class="bars-stage">
                          <div class="bars-gridlines" aria-hidden="true"><i></i><i></i><i></i></div>
                          <div class="bars" role="img" aria-label="本月各渠道成交额柱状图（示例数据）">
                            <div class="bar-col">
                              <span class="bar-val">¥ 48.2w</span>
                              <div class="bar-track"><div class="bar-fill" style="height:88%"></div></div>
                              <span class="bar-label">自营商城</span>
                            </div>
                            <div class="bar-col">
                              <span class="bar-val">¥ 35.6w</span>
                              <div class="bar-track"><div class="bar-fill" style="height:66%"></div></div>
                              <span class="bar-label">小程序</span>
                            </div>
                            <div class="bar-col">
                              <span class="bar-val">¥ 26.4w</span>
                              <div class="bar-track"><div class="bar-fill" style="height:50%"></div></div>
                              <span class="bar-label">分销渠道</span>
                            </div>
                            <div class="bar-col">
                              <span class="bar-val">¥ 17.8w</span>
                              <div class="bar-track"><div class="bar-fill" style="height:34%"></div></div>
                              <span class="bar-label">线下门店</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div class="h-answer-foot" aria-hidden="true">
                        <span class="h-foot-icon" title="复制全文">
                          <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                        </span>
                        <span class="h-foot-icon" title="重试">
                          <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                        </span>
                        <span class="h-foot-icon" title="加入驾驶舱">
                          <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="6.5"/><circle cx="9" cy="9" r="1.65" stroke-width="1.3"/><path d="M2.6 8.05 7.4 8.75M15.4 8.05 10.6 8.75M9 10.65V15.5"/></svg>
                        </span>
                        <span class="h-foot-icon" title="展开总结视图">
                          <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
                        </span>
                      </div>
                    </div>
                  </div>
                </article>

                <div :ref="setDemoSteps" class="msg-user demo-item" style="margin-top:4px">把未发货超时订单标记为“优先跟进”。</div>

                <!-- 新版三层结构审批卡片（同步 ApprovalCard.vue） -->
                <div
                  :ref="setDemoSteps"
                  class="approval-card demo-item"
                  :class="{ 'is-done': approvalStatus === 'done', 'is-denied': approvalStatus === 'denied' }"
                >
                  <header class="ac-head">
                    <div class="ac-head-main">
                      <div class="ac-title-row">
                        <div class="ac-title-group">
                          <strong class="ac-title">批量标记超时订单为优先跟进</strong>
                          <span class="ac-risk-tag risk-medium">中风险</span>
                        </div>
                        <span v-if="approvalStatus !== 'pending'" class="approval-status-pill">
                          {{ approvalStatus === 'done' ? '已执行' : '已拒绝' }}
                        </span>
                      </div>
                      <div class="ac-meta-line">
                        <span>开发/测试环境</span>
                        <span class="ac-meta-dot" aria-hidden="true">·</span>
                        <span>订单管理</span>
                      </div>
                    </div>
                  </header>

                  <!-- 第一层：AI 操作说明 -->
                  <section class="ac-summary-box">
                    <div class="ac-summary-tag">
                      <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>
                      <span>AI 操作说明</span>
                    </div>
                    <p class="ac-summary-text">将 3 笔超时未发货订单（#1024、#1025、#1031）标记为「优先跟进」，仅更新跟进标识。</p>
                  </section>

                  <!-- 第二层：无外框关键参数核对清单 -->
                  <section class="ac-section">
                    <div class="ac-section-head">
                      <div class="ac-section-title">
                        <span>关键参数核对</span>
                        <span class="ac-count-text">3 项</span>
                      </div>
                    </div>
                    <div class="ac-kv-list">
                      <div class="ac-kv-row">
                        <div class="ac-kv-label">目标订单<span class="ac-req-dot">*</span></div>
                        <div class="ac-kv-value">#1024, #1025, #1031（共 3 笔）</div>
                      </div>
                      <div class="ac-kv-row">
                        <div class="ac-kv-label">跟进状态<span class="ac-req-dot">*</span></div>
                        <div class="ac-kv-value"><span class="ac-val-em">priority · 优先跟进</span></div>
                      </div>
                      <div class="ac-kv-row">
                        <div class="ac-kv-label">操作令牌</div>
                        <div class="ac-kv-value"><span class="ac-redacted-tag">已脱敏隐藏</span></div>
                      </div>
                    </div>
                  </section>

                  <!-- 第三层：默认折叠的技术参数与原始 JSON -->
                  <section class="ac-tech-box">
                    <button
                      type="button"
                      class="ac-tech-toggle"
                      :aria-expanded="String(approvalTechOpen)"
                      @click="userInteractedAt = Date.now(); stopDemo(); approvalTechOpen = !approvalTechOpen"
                    >
                      <svg class="od-icon ac-tech-chev" :class="{ open: approvalTechOpen }" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                      <span class="ac-tech-label">查看技术参数与原始数据</span>
                      <span class="ac-tech-brief">POST /order/batchUpdateStatus</span>
                    </button>
                    <div v-if="approvalTechOpen" class="ac-tech-panel">
                      <pre class="code-box">{
  "orderIds": [1024, 1025, 1031],
  "followFlag": "priority",
  "operatorToken": <span class="redacted">"[REDACTED]"</span>  // 敏感参数自动脱敏
}</pre>
                    </div>
                  </section>

                  <!-- 底部主次分明操作栏 -->
                  <div class="ac-actions" @click="userInteractedAt = Date.now(); stopDemo()">
                    <div class="ac-actions-left">
                      <button type="button" class="ac-btn-ghost-danger" :disabled="approvalStatus !== 'pending'" @click="decideApproval('deny')">拒绝执行</button>
                      <button type="button" class="ac-btn-ghost" :disabled="approvalStatus !== 'pending'" @click="onApprovalFeedbackHint">提意见修改</button>
                    </div>
                    <div class="ac-actions-right">
                      <button v-show="approvalStatus !== 'pending'" type="button" class="reset-link" @click.stop="resetApproval">重置演示</button>
                      <button type="button" class="abtn" :disabled="approvalStatus !== 'pending'" @click="decideApproval('session')">本次会话允许此类操作</button>
                      <button type="button" class="abtn allow" :disabled="approvalStatus !== 'pending'" @click="decideApproval('once')">确认执行</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 业务驾驶舱（Beta，同步 DashboardView.vue + InlineChartCard KPI） -->
              <div v-show="activeAppTab === 'dashboard'" class="h-subpage">
                <div class="h-dash-header">
                  <div class="od-row" style="--od-gap:8px">
                    <strong style="font-size:15px;color:var(--h-fg);font-weight:600">营收与订单总览</strong>
                    <span class="nav-beta-tag">Beta</span>
                  </div>
                  <div class="od-row" style="--od-gap:6px">
                    <span class="h-chart-act-btn">实时刷新</span>
                    <span class="h-chart-act-btn is-accent-btn">AI 副驾驶</span>
                  </div>
                </div>
                <div class="h-kpi-grid">
                  <div class="h-kpi-item">
                    <div class="h-kpi-label">本月成交总额</div>
                    <div class="h-kpi-val-row"><span class="h-kpi-val">128.0</span><span class="h-kpi-unit">万元</span></div>
                    <div class="h-kpi-delta up">+18.4% 环比上月</div>
                  </div>
                  <div class="h-kpi-item">
                    <div class="h-kpi-label">活跃成交订单</div>
                    <div class="h-kpi-val-row"><span class="h-kpi-val">3,842</span><span class="h-kpi-unit">笔</span></div>
                    <div class="h-kpi-delta up">+11.2% 环比上月</div>
                  </div>
                  <div class="h-kpi-item">
                    <div class="h-kpi-label">超时待跟进</div>
                    <div class="h-kpi-val-row"><span class="h-kpi-val">3</span><span class="h-kpi-unit">笔</span></div>
                    <div class="h-kpi-delta flat">已接入审批流</div>
                  </div>
                </div>
                <div class="h-chart-card">
                  <div class="h-chart-head">
                    <div class="h-chart-head-left">
                      <span class="h-chart-title">本月各渠道成交额</span>
                      <span class="h-chart-kind-pill">柱状对比</span>
                    </div>
                    <span class="panel-tag">Casbin + DataScope 实时拉取</span>
                  </div>
                  <div class="bars-stage">
                    <div class="bars-gridlines" aria-hidden="true"><i></i><i></i><i></i></div>
                    <div class="bars">
                      <div class="bar-col"><span class="bar-val">¥ 48.2w</span><div class="bar-track"><div class="bar-fill" style="height:88%"></div></div><span class="bar-label">自营商城</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 35.6w</span><div class="bar-track"><div class="bar-fill" style="height:66%"></div></div><span class="bar-label">小程序</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 26.4w</span><div class="bar-track"><div class="bar-fill" style="height:50%"></div></div><span class="bar-label">分销渠道</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 17.8w</span><div class="bar-track"><div class="bar-fill" style="height:34%"></div></div><span class="bar-label">线下门店</span></div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 角色能力目录（同步 CapabilityCatalog.vue 轻量统计带 + 扁平列表） -->
              <div v-show="activeAppTab === 'capabilities'" class="h-subpage">
                <div class="h-metrics-strip">
                  <div class="h-metric"><span class="h-metric-label">授权业务模块</span><span class="h-metric-val">6</span></div>
                  <span class="h-metric-div" aria-hidden="true"></span>
                  <div class="h-metric"><span class="h-metric-label">可用接口总数</span><span class="h-metric-val">24</span></div>
                  <span class="h-metric-div" aria-hidden="true"></span>
                  <div class="h-metric"><span class="h-metric-label"><i class="h-dot is-ok"></i>只读自动放行</span><span class="h-metric-val is-ok">16</span></div>
                  <span class="h-metric-div" aria-hidden="true"></span>
                  <div class="h-metric"><span class="h-metric-label"><i class="h-dot is-warn"></i>写操作 / 需确认</span><span class="h-metric-val is-warn">8</span></div>
                </div>
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>当前角色可见能力目录</span>
                    <span class="tag-blue">GET /mcpApi/getCallerCapabilities</span>
                  </div>
                  <div class="cap-tree">
                    <div class="cap-module">
                      <div class="cap-module-left">
                        <span class="mod-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2h12l3 6H3l3-6Zm-3 6h18v12H3V8Z"/></svg></span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-size:13px;color:var(--h-fg);font-weight:500">订单管理</strong>
                          <span style="font-size:11px;color:var(--h-fg-3)">查询、导出、状态流转接口已就绪</span>
                        </div>
                      </div>
                      <span class="tag-ok">按需加载</span>
                    </div>
                    <div class="cap-module">
                      <div class="cap-module-left">
                        <span class="mod-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></svg></span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-size:13px;color:var(--h-fg);font-weight:500">用户与权限</strong>
                          <span style="font-size:11px;color:var(--h-fg-3)">角色、菜单与接口权限受 Casbin 约束</span>
                        </div>
                      </div>
                      <span class="tag-ok">按角色开放</span>
                    </div>
                    <div class="cap-module is-locked">
                      <div class="cap-module-left">
                        <span class="mod-icon is-locked-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-size:13px;font-weight:500">财务结算</strong>
                          <span style="font-size:11px;color:var(--h-fg-3)">当前角色无权限，不进入模型工具列表</span>
                        </div>
                      </div>
                      <span class="tag-muted">未授权</span>
                    </div>
                  </div>
                  <div class="cap-flow" style="margin-top:14px">
                    <code>list_business_modules</code> → <code>get_module_apis</code> → <code>execute_gva_api</code>
                  </div>
                </div>
              </div>

              <!-- 技能与插件（同步 ExtensionsView.vue） -->
              <div v-show="activeAppTab === 'skills'" class="h-subpage">
                <div class="h-subtabs" aria-hidden="true">
                  <span class="h-subtab is-active">业务技能 <i>3</i></span>
                  <span class="h-subtab">GVA 技能市场</span>
                  <span class="h-subtab">外部 MCP <i>2</i></span>
                </div>
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>技能与插件中心</span>
                    <span class="panel-tag">plugin.gin-vue-admin.com</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:var(--h-fg)">每日订单异常核对</strong>
                      <span style="font-size:11.5px;color:var(--h-fg-3)">由成功操作轨迹蒸馏生成 · 已自动脱敏</span>
                    </div>
                    <span class="tag-blue">Skill</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:var(--h-fg)">GVA 插件市场技能</strong>
                      <span style="font-size:11.5px;color:var(--h-fg-3)">从官方市场检索并安装，或导入本地 ZIP</span>
                    </div>
                    <span class="tag-ok">已启用</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:var(--h-fg)">外部 MCP 服务</strong>
                      <span style="font-size:11.5px;color:var(--h-fg-3)">在 GVA 之外扩展第三方工具与上下文</span>
                    </div>
                    <span class="tag-blue">MCP Hub</span>
                  </div>
                </div>
              </div>

              <!-- 定时任务（同步 SchedulesView.vue 扁平卡片 + 开关 + 单行元数据） -->
              <div v-show="activeAppTab === 'schedule'" class="h-subpage">
                <div class="h-callout-hint">
                  <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>
                  <span>已开启「只读保护模式」：定时任务后台自动执行期间，任何写操作将被策略引擎自动拦截。</span>
                </div>
                <div class="h-sched-list">
                  <div class="h-sched-card">
                    <div class="h-sched-top">
                      <strong>每日异常订单巡检</strong>
                      <span class="h-sched-switch on"><i class="h-switch-track"><b></b></i><span>已开启</span></span>
                    </div>
                    <div class="h-sched-meta">
                      <span>每天 09:00</span>
                      <code>0 9 * * *</code>
                      <span>·</span>
                      <span class="is-ok">只读保护</span>
                      <span>·</span>
                      <span>完成通知</span>
                    </div>
                    <div class="h-sched-prompt">汇总昨日超时未发货订单并按渠道生成晨会简报，沉淀为独立执行报告对话。</div>
                  </div>
                  <div class="h-sched-card">
                    <div class="h-sched-top">
                      <strong>权限与菜单变更核查</strong>
                      <span class="h-sched-switch on"><i class="h-switch-track"><b></b></i><span>已开启</span></span>
                    </div>
                    <div class="h-sched-meta">
                      <span>每周五 17:00</span>
                      <code>0 17 * * 5</code>
                      <span>·</span>
                      <span class="is-ok">只读保护</span>
                      <span>·</span>
                      <span>Webhook</span>
                    </div>
                    <div class="h-sched-prompt">核查本周角色 Casbin 权限与菜单变动清单，仅查询不修改任何数据。</div>
                  </div>
                </div>
              </div>

              <!-- 审批与审计（同步 AuditLogView.vue 轻量统计带 + 扁平表格） -->
              <div v-show="activeAppTab === 'audit'" class="h-subpage">
                <div class="h-metrics-strip">
                  <div class="h-metric"><span class="h-metric-label"><i class="h-dot is-ok"></i>自动放行</span><span class="h-metric-val is-ok">18</span></div>
                  <span class="h-metric-div" aria-hidden="true"></span>
                  <div class="h-metric"><span class="h-metric-label"><i class="h-dot is-accent"></i>人工确认</span><span class="h-metric-val is-accent">{{ dynamicAudit?.ok ? 4 : 3 }}</span></div>
                  <span class="h-metric-div" aria-hidden="true"></span>
                  <div class="h-metric"><span class="h-metric-label"><i class="h-dot is-danger"></i>拒绝 / 拦截</span><span class="h-metric-val is-danger">{{ dynamicAudit && !dynamicAudit.ok ? 2 : 1 }}</span></div>
                </div>
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>本地审计留痕</span>
                    <span class="panel-tag">参数已脱敏 · 可追溯</span>
                  </div>
                  <div>
                    <div v-if="dynamicAudit" class="kv-row">
                      <div class="od-row" style="--od-gap:8px;min-width:0">
                        <span class="h-method method-post">POST</span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-weight:500;color:var(--h-fg);font-family:var(--font-mono);font-size:12px">order.batchUpdateStatus</strong>
                          <span style="font-size:11.5px;color:var(--h-fg-3)">刚刚 · {{ dynamicAudit.ok ? '人工确认后执行' : '用户拒绝执行' }}</span>
                        </div>
                      </div>
                      <span :class="dynamicAudit.ok ? 'tag-ok' : 'tag-muted'">{{ dynamicAudit.text }}</span>
                    </div>
                    <div class="kv-row">
                      <div class="od-row" style="--od-gap:8px;min-width:0">
                        <span class="h-method method-get">GET</span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-weight:500;color:var(--h-fg);font-family:var(--font-mono);font-size:12px">order.stats / order.list</strong>
                          <span style="font-size:11.5px;color:var(--h-fg-3)">只读命令 · 按策略自动执行</span>
                        </div>
                      </div>
                      <span class="tag-ok">自动放行</span>
                    </div>
                    <div class="kv-row">
                      <div class="od-row" style="--od-gap:8px;min-width:0">
                        <span class="h-method method-post">POST</span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-weight:500;color:var(--h-fg);font-family:var(--font-mono);font-size:12px">user.resetPassword</strong>
                          <span style="font-size:11.5px;color:var(--h-fg-3)">高危操作 · 禁止会话自动放行</span>
                        </div>
                      </div>
                      <span class="tag-warn">需单独确认</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 底部固定悬浮输入框（同步 ChatWorkspace .composer + .composer-box） -->
            <div v-show="activeAppTab === 'chat'" class="h-composer-wrap">
              <div class="composer-box">
                <div class="composer-placeholder">输入你的业务指令，例如：查看系统用户列表、列出所有角色...（支持 / 技能、@ 引用文件/接口）</div>
                <div class="composer-foot">
                  <div class="composer-left">
                    <span class="composer-plus-btn" aria-hidden="true">
                      <svg class="od-icon" style="--od-icon-size:13px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                    </span>
                    <span class="h-btn-chip">
                      <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>
                      <span>默认工作区</span>
                      <svg class="od-icon h-chip-chev" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </span>
                  </div>
                  <div class="composer-tools">
                    <span class="h-btn-chip mono">
                      <svg class="od-icon" style="--od-icon-size:12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/></svg>
                      <span class="h-source-pill managed">GVA Harness</span>
                      <span>deepseek-chat</span>
                      <svg class="od-icon h-chip-chev" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </span>
                    <button type="button" class="composer-send" aria-label="发送演示" @click="onMockSend">
                      <svg class="od-icon" style="--od-icon-size:11px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>
                      <span>发送</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================== 01 核心能力 ===================== -->
    <section class="section section-alt" id="capabilities">
      <div class="cap-aurora" aria-hidden="true">
        <div class="cap-blob c1"></div>
        <div class="cap-blob c2"></div>
        <div class="cap-blob c3"></div>
        <div class="cap-blob c4"></div>
      </div>
      <div class="container">
        <div class="sec-head" data-reveal>
          <h2>真正懂 GVA 的 Harness，<br>原生按权限办事</h2>
          <p>不是套壳聊天框，而是直连 GVA 后台权限与接口的智能操作桌面端。</p>
        </div>

        <div class="bento-grid">
          <!-- 1. 渐进式 MCP -->
          <article class="bento-card" data-reveal @pointermove="onCardPointerMove">
            <h3>按角色发现能力，按需调用接口</h3>
            <p>登录即同步当前账号（含多角色 Casbin 并集）可见的能力目录，用哪个模块再加载哪个模块，未授权接口天然不可见。</p>
            <div class="bento-visual">
              <div class="cap-tree">
                <div class="cap-module">
                  <div class="cap-module-left">
                    <span class="mod-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h10"/></svg></span>
                    <span>商品与库存管理</span>
                  </div>
                  <span class="tag-ok">已发现</span>
                </div>
                <div class="cap-module">
                  <div class="cap-module-left">
                    <span class="mod-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18M7 15l4-4 3 3 5-6"/></svg></span>
                    <span>销售报表统计</span>
                  </div>
                  <span class="tag-ok">只读放行</span>
                </div>
                <div class="cap-module is-locked">
                  <div class="cap-module-left">
                    <span class="mod-icon" style="background:rgba(255,255,255,0.06);color:#7d889b"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
                    <span>系统底层配置</span>
                  </div>
                  <span class="tag-muted">越权不可见</span>
                </div>
              </div>
              <div class="cap-flow">
                <code>list_business_modules</code> → <code>get_module_apis</code> → <code>execute_gva_api</code>
              </div>
            </div>
          </article>

          <!-- 2. 审批与审计 -->
          <article class="bento-card" data-reveal @pointermove="onCardPointerMove">
            <h3>写操作挂起审批，全程留痕可审计</h3>
            <p>只读查询自动放行；写操作推送审批卡片，高危与破坏性命令严格拦截，敏感参数自动脱敏后写入本地审计日志。</p>
            <div class="bento-visual">
              <div class="policy-list">
                <div class="policy-row">
                  <div class="policy-row-left"><span class="policy-dot" style="background:var(--ok)"></span><span>GET 查询订单列表</span></div>
                  <span class="tag-ok">自动放行</span>
                </div>
                <div class="policy-row">
                  <div class="policy-row-left"><span class="policy-dot" style="background:var(--warn)"></span><span>POST 修改订单状态</span></div>
                  <span class="tag-warn">弹窗审批</span>
                </div>
                <div class="policy-row">
                  <div class="policy-row-left"><span class="policy-dot" style="background:var(--danger)"></span><span>删除接口 / 未在目录命令</span></div>
                  <span class="tag-muted" style="background:var(--danger-soft);color:var(--danger)">拦截 · 禁止会话放行</span>
                </div>
              </div>
              <div style="font-family:var(--font-mono);font-size:11px;color:#8fa0bd;padding-top:4px">audit.log · password: <span class="redacted">"[REDACTED]"</span></div>
            </div>
          </article>

          <!-- 3. 安全与脱敏 -->
          <article class="bento-card" data-reveal @pointermove="onCardPointerMove">
            <h3>凭据进系统钥匙串，隐私先脱敏再送模</h3>
            <p>GVA JWT、API Key 与自定义请求头由 macOS Keychain / Windows DPAPI 加密保管，绝不落明文配置，也绝不进入模型上下文。</p>
            <div class="bento-visual">
              <div class="key-row">
                <div class="key-icon"><svg class="od-icon" style="--od-icon-size:18px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2m-3 3 2.5 2.5m-.5-4.5 2.5 2.5"/></svg></div>
                <div class="key-meta">
                  <b>系统级凭据保险箱</b>
                  <small>Keychain / DPAPI · 非本机地址强制 HTTPS</small>
                </div>
              </div>
              <div class="pii-box">
                <div class="od-row" style="--od-gap:8px;justify-content:space-between"><span class="pii-old">13812345678</span><span style="font-family:var(--font-sans);font-size:11px;color:var(--text-muted)">手机号</span></div>
                <div class="od-row" style="--od-gap:8px;justify-content:space-between"><span class="pii-new">138****5678</span><span style="font-family:var(--font-sans);font-size:11px;color:var(--ok)">自动脱敏</span></div>
                <div class="od-row" style="--od-gap:8px;justify-content:space-between"><span class="pii-new">1101********1234</span><span style="font-family:var(--font-sans);font-size:11px;color:var(--ok)">身份证脱敏</span></div>
              </div>
            </div>
          </article>

          <!-- 4. 技能蒸馏与自动化 -->
          <article class="bento-card" data-reveal @pointermove="onCardPointerMove">
            <h3>成功经验沉淀为技能，重复工作交给计划</h3>
            <p>把跑通的业务对话一键蒸馏成标准 GVA Skill；支持官方技能市场、外部 MCP、定时巡检、受控浏览器分屏与 Computer Use。</p>
            <div class="bento-visual">
              <div class="distill-flow">
                <div class="distill-node">业务对话</div>
                <div class="distill-arrow"><svg class="od-icon" style="--od-icon-size:16px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></div>
                <div class="distill-node is-hl">Skill 蒸馏</div>
                <div class="distill-arrow"><svg class="od-icon" style="--od-icon-size:16px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></div>
                <div class="distill-node">定时复用</div>
              </div>
              <div class="model-tags">
                <span v-for="tag in modelTags" :key="tag" class="model-tag">{{ tag }}</span>
              </div>
              <div style="font-size:11.5px;color:var(--text-muted);font-family:var(--font-mono);margin-top:4px">会话亲和前缀缓存 · 实时缓存命中率 / TTFT / 吞吐监控</div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- ===================== 02 业务场景 ===================== -->
    <section class="section" id="scenarios">
      <div class="container">
        <div class="sec-head" data-reveal>
          <h2>一句话发起，剩下的交给它</h2>
        </div>

        <div class="scen-layout">
          <div class="scen-tabs" role="tablist" aria-label="业务场景切换">
            <button
              v-for="(scen, index) in scenarioList"
              :key="scen.key"
              :ref="(el) => { scenTabRefs[index] = el }"
              type="button"
              class="scen-tab"
              role="tab"
              :id="`tab-${scen.key}`"
              :aria-controls="`pane-${scen.key}`"
              :aria-selected="String(activeScenario === scen.key)"
              :tabindex="activeScenario === scen.key ? 0 : -1"
              @click="activateScenario(scen.key)"
              @keydown="onScenarioKeydown($event, index)"
            >
              <span class="scen-tab-top">
                <span class="scen-tab-title">{{ scen.title }}</span>
                <span class="scen-num">{{ scen.num }}</span>
              </span>
              <span class="scen-tab-desc">{{ scen.desc }}</span>
            </button>
          </div>

          <div class="scen-stage">
            <!-- 场景 1：查数据（同步新版 InlineChartCard 暗色主题折线图） -->
            <div v-show="activeScenario === 'query'" class="scen-pane is-in" role="tabpanel" id="pane-query" aria-labelledby="tab-query">
              <div class="msg-user" style="font-size:13px">对比这周和上周的各渠道订单量，画个趋势对比。</div>
              <div class="chart-wrap" style="flex:1;display:flex;flex-direction:column;justify-content:center">
                <div class="h-chart-head" style="margin-bottom:14px">
                  <div class="h-chart-head-left">
                    <span class="h-chart-title">渠道订单量周环比</span>
                    <span class="h-chart-kind-pill">趋势折线</span>
                  </div>
                  <span class="od-row" style="--od-gap:14px;font-size:11.5px;font-weight:400">
                    <span class="od-row" style="--od-gap:5px;color:#a8b0bc"><i style="width:7px;height:7px;border-radius:50%;background:#4b82f6;display:inline-block"></i>本周</span>
                    <span class="od-row" style="--od-gap:5px;color:#a8b0bc"><i style="width:7px;height:7px;border-radius:50%;background:#38bdf8;display:inline-block"></i>上周</span>
                  </span>
                </div>
                <svg viewBox="0 0 560 210" style="width:100%;height:auto;display:block" role="img" aria-label="本周与上周渠道订单量趋势对比折线图（示例数据）">
                  <defs>
                    <linearGradient id="gvaLineAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#4b82f6" stop-opacity="0.30"/>
                      <stop offset="75%" stop-color="#4b82f6" stop-opacity="0.05"/>
                      <stop offset="100%" stop-color="#4b82f6" stop-opacity="0"/>
                    </linearGradient>
                  </defs>
                  <g stroke="#1c212a" stroke-width="1" stroke-dasharray="4 4">
                    <line x1="44" y1="24" x2="540" y2="24"/><line x1="44" y1="74" x2="540" y2="74"/><line x1="44" y1="124" x2="540" y2="124"/>
                  </g>
                  <line x1="44" y1="174" x2="540" y2="174" stroke="#242a34" stroke-width="1"/>
                  <g font-size="11" fill="#8b94a2" font-family="sans-serif">
                    <text x="14" y="28">400</text><text x="14" y="78">300</text><text x="14" y="128">200</text><text x="14" y="178">100</text>
                    <text x="44" y="198">周一</text><text x="126" y="198">周二</text><text x="208" y="198">周三</text><text x="290" y="198">周四</text><text x="372" y="198">周五</text><text x="454" y="198">周六</text><text x="522" y="198">周日</text>
                  </g>
                  <polygon points="54,108 136,90 218,98 300,62 382,74 464,40 530,34 530,174 54,174" fill="url(#gvaLineAreaGrad)"/>
                  <polyline points="54,132 136,118 218,122 300,96 382,104 464,70 530,58" fill="none" stroke="#38bdf8" stroke-opacity="0.72" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline class="line-draw" points="54,108 136,90 218,98 300,62 382,74 464,40 530,34" fill="none" stroke="#4b82f6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
                  <g fill="#0c0e12" stroke="#4b82f6" stroke-width="2"><circle cx="54" cy="108" r="3.5"/><circle cx="136" cy="90" r="3.5"/><circle cx="218" cy="98" r="3.5"/><circle cx="300" cy="62" r="3.5"/><circle cx="382" cy="74" r="3.5"/><circle cx="464" cy="40" r="3.5"/><circle cx="530" cy="34" r="3.5"/></g>
                </svg>
              </div>
              <div class="od-cluster" style="--od-gap:8px">
                <span class="tag-ok">已核对权限</span>
                <span class="tag-blue">InlineChartCard 内联图表</span>
                <span class="tag-muted">支持加入驾驶舱 / 保存图片</span>
              </div>
            </div>

            <!-- 场景 2：办业务（同步新版 ApprovalCard 批量明细核对） -->
            <div v-show="activeScenario === 'write'" class="scen-pane is-in" role="tabpanel" id="pane-write" aria-labelledby="tab-write">
              <div class="msg-user" style="font-size:13px">把这三张超时订单的负责人改给售后主管，备注原因。</div>
              <div class="h-scen-approval">
                <div class="ac-title-row" style="margin-bottom:8px">
                  <div class="ac-title-group">
                    <strong class="ac-title" style="font-size:13.5px">批量更新订单负责人</strong>
                    <span class="ac-risk-tag risk-medium">中风险</span>
                  </div>
                  <span class="ac-count-text">共 3 条 · 遇错继续并汇总</span>
                </div>
                <table class="diff-table">
                  <thead><tr><th>#</th><th>订单号</th><th>变更项</th><th>调用接口</th></tr></thead>
                  <tbody>
                    <tr><td class="od-nowrap" style="color:var(--h-fg-3);font-family:var(--font-mono)">1</td><td class="od-nowrap">#1024</td><td><span class="diff-old">客服 A 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--h-fg-2)">order.update</td></tr>
                    <tr><td class="od-nowrap" style="color:var(--h-fg-3);font-family:var(--font-mono)">2</td><td class="od-nowrap">#1025</td><td><span class="diff-old">客服 B 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--h-fg-2)">order.update</td></tr>
                    <tr><td class="od-nowrap" style="color:var(--h-fg-3);font-family:var(--font-mono)">3</td><td class="od-nowrap">#1031</td><td><span class="diff-old">客服 A 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--h-fg-2)">order.update</td></tr>
                  </tbody>
                </table>
              </div>
              <div class="od-cluster" style="--od-gap:8px;margin-top:auto">
                <span class="tag-ok">本次会话内复用授权</span>
                <span class="tag-muted">生产环境切换时顶栏醒目提醒</span>
              </div>
            </div>

            <!-- 场景 3：定时巡检（同步新版 SchedulesView 卡片样式） -->
            <div v-show="activeScenario === 'auto'" class="scen-pane is-in" role="tabpanel" id="pane-auto" aria-labelledby="tab-auto">
              <div class="msg-user" style="font-size:13px">每天上午 9 点检查超时未处理工单，生成清单发给我。</div>
              <div class="h-sched-card">
                <div class="h-sched-top">
                  <strong>每日超时工单巡检</strong>
                  <span class="h-sched-switch on"><i class="h-switch-track"><b></b></i><span>已开启</span></span>
                </div>
                <div class="h-sched-meta">
                  <span>每天 09:00</span>
                  <code>0 9 * * *</code>
                  <span>·</span>
                  <span>下次 明天 09:00</span>
                  <span>·</span>
                  <span class="is-ok">只读保护</span>
                </div>
                <div class="h-sched-prompt">每天上午 09:00（UTC+8）自动拉取 GVA 超时未处理工单清单，生成独立执行报告对话。</div>
              </div>
              <div class="h-callout-hint" style="justify-content:space-between">
                <div class="od-stack" style="--od-gap:2px">
                  <strong style="font-size:13px;color:var(--h-fg);font-weight:600">跑通后，一键“沉淀为可复用 Skill”</strong>
                  <span style="font-size:12px;color:var(--h-fg-3)">自动总结标准步骤与 API 清单，下次直接复用。</span>
                </div>
                <span class="tag-blue">Skill</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================== 03 快速开始 ===================== -->
    <section class="section section-alt" id="quickstart">
      <div class="container">
        <div class="sec-head" data-reveal>
          <h2>三步接入你的 GVA 后台</h2>
          <p>基于 GVA 原生登录与权限体系，无需改造既有业务。</p>
        </div>

        <div class="steps-grid">
          <div class="step-card" data-reveal>
            <span class="step-num">01</span>
            <h3>启动后台与 MCP 服务</h3>
            <p>启动 GVA 主服务（默认 <code>:8888</code>），在后台「AI 工坊 → Mcp Tools管理」启动 MCP 独立服务（默认 <code>:8889</code>）。</p>
          </div>
          <div class="step-card" data-reveal>
            <span class="step-num">02</span>
            <h3>登录并选择模型</h3>
            <p>用 GVA 账号密码或管理员 API Token 登录；内置 DeepSeek、OpenAI、Anthropic、Ollama 等模型预设，填入 Key 即用。</p>
          </div>
          <div class="step-card" data-reveal>
            <span class="step-num">03</span>
            <h3>用自然语言办业务</h3>
            <p>能力目录按角色自动同步。查询直接出结果，写操作弹卡确认；也可随时一键免登跳进网页后台核对。</p>
          </div>
        </div>

        <!-- 首次安装系统安全提示放行说明（暂未配置商业代码签名证书） -->
        <div id="install-trust" class="install-trust-card" data-reveal>
          <div class="install-trust-head">
            <span class="install-trust-badge" aria-hidden="true">
              <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
            </span>
            <div>
              <h3>首次安装提示「未知发布者 / 已损坏」怎么办？</h3>
              <p>
                当前安装包暂未接入商业代码签名与 Apple 公证，首次打开会触发系统默认安全拦截，属正常现象。建议从本页或
                <a :href="RELEASES_PAGE_URL" target="_blank" rel="noopener">官方发布页</a>
                下载并核对 <code>SHA256SUMS.txt</code> 后按以下方式放行：
              </p>
            </div>
          </div>

          <div class="install-trust-grid">
            <div class="install-trust-item">
              <div class="install-trust-os">
                <span class="install-os-pill">Windows</span>
                <span>Microsoft Defender SmartScreen 拦截</span>
              </div>
              <ol class="install-trust-steps">
                <li>双击安装包后若弹出「<strong>Windows 已保护你的电脑</strong>」蓝色窗口；</li>
                <li>点击窗口中的「<strong>更多信息</strong>」→ 再点击右下角「<strong>仍要运行</strong>」即可继续安装。</li>
              </ol>
            </div>

            <div class="install-trust-item">
              <div class="install-trust-os">
                <span class="install-os-pill">macOS</span>
                <span>Gatekeeper 提示「无法验证开发者」或「已损坏」</span>
              </div>
              <ol class="install-trust-steps">
                <li>先将 <code>GVA Harness.app</code> 拖入「应用程序（Applications）」目录；</li>
                <li>
                  打开「终端」执行下方命令移除下载隔离标记（或在「系统设置 → 隐私与安全性」底部点「<strong>仍要打开</strong>」）：
                </li>
                <li>首次放行后，后续版本支持在客户端内直接自动更新，无需重复执行命令。</li>
              </ol>
              <div class="install-cmd-box">
                <code>{{ macQuarantineCmd }}</code>
                <button type="button" class="install-copy-btn" @click="onCopyMacCmd">
                  复制命令
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================== 04 Final CTA ===================== -->
    <section class="final-cta" data-reveal>
      <div class="container" style="display:flex;flex-direction:column;align-items:center">
        <h2>让 GVA 后台，<span>开口即办</span></h2>
        <p>了解更多 GVA 生态动态，或加入社区与开发者一起交流。</p>
        <div class="final-links">
          <a class="final-link-btn" href="/">GVA 官网</a>
          <a class="final-link-btn" href="https://plugin.gin-vue-admin.com/community" target="_blank" rel="noopener">GVA 社区</a>
          <a class="final-link-btn" href="https://plugin.gin-vue-admin.com/" target="_blank" rel="noopener">插件市场</a>
          <a class="final-link-btn" href="https://github.com/flipped-aurora/gin-vue-admin" target="_blank" rel="noopener">GitHub</a>
        </div>
      </div>
    </section>

    <!-- ===================== Footer ===================== -->
    <footer class="site-footer">
      <div class="container-wide">
        <div class="footer-grid">
          <div class="footer-brand-col">
            <div class="footer-brand">
              <img src="/logo.png" width="30" height="30" alt="Gin-Vue-Admin Logo">
              <span>Gin-Vue-Admin</span>
            </div>
            <p class="footer-desc">让开发者更高效地构建系统，也让系统中的 API 与业务流程被 AI 理解和调用。</p>
          </div>
          <div class="footer-col">
            <h4>产品</h4>
            <a href="/gva-harness">GVA Harness</a>
            <a href="/">GVA 3.0</a>
            <a href="https://plugin.gin-vue-admin.com/#/layout/home" target="_blank" rel="noopener">插件市场</a>
            <a href="https://plugin.gin-vue-admin.com/license" target="_blank" rel="noopener">商业授权</a>
          </div>
          <div class="footer-col">
            <h4>资源</h4>
            <a href="/guide/start-quickly/initialization">快速上手</a>
            <a href="/guide/server/mcp">MCP 服务配置</a>
            <a href="/changelog">更新日志</a>
            <a href="https://github.com/flipped-aurora/gin-vue-admin" target="_blank" rel="noopener">GitHub</a>
          </div>
          <div class="footer-col">
            <h4>授权与支持</h4>
            <a href="/empower/check">授权查询</a>
            <a href="/guide/manual/qa">常见问题</a>
            <a href="/customize">定制服务</a>
          </div>
        </div>
        <div class="footer-bottom">
          <span>Copyright © 2020-{{ new Date().getFullYear() }} Flipped-aurora Open Source Community</span>
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">鲁ICP备17040210号-2</a>
        </div>
        <div class="gva-harness-legal">
          <a href="/terms">Terms of Service</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/refund">Refund Policy</a>
        </div>
      </div>
    </footer>

    <div class="toast" :class="{ 'is-visible': toastState.visible }" role="status" aria-live="polite">{{ toastState.message }}</div>
  </div>
</template>

<style lang="scss">
@property --gva-answer-aura-angle {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

/* 让 Harness 整页跑通全宽深色视觉，并复用官网 VitePress 顶栏 */
.gva-harness-page {
  background: #0a0b0e;
}
.gva-harness-page .VPContent {
  padding-top: 0 !important;
}
.gva-harness-page .VPPage {
  margin: 0 !important;
  padding: 0 !important;
}
.gva-harness-page .gva-harness + p:empty {
  display: none;
}
#app:has(.gva-harness-page) {
  overflow-x: clip;
}

/* Harness 顶栏：仅在 AI 桌面端页面保持背景完全透明 */
.gva-harness-layout .VPNavBar,
.gva-harness-layout .VPNav,
.gva-harness-layout .VPLocalNav,
.dark .gva-harness-layout .VPNavBar,
.dark .gva-harness-layout .VPNav,
.dark .gva-harness-layout .VPLocalNav,
body.gva-nav-scrolled .gva-harness-layout .VPNavBar,
body.gva-nav-scrolled .gva-harness-layout .VPNav,
body.gva-nav-scrolled .gva-harness-layout .VPLocalNav,
.dark body.gva-nav-scrolled .gva-harness-layout .VPNavBar,
.dark body.gva-nav-scrolled .gva-harness-layout .VPNav,
.dark body.gva-nav-scrolled .gva-harness-layout .VPLocalNav,
.gva-harness-layout .VPNavBar .content,
.gva-harness-layout .VPNav .content,
.dark .gva-harness-layout .VPNavBar .content,
.dark .gva-harness-layout .VPNav .content,
body.gva-nav-scrolled .gva-harness-layout .VPNavBar .content,
body.gva-nav-scrolled .gva-harness-layout .VPNav .content,
.dark body.gva-nav-scrolled .gva-harness-layout .VPNavBar .content,
.dark body.gva-nav-scrolled .gva-harness-layout .VPNav .content {
  background-color: transparent !important;
  border-bottom-color: transparent !important;
  backdrop-filter: none !important;
}
.gva-harness-layout .VPNavBar .VPNavBarTitle .title,
.gva-harness-layout .VPNavBar .VPNavBarTitle .title span,
.dark .gva-harness-layout .VPNavBar .VPNavBarTitle .title,
.dark .gva-harness-layout .VPNavBar .VPNavBarTitle .title span {
  color: rgba(240, 244, 252, 0.92) !important;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuLink,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup .button,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup .button .text,
.gva-harness-layout .VPNavBar .VPNavBarSearchButton,
.gva-harness-layout .VPNavBarSearch .DocSearch-Button-Placeholder,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuLink,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup .button,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup .button .text {
  color: rgba(240, 244, 252, 0.88) !important;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuLink:hover,
.gva-harness-layout .VPNavBar .VPNavBarMenuLink.active,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuLink.active,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:hover .button,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:hover .button .text,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup.active .button,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup.active .button .text {
  color: #6b9bf8 !important;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup .menu .VPMenu {
  background-color: rgba(18, 22, 31, 0.96) !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup .menu .VPMenuLink .link {
  color: rgba(240, 244, 252, 0.86) !important;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup .menu .VPMenuLink .link:hover {
  background-color: rgba(255, 255, 255, 0.08) !important;
  color: #6b9bf8 !important;
}
.gva-harness-layout .VPNavBar .divider {
  display: none !important;
}
.gva-harness-layout .VPNavBar .hamburger .container span {
  background-color: rgba(240, 244, 252, 0.9) !important;
}
.gva-harness-layout .DocSearch-Button {
  background: rgba(255, 255, 255, 0.06) !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
}
.gva-harness-layout .VPNavBar .DocSearch-Search-Icon {
  color: rgba(240, 244, 252, 0.85) !important;
}
.gva-harness-layout .VPNavBar .gva-gh__logo {
  filter: brightness(0) invert(1);
}
.gva-harness-layout .VPNavBar .VPNavBarMenuLink[href^="/guide/start-quickly/initialization"],
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type > .button,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type > .button .text,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type > .button,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type > .button .text {
  color: #ffffff !important;
  font-weight: 500;
}
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type:hover > .button,
.gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type:hover > .button .text,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type:hover > .button,
.dark .gva-harness-layout .VPNavBar .VPNavBarMenuGroup:first-of-type:hover > .button .text {
  color: #6b9bf8 !important;
}
/* 移动端抽屉背景与链接配色 */
.gva-harness-layout .VPNavScreen {
  background-color: #0c0e14 !important;
}
.gva-harness-layout .VPNavScreen .VPNavScreenMenuLink,
.gva-harness-layout .VPNavScreen .VPNavScreenMenuGroup .button,
.gva-harness-layout .VPNavScreen .VPNavScreenMenuGroup .button .button-text,
.gva-harness-layout .VPNavScreen .VPNavScreenMenuGroup:first-of-type > .button,
.gva-harness-layout .VPNavScreen .VPNavScreenMenuGroup:first-of-type > .button .button-text,
.gva-harness-layout .VPNavScreen .VPNavScreenMenuGroupLink,
.gva-harness-layout .VPNavScreen .vpi-chevron-down {
  color: #ffffff !important;
}
.gva-harness-layout .VPNavScreen .VPNavScreenMenuLink[href="/gva-harness"] {
  color: #6b9bf8 !important;
  font-weight: 600;
}
.gva-harness-layout .VPNavScreen .VPNavScreenAppearance,
.gva-harness-layout .VPNavScreen .VPNavScreenAppearance .text {
  color: #e5ebf7 !important;
}
.gva-harness-layout .VPNavScreen .VPNavScreenAppearance .container {
  background-color: rgba(255, 255, 255, 0.05) !important;
  border-color: rgba(255, 255, 255, 0.12) !important;
}
</style>

<style scoped lang="scss">
.gva-harness {
  --gva-primary: #2264F2;
  --gva-primary-bright: #5b8ef7;
  --gva-primary-hover: #3b76f5;
  --gva-primary-soft: rgba(34, 100, 242, 0.16);

  /* 最新 GVA Harness 桌面端暗夜扁平化设计令牌（对齐 src/renderer/style.css） */
  --h-bg: #0c0e12;
  --h-bg-elev: #101318;
  --h-panel: #0f1217;
  --h-surface: #151920;
  --h-surface-hi: #1b2028;
  --h-line: #242a34;
  --h-line-soft: #1c212a;
  --h-fg: #e8ebf0;
  --h-fg-2: #a8b0bc;
  --h-fg-3: #8b94a2;

  --text-strong: #f3f5f9;
  --text-body: rgba(232, 235, 240, 0.78);
  --text-muted: #8b94a2;
  --text-faint: #6f7887;

  --line-soft: #1c212a;
  --line: #242a34;
  --line-strong: #313947;

  --ok: #5bc97d;
  --ok-soft: #13241a;
  --warn: #e3b45e;
  --warn-soft: #292317;
  --danger: #e07777;
  --danger-soft: #2a1b1d;

  --ds-window-bg: var(--h-bg);
  --ds-window-sidebar: var(--h-panel);
  --radius-pill: 999px;
  --radius-lg: 20px;
  --shadow-window: 0 48px 120px -32px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.06);
  --shadow-card: 0 16px 40px -20px rgba(0, 0, 0, 0.55);
  --font-sans: var(--vp-font-family-base);
  --font-mono: 'SF Mono', ui-monospace, SFMono-Regular, Menlo, 'JetBrains Mono', Consolas, monospace;

  position: relative;
  color: var(--text-body);
  background: #0a0b0e;
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.65;
  overflow-wrap: break-word;

  *, *::before, *::after { box-sizing: border-box; }
  button { font-family: inherit; cursor: pointer; }
  a { color: inherit; text-decoration: none !important; font-weight: inherit; }
  a:hover { color: inherit; }
  p { margin: 0; }
  h1, h2, h3, h4 { margin: 0; letter-spacing: normal; line-height: 1.4; }
  h1, h2, h3, h4, p { font-style: normal; }
  code { font-family: var(--font-mono); }
  .od-icon { display: inline-block; inline-size: var(--od-icon-size, 1em); block-size: var(--od-icon-size, 1em); flex: none; }
  .od-row { display: flex; align-items: center; gap: var(--od-gap, 8px); }
  .od-stack { display: flex; flex-direction: column; gap: var(--od-gap, 8px); }
  .od-cluster { display: flex; flex-wrap: wrap; align-items: center; gap: var(--od-gap, 8px); }
  .od-nowrap { white-space: nowrap; }
  [hidden] { display: none !important; }
}

.container, .container-wide {
  width: min(100% - 48px, 1100px);
  margin-inline: auto;
}
.container-wide { width: min(100% - 48px, 1180px); }

/* ---------- Buttons ---------- */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 24px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 500;
  border: 1px solid transparent;
  white-space: nowrap;
  transition: transform 0.18s ease, background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, color 0.2s ease;
}
.btn-primary {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  color: #fff !important;
  background: linear-gradient(180deg, #3474f6 0%, #1f5be0 100%);
  box-shadow: 0 8px 28px -8px rgba(34, 100, 242, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.22);
}
.btn-primary::after {
  content: "";
  position: absolute;
  top: 50%; left: 50%;
  width: 150%; aspect-ratio: 1;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.18);
  opacity: 0;
  z-index: -1;
  transform: translate(-50%, -50%) scale(0);
  transition: transform 0.36s ease-out, opacity 0.1s ease;
}
.btn-primary:hover::after { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.btn-primary:hover { background: linear-gradient(180deg, #4480ff 0%, #2b68ec 100%); color: #fff !important; transform: translateY(-1px); }
.btn-secondary {
  color: var(--h-fg) !important;
  background: rgba(21, 25, 32, 0.88);
  border-color: var(--h-line);
  box-shadow: 0 8px 24px -12px rgba(0, 0, 0, 0.65);
}
.btn-secondary:hover {
  background: var(--h-surface-hi);
  border-color: rgba(91, 142, 247, 0.45);
  color: #fff !important;
  transform: translateY(-1px);
}

/* Download split button + dropdown
   注意：下拉菜单的祖先 .hero-inner / .hero-actions 都创建了层叠上下文（z-index: 1），
   而预览窗口 .preview-stage 为 z-index: 2，所以必须提高 .hero-actions 与 .dl-menu 的 z-index 才能盖住预览窗口。 */
.dl-wrap { position: relative; display: inline-flex; }
.dl-wrap.is-open { z-index: 100; }
.dl-main { border-top-right-radius: 0; border-bottom-right-radius: 0; padding: 0 18px 0 20px; }
.dl-source-pill {
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  padding: 4px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}
.dl-source-pill.is-subtle {
  background: rgba(232, 235, 240, 0.07);
  border: 1px solid var(--h-line);
  color: var(--h-fg-2);
}
.dl-toggle {
  border-top-left-radius: 0; border-bottom-left-radius: 0;
  border-top-right-radius: 12px; border-bottom-right-radius: 12px;
  padding: 0 13px; min-height: 48px;
  color: #fff;
  background: linear-gradient(180deg, #2a6aee 0%, #1b52d4 100%);
  border: 1px solid transparent;
  border-left: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 8px 28px -8px rgba(34, 100, 242, 0.65);
  display: inline-flex; align-items: center; justify-content: center;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}
.dl-toggle:hover { background: #2f6bf0; }
.dl-toggle.is-secondary {
  color: var(--h-fg-2);
  background: rgba(21, 25, 32, 0.88);
  border: 1px solid var(--h-line);
  border-left: 1px solid var(--h-line-soft);
  box-shadow: 0 8px 24px -12px rgba(0, 0, 0, 0.65);
}
.dl-toggle.is-secondary:hover {
  background: var(--h-surface-hi);
  border-color: rgba(91, 142, 247, 0.45);
  color: #fff;
}
.dl-menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 999;
  min-width: 256px;
  padding: 6px;
  border-radius: 12px;
  background: var(--h-bg-elev);
  border: 1px solid var(--h-line);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.62);
  text-align: left;
}
.dl-menu-right { left: auto; right: 0; }
.dl-menu-head {
  padding: 6px 10px 7px;
  font-size: 11px;
  font-weight: 500;
  color: var(--h-fg-3);
  border-bottom: 1px solid var(--h-line-soft);
  margin-bottom: 4px;
}
.dl-menu a {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 8px 10px;
  border-radius: 8px;
  color: var(--h-fg) !important;
  font-size: 13.5px;
  text-align: left;
  transition: background-color 0.15s ease;
}
.dl-menu a:hover { background: rgba(91, 142, 247, 0.12); }
.dl-item-left { display: inline-flex; align-items: center; gap: 6px; }
.dl-rec-tag {
  font-size: 10px;
  font-weight: 500;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(34, 100, 242, 0.18);
  color: var(--gva-primary-bright);
}
.dl-item-sub { font-size: 12px; color: var(--h-fg-3); }
.dl-menu-sep { height: 1px; background: var(--h-line-soft); margin: 4px 6px; }
.dl-menu-foot {
  min-height: 36px !important;
  font-size: 12.5px !important;
  color: var(--gva-primary-bright) !important;
}
.hero-meta-link {
  display: inline-flex; align-items: center; gap: 4px;
  color: rgba(186, 200, 224, 0.72) !important;
  transition: color 0.16s ease;
}
.hero-meta-link:hover { color: var(--gva-primary-bright) !important; }

/* ---------- Hero ---------- */
.hero {
  position: relative;
  padding: calc(var(--vp-nav-height, 64px) + 80px) 0 88px;
  background: linear-gradient(180deg, #0a0b0e 0%, #0d1017 72%, #0c0e14 100%);
  overflow: hidden;
}
.hero-aurora {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  mask-image: linear-gradient(#000 68%, transparent 100%);
  -webkit-mask-image: linear-gradient(#000 68%, transparent 100%);
}
.hero-blob { position: absolute; will-change: transform; filter: blur(88px); }
.hero-blob.b1 {
  width: 720px; height: 520px; left: -6%; top: -6%;
  border-radius: 58% 42% 63% 37% / 45% 56% 44% 55%;
  background: radial-gradient(ellipse at 45% 45%, rgba(45, 212, 191, 0.3) 0%, rgba(52, 211, 153, 0.2) 42%, transparent 74%);
  animation: blobDrift1 26s ease-in-out infinite alternate;
}
.hero-blob.b2 {
  width: 780px; height: 540px; right: -8%; top: -4%;
  border-radius: 42% 58% 38% 62% / 56% 40% 60% 44%;
  background: radial-gradient(ellipse at 55% 50%, rgba(56, 189, 248, 0.3) 0%, rgba(59, 130, 246, 0.22) 46%, transparent 74%);
  animation: blobDrift2 30s ease-in-out infinite alternate;
}
.hero-blob.b3 {
  width: 620px; height: 460px; left: 24%; top: 12%;
  border-radius: 63% 37% 54% 46% / 38% 62% 38% 62%;
  background: radial-gradient(ellipse at center, rgba(129, 140, 248, 0.26) 0%, rgba(167, 139, 250, 0.16) 48%, transparent 75%);
  animation: blobDrift3 34s ease-in-out infinite alternate;
}
.hero-blob.b4 {
  width: 540px; height: 420px; left: 6%; top: 34%;
  border-radius: 50% 50% 36% 64% / 60% 36% 64% 40%;
  background: radial-gradient(ellipse at center, rgba(110, 231, 183, 0.2) 0%, rgba(34, 211, 238, 0.14) 50%, transparent 74%);
  animation: blobDrift4 24s ease-in-out infinite alternate;
}
@keyframes blobDrift1 {
  0% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); }
  50% { transform: translate3d(90px, 42px, 0) scale(1.1) rotate(12deg); }
  100% { transform: translate3d(36px, 96px, 0) scale(0.95) rotate(-8deg); }
}
@keyframes blobDrift2 {
  0% { transform: translate3d(0, 0, 0) scale(1.04); }
  50% { transform: translate3d(-110px, 64px, 0) scale(0.94); }
  100% { transform: translate3d(-50px, -26px, 0) scale(1.12); }
}
@keyframes blobDrift3 {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(-80px, 56px, 0) scale(1.14); }
  100% { transform: translate3d(70px, -32px, 0) scale(0.96); }
}
@keyframes blobDrift4 {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(120px, -40px, 0) scale(1.12); }
  100% { transform: translate3d(48px, 34px, 0) scale(0.92); }
}
.hero::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(ellipse 70% 55% at 50% 35%, #000 20%, transparent 80%);
  -webkit-mask-image: radial-gradient(ellipse 70% 55% at 50% 35%, #000 20%, transparent 80%);
}
.hero-inner { position: relative; z-index: 3; text-align: center; display: flex; flex-direction: column; align-items: center; }
.hero-actions { position: relative; z-index: 100; }
.hero h1 {
  margin: 0 0 20px;
  color: var(--text-strong);
  font-size: clamp(30px, 4.2vw, 48px);
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-weight: 400;
}
.hero h1 .h1-latin { font-weight: 600; letter-spacing: -0.025em; }
.hero h1 .h1-cn { display: inline-block; font-weight: 400; letter-spacing: 0.06em; margin-top: 6px; }
.hero-sub {
  margin: 0;
  max-width: 640px;
  font-size: 12px;
  line-height: 1.9;
  color: rgba(214, 224, 242, 0.68);
  font-weight: 300;
}
.hero-sub strong { color: rgba(225, 236, 255, 0.86); font-weight: 500; }
.hero-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; margin-top: 32px; }
.hero-meta {
  margin: 16px 0 0;
  font-size: 12px;
  color: rgba(186, 200, 224, 0.4);
  font-weight: 400;
  display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px 20px;
}
.hero-meta span { display: inline-flex; align-items: center; gap: 6px; }

.preview-stage {
  position: relative;
  width: min(100% - 48px, 1080px);
  margin: 56px auto 0;
  z-index: 2;
  perspective: 1600px;
}
.app-window { transform-origin: 50% 0%; animation: windowTiltIn 1.1s cubic-bezier(0.22, 1, 0.36, 1) 0.3s backwards; }
@keyframes windowTiltIn {
  from { opacity: 0; transform: rotateX(12deg) translateY(44px) scale(0.97); }
  to { opacity: 1; transform: rotateX(0deg) translateY(0) scale(1); }
}
.preview-stage::before {
  content: "";
  position: absolute;
  left: 8%; right: 8%; bottom: -28px;
  height: 120px;
  background: radial-gradient(ellipse at center, rgba(34, 100, 242, 0.34) 0%, transparent 70%);
  filter: blur(28px);
  pointer-events: none;
  z-index: -1;
}

/* ---------- Desktop App Mockup Window（对齐最新 GVA Harness 桌面端 UI） ---------- */
.app-window {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 680px;
  border-radius: 14px;
  background: var(--h-bg);
  box-shadow: var(--shadow-window);
  overflow: hidden;
  text-align: left;
  border: 1px solid var(--h-line);
}
.mac-traffic {
  position: absolute;
  top: 14px;
  left: 14px;
  display: flex;
  gap: 7px;
}
.mac-traffic i { width: 10.5px; height: 10.5px; border-radius: 50%; display: block; }
.mac-traffic i:nth-child(1) { background: #ff5f57; }
.mac-traffic i:nth-child(2) { background: #febc2e; }
.mac-traffic i:nth-child(3) { background: #28c840; }

.app-sidebar {
  position: relative;
  z-index: 20;
  height: 100%;
  min-height: 0;
  background: var(--h-panel);
  border-right: 1px solid var(--h-line);
  padding: 36px 14px 12px;
  display: flex; flex-direction: column; gap: 6px;
}
.h-brand {
  display: flex; align-items: center; gap: 10px;
  padding: 0 0 10px;
  flex-shrink: 0;
}
.h-brand-mark {
  width: 34px; height: 34px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(91, 142, 247, 0.28);
  display: grid; place-items: center;
  padding: 4px; flex: none;
}
.h-brand-logo { width: 100%; height: 100%; object-fit: contain; display: block; }
.h-brand-copy { min-width: 0; }
.h-brand-title { font-size: 14px; font-weight: 600; line-height: 1.25; color: var(--h-fg); letter-spacing: 0.01em; }
.h-brand-sub { font-size: 10.5px; color: var(--h-fg-3); margin-top: 2px; line-height: 1.25; }

.side-nav { display: flex; flex-direction: column; gap: 2px; }
.side-btn {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; height: 30px; padding: 0 10px;
  border: 1px solid transparent; border-radius: 8px;
  background: transparent;
  color: var(--h-fg-2);
  font-size: 12.5px; font-weight: 500; text-align: left;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.side-btn:hover { background: rgba(232, 235, 240, 0.05); color: var(--h-fg); }
.side-btn.is-active {
  background: color-mix(in srgb, #2264f2 10%, #151920);
  border-color: rgba(91, 142, 247, 0.24);
  color: var(--gva-primary-bright);
  font-weight: 600;
}
.side-btn-left { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.side-btn-right { display: inline-flex; align-items: center; gap: 5px; flex: none; }
.side-btn-left .od-icon { color: var(--h-fg-3); transition: color 0.14s ease; }
.side-btn:hover .side-btn-left .od-icon { color: var(--h-fg-2); }
.side-btn.is-active .side-btn-left .od-icon { color: var(--gva-primary-bright); }
.side-new-hint {
  display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; border-radius: 5px; color: var(--h-fg-3); opacity: 0.65;
}
.side-pill {
  font-size: 10.5px; line-height: 1; min-width: 22px; height: 18px; padding: 0 6px;
  border-radius: 999px; display: inline-flex; align-items: center; justify-content: center;
  background: rgba(232, 235, 240, 0.06); border: 1px solid var(--h-line-soft);
  color: var(--h-fg-3); font-variant-numeric: tabular-nums;
}
.side-btn.is-active .side-pill:not(.is-warn) {
  background: rgba(34, 100, 242, 0.18);
  border-color: rgba(91, 142, 247, 0.34);
  color: var(--gva-primary-bright);
  font-weight: 600;
}
.side-pill.is-warn {
  background: rgba(227, 180, 94, 0.14);
  border-color: rgba(227, 180, 94, 0.3);
  color: var(--warn);
}
.nav-beta-tag {
  font-size: 9.5px; font-weight: 600; letter-spacing: 0.02em; line-height: 1;
  padding: 2px 5px; border-radius: 999px;
  background: rgba(227, 180, 94, 0.16);
  border: 1px solid rgba(227, 180, 94, 0.36);
  color: var(--warn);
  flex: none;
}
.side-dash-list {
  display: flex; flex-direction: column; gap: 2px;
  margin: 1px 0 3px 12px; padding-left: 8px;
  border-left: 1px solid var(--h-line-soft);
}
.side-dash-item {
  display: flex; align-items: center; gap: 7px; width: 100%; height: 26px; padding: 0 8px;
  border: 0; border-radius: 6px; background: transparent;
  color: var(--h-fg-2); font-size: 12px; text-align: left;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.side-dash-item:hover { background: var(--h-surface-hi); color: var(--h-fg); }
.side-dash-item.is-active { background: var(--gva-primary-soft); color: var(--gva-primary-bright); font-weight: 500; }
.side-dash-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--gva-primary-bright); flex: none; }
.side-dash-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.side-dash-star { color: var(--warn); flex: none; }

.nav-more-wrap { position: relative; margin-top: 1px; }
.nav-more-chev { color: var(--h-fg-3); transition: transform 0.14s ease, color 0.14s ease; }
.nav-more-chev.open { transform: rotate(180deg); color: var(--gva-primary-bright); }
.nav-more-active-label {
  max-width: 82px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 10.5px; line-height: 17px; padding: 0 5px; border-radius: 4px;
  color: var(--gva-primary-bright); background: var(--gva-primary-soft);
  border: 1px solid rgba(91, 142, 247, 0.28); font-weight: 500;
}
.nav-more-popover {
  position: absolute; left: -2px; right: -2px; top: calc(100% + 6px); z-index: 60;
  background: var(--h-bg-elev); border: 1px solid var(--h-line); border-radius: 10px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  padding: 6px; display: flex; flex-direction: column; gap: 2px;
}
.nav-more-pop-head { font-size: 10.5px; font-weight: 500; color: var(--h-fg-3); padding: 4px 8px 5px; }

.side-rule { height: 1px; background: var(--h-line-soft); margin: 6px 0 4px; flex: none; }
.side-section { display: flex; flex-direction: column; gap: 4px; }
.side-conv-section { flex: 1; min-height: 0; }
.side-conv-head { display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
.side-conv-head-left { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: var(--h-fg-3); }
.side-conv-count { font-weight: 400; font-size: 10.5px; color: var(--h-fg-3); font-variant-numeric: tabular-nums; }
.side-conv-actions { display: inline-flex; align-items: center; gap: 7px; color: var(--h-fg-3); }
.h-project-row {
  display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 6px;
  border-radius: 6px; color: var(--h-fg); font-size: 12px; font-weight: 500;
}
.h-proj-chev { color: var(--h-fg-3); }
.h-proj-folder { color: var(--gva-primary-bright); opacity: 0.88; }
.h-proj-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.h-proj-count { font-size: 10.5px; color: var(--h-fg-3); font-variant-numeric: tabular-nums; }
.h-project-children {
  display: flex; flex-direction: column; gap: 2px;
  margin-left: 11px; padding-left: 8px;
  border-left: 1px solid var(--h-line-soft);
}
.conv-item {
  display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px;
  border-radius: 6px; border: 1px solid transparent;
  font-size: 12px; color: var(--h-fg-2); cursor: pointer;
}
.conv-item:hover { background: rgba(232, 235, 240, 0.04); color: var(--h-fg); }
.conv-item.is-current {
  color: var(--h-fg); font-weight: 500;
  background: var(--h-surface); border-color: var(--h-line-soft);
}
.conv-title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conv-time { font-size: 10px; color: var(--h-fg-3); flex: none; font-variant-numeric: tabular-nums; }
.conv-live-dot {
  width: 6px; height: 6px; border-radius: 50%; flex: none;
  background: var(--gva-primary);
  box-shadow: 0 0 0 0 rgba(34, 100, 242, 0.6);
  animation: sideDotPulse 1.4s ease-out infinite;
}
@keyframes sideDotPulse {
  0% { box-shadow: 0 0 0 0 rgba(34, 100, 242, 0.6); }
  70% { box-shadow: 0 0 0 5px rgba(34, 100, 242, 0); }
  100% { box-shadow: 0 0 0 0 rgba(34, 100, 242, 0); }
}

.side-account-footer {
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--h-line-soft);
}
.h-account-trigger {
  display: flex; align-items: center; gap: 10px;
  padding: 7px 8px; border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
}
.h-account-avatar-wrap { position: relative; flex: none; }
.h-account-avatar {
  width: 32px; height: 32px; border-radius: 50%;
  background: var(--gva-primary-soft);
  border: 1px solid rgba(91, 142, 247, 0.3);
  color: var(--gva-primary-bright);
  font-size: 12.5px; font-weight: 600;
  display: grid; place-items: center;
}
.h-account-dot {
  position: absolute; right: -1px; bottom: -1px;
  width: 9px; height: 9px; border-radius: 50%;
  border: 2px solid var(--h-panel);
  background: var(--ok);
}
.h-account-info { flex: 1; min-width: 0; }
.h-account-name { font-size: 12.5px; font-weight: 600; color: var(--h-fg); line-height: 1.3; }
.h-account-sub { font-size: 11px; color: var(--h-fg-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
.h-account-chev { color: var(--h-fg-3); flex: none; }

.dot { width: 6px; height: 6px; border-radius: 999px; background: var(--ok); flex: none; display: inline-block; }

.app-main {
  display: flex; flex-direction: column;
  min-width: 0; min-height: 0; height: 100%;
  overflow: hidden;
  background: var(--h-bg);
}
.app-topbar {
  height: 46px; flex: none;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 0 16px;
  background: var(--h-bg);
  border-bottom: 1px solid var(--h-line-soft);
}
.topbar-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.top-icon-group { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.top-icon-solo {
  width: 28px; height: 28px; border-radius: 6px;
  display: grid; place-items: center;
  color: var(--h-fg-2); background: transparent;
}
.top-icon-solo.is-accent { color: var(--gva-primary-bright); }
.topbar-title { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--h-fg); font-size: 13.5px; font-weight: 600; }
.topbar-tools { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.top-env-trigger {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px;
  border-radius: 6px; color: var(--h-fg-2); font-size: 12px; font-weight: 500;
  background: transparent; border: 1px solid transparent;
}
.top-actions-sep { width: 1px; height: 14px; background: var(--h-line-soft); margin: 0 2px; flex: none; }

.app-body {
  padding: 18px 24px 20px;
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--h-line) transparent;
}
.app-body::-webkit-scrollbar { width: 6px; }
.app-body::-webkit-scrollbar-track { background: transparent; }
.app-body::-webkit-scrollbar-thumb { background: var(--h-line); border-radius: 3px; }
.app-body::-webkit-scrollbar-thumb:hover { background: var(--h-fg-3); }
.h-chat-stream { display: flex; flex-direction: column; gap: 14px; }

/* 用户消息气泡（对齐 ChatWorkspace .msg-user .bubble） */
.msg-user {
  margin-left: auto; max-width: 82%; width: fit-content;
  padding: 9px 14px;
  border-radius: 10px 10px 4px 10px;
  background: color-mix(in srgb, #5b8ef7 7%, #151920);
  border: 1px solid color-mix(in srgb, #5b8ef7 22%, #242a34);
  color: var(--h-fg); font-size: 13px; line-height: 1.55;
}
.msg-text { font-size: 13px; color: var(--h-fg); line-height: 1.6; margin: 0; }

/* 助手结构化回复卡片 + 最新 GVA 品牌蓝绿流光边（对齐 ChatWorkspace .answer） */
.h-answer {
  position: relative;
  isolation: isolate;
  border: 1px solid var(--h-line);
  border-radius: 12px;
  background: var(--h-surface);
  overflow: visible;
  transition: border-color 0.25s ease;
}
.h-answer-shell {
  position: relative;
  z-index: 1;
  border-radius: 11px;
  background: var(--h-surface);
  overflow: hidden;
}
.h-answer.is-streaming { border-color: transparent; }
.h-answer.is-streaming::before {
  content: '';
  position: absolute;
  inset: -1.5px;
  border-radius: 13.5px;
  z-index: 0;
  pointer-events: none;
  background:
    conic-gradient(
      from var(--gva-answer-aura-angle) at 50% 50%,
      transparent 0deg,
      rgba(48, 126, 200, 0.11) 155deg,
      rgba(48, 126, 200, 0.65) 210deg,
      rgba(74, 152, 214, 0.72) 250deg,
      rgba(62, 168, 148, 0.68) 292deg,
      rgba(84, 192, 142, 0.62) 330deg,
      rgba(84, 192, 142, 0.11) 352deg,
      transparent 360deg
    ),
    rgba(74, 152, 214, 0.14);
  animation: gvaAnswerAuraOrbit 3.6s linear infinite;
}
.h-answer.is-streaming::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 14px;
  z-index: -1;
  pointer-events: none;
  background: conic-gradient(
    from var(--gva-answer-aura-angle) at 50% 50%,
    transparent 0deg,
    transparent 175deg,
    rgba(48, 126, 200, 0.46) 215deg,
    rgba(74, 152, 214, 0.52) 252deg,
    rgba(62, 168, 148, 0.48) 294deg,
    rgba(84, 192, 142, 0.46) 332deg,
    transparent 356deg,
    transparent 360deg
  );
  filter: blur(6.5px);
  opacity: 0.44;
  animation: gvaAnswerAuraOrbit 3.6s linear infinite;
}
@keyframes gvaAnswerAuraOrbit {
  from { --gva-answer-aura-angle: 0deg; }
  to { --gva-answer-aura-angle: 360deg; }
}
.h-spin { animation: hSpinKeyframes 0.9s linear infinite; }
@keyframes hSpinKeyframes { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

.h-exec-trace { border-bottom: 1px solid var(--h-line-soft); }
.h-exec-trace-bar {
  width: 100%; min-height: 36px; padding: 6px 14px;
  border: 0; background: transparent; text-align: left;
  display: flex; align-items: center; gap: 7px;
  font-size: 12px; color: var(--h-fg-3);
  transition: background-color 0.14s ease, color 0.14s ease;
}
.h-exec-trace-bar:hover { background: rgba(232, 235, 240, 0.03); color: var(--h-fg-2); }
.h-trace-chev { color: var(--h-fg-3); flex: none; transition: transform 0.16s ease; }
.h-trace-chev.open { transform: rotate(90deg); }
.h-trace-spin { color: var(--gva-primary-bright); flex: none; }
.h-trace-text { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.h-trace-text code { font-size: 11.5px; color: var(--h-fg-2); }
.h-trace-inline-st { margin-left: 6px; font-size: 11px; font-weight: 500; color: var(--gva-primary-bright); }
.h-trace-stage { font-size: 11.5px; font-weight: 500; color: var(--gva-primary-bright); font-family: var(--font-mono); white-space: nowrap; }
.h-exec-trace-panel {
  padding: 6px 14px 10px;
  border-top: 1px solid var(--h-line-soft);
  background: rgba(232, 235, 240, 0.015);
  display: flex; flex-direction: column; gap: 6px;
}
.h-trace-row { display: flex; align-items: center; gap: 8px; font-size: 11.5px; }
.h-trace-tool { color: var(--h-fg); font-weight: 600; font-family: var(--font-mono); }
.h-trace-cmd { color: var(--h-fg-3); font-family: var(--font-mono); }
.h-trace-st-ok { margin-left: auto; color: var(--ok); font-size: 11px; }

.h-answer-body { padding: 12px 16px 12px; display: flex; flex-direction: column; gap: 10px; }

/* 新版 InlineChartCard 暗色扁平图表（对齐 InlineChartCard.vue + 0edd49e） */
.h-chart-card {
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid var(--h-line);
  background: var(--h-bg);
}
.h-chart-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 8px; margin-bottom: 10px; flex-wrap: wrap;
}
.h-chart-head-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
.h-chart-title { font-size: 12.5px; font-weight: 600; color: var(--h-fg); }
.h-chart-kind-pill {
  font-size: 10px; padding: 1px 6px; border-radius: 999px;
  background: var(--gva-primary-soft); color: var(--gva-primary-bright); font-weight: 500;
}
.h-chart-head-actions { display: flex; align-items: center; gap: 6px; }
.h-chart-act-btn {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 7px; border-radius: 6px;
  border: 1px solid var(--h-line-soft); background: var(--h-bg-elev);
  color: var(--h-fg-3); font-size: 10.5px;
}

.bars-stage { position: relative; padding-top: 6px; }
.bars-gridlines {
  position: absolute; left: 0; right: 0; top: 22px; bottom: 24px;
  display: flex; flex-direction: column; justify-content: space-between;
  pointer-events: none;
}
.bars-gridlines i { display: block; border-top: 1px dashed var(--h-line-soft); }
.bars {
  position: relative; z-index: 1;
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px; align-items: end; height: 120px;
}
.bar-col { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
.bar-val { font-size: 11px; color: var(--h-fg-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.bar-track {
  width: 100%; max-width: 34px; flex: 1; min-height: 0;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.035);
  display: flex; align-items: flex-end; overflow: hidden;
}
.bar-fill {
  width: 100%;
  border-radius: 6px 6px 0 0;
  background: linear-gradient(180deg, #4b82f6 0%, rgba(75, 130, 246, 0.72) 100%);
  transform-origin: center bottom;
  animation: barGrow 0.8s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.bar-col:nth-child(1) .bar-fill { animation-delay: 0.05s; }
.bar-col:nth-child(2) .bar-fill { animation-delay: 0.15s; }
.bar-col:nth-child(3) .bar-fill { animation-delay: 0.25s; }
.bar-col:nth-child(4) .bar-fill { animation-delay: 0.35s; }
@keyframes barGrow { from { transform: scaleY(0); opacity: 0.3; } to { transform: scaleY(1); opacity: 1; } }
.bar-label { font-size: 11px; color: var(--h-fg-3); }

.h-answer-foot {
  display: flex; align-items: center; gap: 4px;
  padding-top: 8px; border-top: 1px solid var(--h-line-soft);
}
.h-foot-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 6px; color: var(--h-fg-3);
}
.h-foot-sep { width: 1px; height: 12px; background: var(--h-line-soft); margin: 0 4px; }
.h-foot-meta { font-size: 11px; color: var(--h-fg-3); }

.mini-panel { border: 1px solid var(--h-line); background: var(--h-surface); border-radius: 10px; padding: 14px 16px; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; font-size: 12.5px; font-weight: 600; color: var(--h-fg); flex-wrap: wrap; }
.panel-tag { font-size: 11px; font-weight: 400; color: var(--h-fg-3); font-family: var(--font-mono); }

.demo-item { transition: opacity 0.6s ease, transform 0.65s cubic-bezier(0.22, 1, 0.36, 1); }
.app-window.is-cycling .demo-item { opacity: 0; transform: translateY(16px); transition: opacity 0.22s ease-in, transform 0.22s ease-in; }
.app-window.is-cycling .bar-fill { animation: none; transform: scaleY(0); opacity: 0; }
.type-caret { display: inline-block; width: 2px; height: 1.05em; background: var(--gva-primary-bright); vertical-align: -0.15em; margin-left: 2px; animation: caretBlink 0.85s steps(1) infinite; }
@keyframes caretBlink { 50% { opacity: 0; } }

/* 新版三层审批卡片（对齐 ApprovalCard.vue） */
.approval-card {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--h-line);
  background: var(--h-bg-elev);
  padding: 14px 16px;
  display: flex; flex-direction: column; gap: 12px;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}
.approval-card.is-done { border-color: rgba(91, 201, 125, 0.38); }
.approval-card.is-denied { border-color: rgba(224, 119, 119, 0.36); }
.ac-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.ac-head-main { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0; }
.ac-title-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ac-title-group { display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.ac-title { font-size: 14px; font-weight: 600; color: var(--h-fg); line-height: 1.35; }
.ac-risk-tag { font-size: 10.5px; font-weight: 500; line-height: 1; padding: 3px 7px; border-radius: 5px; }
.ac-risk-tag.risk-medium { background: rgba(227, 180, 94, 0.14); color: var(--warn); }
.ac-meta-line { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--h-fg-3); }
.ac-meta-dot { opacity: 0.45; }
.approval-status-pill {
  font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 999px;
  background: rgba(227, 180, 94, 0.14); border: 1px solid rgba(227, 180, 94, 0.28);
  color: var(--warn); white-space: nowrap;
}
.approval-card.is-done .approval-status-pill {
  background: rgba(91, 201, 125, 0.14); border-color: rgba(91, 201, 125, 0.3); color: var(--ok);
}
.approval-card.is-denied .approval-status-pill {
  background: rgba(224, 119, 119, 0.14); border-color: rgba(224, 119, 119, 0.3); color: var(--danger);
}

.ac-summary-box {
  padding: 10px 12px; border-radius: 10px;
  background: rgba(232, 235, 240, 0.025);
  border: 1px solid var(--h-line-soft);
  display: flex; flex-direction: column; gap: 4px;
}
.ac-summary-tag { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 500; color: var(--h-fg-3); }
.ac-summary-tag svg { color: var(--gva-primary-bright); }
.ac-summary-text { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--h-fg); }

.ac-section { display: flex; flex-direction: column; gap: 4px; }
.ac-section-head { display: flex; align-items: center; justify-content: space-between; }
.ac-section-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--h-fg); }
.ac-count-text { font-size: 11px; font-weight: 400; color: var(--h-fg-3); font-variant-numeric: tabular-nums; }
.ac-kv-list { display: flex; flex-direction: column; }
.ac-kv-row {
  display: grid; grid-template-columns: minmax(84px, 116px) 1fr; gap: 10px;
  padding: 6px 0; border-bottom: 1px solid var(--h-line-soft); align-items: baseline;
}
.ac-kv-label { font-size: 12px; color: var(--h-fg-3); display: inline-flex; align-items: center; gap: 3px; }
.ac-req-dot { color: var(--danger); font-weight: 600; }
.ac-kv-value { font-size: 12.5px; color: var(--h-fg); font-weight: 500; min-width: 0; }
.ac-val-em { color: var(--gva-primary-bright); font-weight: 600; }
.ac-redacted-tag {
  display: inline-block; font-size: 11px; font-weight: 400; padding: 1px 7px; border-radius: 5px;
  background: var(--h-surface-hi); color: var(--h-fg-3);
}

.ac-tech-box { display: flex; flex-direction: column; gap: 6px; }
.ac-tech-toggle {
  width: 100%; display: flex; align-items: center; gap: 5px;
  padding: 2px 0; border: 0; background: transparent;
  color: var(--h-fg-3); font-size: 11.5px; text-align: left;
  transition: color 0.14s ease;
}
.ac-tech-toggle:hover { color: var(--h-fg); }
.ac-tech-chev { transition: transform 0.16s ease; flex: none; }
.ac-tech-chev.open { transform: rotate(90deg); }
.ac-tech-label { font-weight: 500; }
.ac-tech-brief { margin-left: auto; font-family: var(--font-mono); font-size: 11px; color: var(--h-fg-3); }
.ac-tech-panel { padding: 10px 12px; border-radius: 9px; background: var(--h-surface-hi); }
.code-box {
  margin: 0; padding: 9px 11px; border-radius: 7px;
  background: var(--h-bg); border: 1px solid var(--h-line-soft);
  font-family: var(--font-mono); font-size: 11px; line-height: 1.6;
  color: var(--h-fg-2); overflow-x: auto; white-space: pre;
}
.redacted { color: var(--warn); display: inline-block; }

.ac-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-top: 2px; }
.ac-actions-left, .ac-actions-right { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.ac-btn-ghost, .ac-btn-ghost-danger {
  display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 10px;
  border-radius: 7px; border: 1px solid transparent; background: transparent;
  font-size: 12px; font-weight: 500; transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.ac-btn-ghost { color: var(--h-fg-2); }
.ac-btn-ghost:hover:not(:disabled) { background: var(--h-surface-hi); color: var(--gva-primary-bright); }
.ac-btn-ghost-danger {
  background: rgba(224, 119, 119, 0.11); border-color: rgba(224, 119, 119, 0.28);
  color: var(--danger); padding: 0 12px;
}
.ac-btn-ghost-danger:hover:not(:disabled) { background: rgba(224, 119, 119, 0.18); border-color: rgba(224, 119, 119, 0.42); }
.ac-btn-ghost:disabled, .ac-btn-ghost-danger:disabled { opacity: 0.45; cursor: not-allowed; }
.abtn {
  height: 30px; padding: 0 12px; border-radius: 7px; font-size: 12px; font-weight: 500;
  border: 1px solid var(--h-line); background: #161b23; color: var(--h-fg);
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.abtn:hover:not(:disabled) { background: rgba(34, 100, 242, 0.12); border-color: rgba(34, 100, 242, 0.42); color: var(--gva-primary-bright); }
.abtn.allow { background: var(--gva-primary); border-color: var(--gva-primary); color: #fff; }
.abtn.allow:hover:not(:disabled) { background: var(--gva-primary-hover); border-color: var(--gva-primary-hover); color: #fff; }
.abtn:disabled { opacity: 0.45; cursor: not-allowed; }
.reset-link { background: none; border: 0; color: var(--h-fg-3); font-size: 11.5px; text-decoration: underline; text-underline-offset: 3px; padding: 4px; }
.reset-link:hover { color: var(--h-fg); }

/* 新版底部固定悬浮输入框（对齐 ChatWorkspace .composer + .composer-box） */
.h-composer-wrap {
  position: relative;
  flex: none;
  padding: 10px 24px 16px;
  background: var(--h-bg);
}
.h-composer-wrap::before {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: 100%; height: 26px;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent 0%, rgba(12, 14, 18, 0.72) 55%, var(--h-bg) 100%);
}
.composer-box {
  border: 1px solid var(--h-line);
  border-radius: 16px;
  background: var(--h-surface);
  padding: 12px 15px 9px;
  display: flex; flex-direction: column; gap: 9px;
}
.composer-placeholder {
  font-size: 12.5px; color: var(--h-fg-3); line-height: 1.5;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.composer-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding-top: 7px; border-top: 1px solid var(--h-line-soft); flex-wrap: wrap;
}
.composer-left, .composer-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.composer-plus-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; border-radius: 7px;
  border: 1px solid var(--h-line-soft); background: transparent; color: var(--h-fg-2);
}
.h-btn-chip {
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px;
  border-radius: 6px; border: 1px solid var(--h-line); background: var(--h-surface-hi);
  font-size: 11.5px; color: var(--h-fg-2); white-space: nowrap;
}
.h-btn-chip .h-chip-chev { color: var(--h-fg-3); }
.h-btn-chip.mono { font-family: var(--font-mono); font-size: 10.5px; color: var(--h-fg); }
.h-source-pill {
  font-family: var(--font-sans); font-size: 9.5px; font-weight: 600; line-height: 1.35;
  padding: 0 5px; border-radius: 4px;
}
.h-source-pill.managed {
  background: rgba(91, 201, 125, 0.15); border: 1px solid rgba(91, 201, 125, 0.32); color: var(--ok);
}
.composer-send {
  display: inline-flex; align-items: center; gap: 6px; height: 27px; padding: 0 12px;
  border-radius: 6px; background: var(--gva-primary); color: #fff; border: 0;
  font-size: 12px; font-weight: 500; flex: none;
  transition: background-color 0.14s ease;
}
.composer-send:hover { background: var(--gva-primary-hover); }

/* 业务驾驶舱（Beta）预览 */
.h-dash-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.h-chart-act-btn.is-accent-btn {
  color: var(--gva-primary-bright);
  background: var(--gva-primary-soft);
  border-color: rgba(91, 142, 247, 0.32);
}
.h-kpi-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.h-kpi-item {
  padding: 11px 13px; border-radius: 8px;
  border: 1px solid var(--h-line-soft);
  background: color-mix(in srgb, #1b2028 56%, #151920);
}
.h-kpi-label { font-size: 11px; color: var(--h-fg-3); }
.h-kpi-val-row { display: flex; align-items: baseline; gap: 4px; margin-top: 4px; }
.h-kpi-val { font-size: 19px; font-weight: 600; color: var(--h-fg); font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.h-kpi-unit { font-size: 11px; color: var(--h-fg-3); }
.h-kpi-delta { margin-top: 4px; font-size: 11px; font-weight: 500; font-family: var(--font-mono); }
.h-kpi-delta.up { color: var(--ok); }
.h-kpi-delta.flat { color: var(--h-fg-3); }

/* 二级子页公共组件（轻量指标带 / 定时卡片 / 方法胶囊） */
.h-subpage { display: flex; flex-direction: column; gap: 12px; }
.h-metrics-strip {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 10px 14px; border-radius: 10px;
  border: 1px solid var(--h-line); background: var(--h-bg-elev);
}
.h-metric { display: flex; flex-direction: column; gap: 2px; }
.h-metric-label { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--h-fg-3); }
.h-metric-val { font-size: 16px; font-weight: 600; color: var(--h-fg); font-variant-numeric: tabular-nums; line-height: 1.25; }
.h-metric-val.is-ok { color: var(--ok); }
.h-metric-val.is-warn { color: var(--warn); }
.h-metric-val.is-accent { color: var(--gva-primary-bright); }
.h-metric-val.is-danger { color: var(--danger); }
.h-metric-div { width: 1px; height: 24px; background: var(--h-line-soft); }
.h-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
.h-dot.is-ok { background: var(--ok); }
.h-dot.is-warn { background: var(--warn); }
.h-dot.is-accent { background: var(--gva-primary-bright); }
.h-dot.is-danger { background: var(--danger); }

.h-subtabs { display: flex; align-items: center; gap: 6px; border-bottom: 1px solid var(--h-line-soft); padding-bottom: 8px; flex-wrap: wrap; }
.h-subtab {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 6px;
  font-size: 12px; color: var(--h-fg-2);
}
.h-subtab.is-active { background: var(--gva-primary-soft); color: var(--gva-primary-bright); font-weight: 500; }
.h-subtab i { font-style: normal; font-size: 10.5px; opacity: 0.8; font-variant-numeric: tabular-nums; }

.h-callout-hint {
  display: flex; align-items: center; gap: 9px; padding: 10px 12px; border-radius: 10px;
  background: rgba(34, 100, 242, 0.09); border: 1px solid rgba(34, 100, 242, 0.26);
  color: var(--h-fg-2); font-size: 12px; line-height: 1.5;
}
.h-callout-hint svg { color: var(--gva-primary-bright); flex: none; }

.h-sched-list { display: flex; flex-direction: column; gap: 10px; }
.h-sched-card {
  padding: 13px 15px; border-radius: 10px;
  background: var(--h-bg-elev); border: 1px solid var(--h-line);
  display: flex; flex-direction: column; gap: 7px;
}
.h-sched-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.h-sched-top strong { font-size: 13px; font-weight: 600; color: var(--h-fg); }
.h-sched-switch { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ok); }
.h-switch-track {
  width: 28px; height: 15px; border-radius: 999px; background: var(--ok);
  display: inline-flex; align-items: center; justify-content: flex-end; padding: 2px;
}
.h-switch-track b { width: 11px; height: 11px; border-radius: 50%; background: #fff; display: block; }
.h-sched-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11.5px; color: var(--h-fg-3); }
.h-sched-meta code { font-size: 11px; padding: 1px 5px; border-radius: 4px; background: var(--h-surface-hi); color: var(--h-fg-2); }
.h-sched-meta .is-ok { color: var(--ok); }
.h-sched-prompt { font-size: 12px; color: var(--h-fg-2); line-height: 1.55; }

.h-method {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 42px; height: 19px; padding: 0 5px; border-radius: 5px;
  font-family: var(--font-mono); font-size: 10px; font-weight: 600; flex: none;
}
.h-method.method-get { background: rgba(91, 201, 125, 0.14); color: var(--ok); border: 1px solid rgba(91, 201, 125, 0.28); }
.h-method.method-post { background: rgba(91, 142, 247, 0.15); color: var(--gva-primary-bright); border: 1px solid rgba(91, 142, 247, 0.3); }

.kv-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--h-line-soft); font-size: 12.5px; color: var(--h-fg-2); }
.kv-row:last-child { border-bottom: 0; }
.tag-ok { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(91, 201, 125, 0.13); border: 1px solid rgba(91, 201, 125, 0.26); color: var(--ok); white-space: nowrap; }
.tag-blue { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(91, 142, 247, 0.14); border: 1px solid rgba(91, 142, 247, 0.28); color: var(--gva-primary-bright); white-space: nowrap; }
.tag-warn { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(227, 180, 94, 0.14); border: 1px solid rgba(227, 180, 94, 0.28); color: var(--warn); white-space: nowrap; }
.tag-muted { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--h-surface-hi); border: 1px solid var(--h-line); color: var(--h-fg-2); white-space: nowrap; }

/* ---------- Sections ---------- */
.section { padding: 96px 0; border-top: 1px solid var(--line-soft); position: relative; background: #0a0b0e; }
.section-alt { background: #0e1118; }
#capabilities { position: relative; overflow: hidden; background: #0d1017; }
#capabilities > .container { position: relative; z-index: 1; }
.cap-aurora {
  position: absolute; inset: 0; pointer-events: none; overflow: hidden;
  mask-image: radial-gradient(ellipse 90% 82% at 50% 50%, #000 32%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 90% 82% at 50% 50%, #000 32%, transparent 100%);
}
.cap-blob { position: absolute; filter: blur(96px); will-change: transform; }
.cap-blob.c1 {
  width: 680px; height: 520px; left: -10%; top: 4%;
  border-radius: 58% 42% 63% 37% / 45% 56% 44% 55%;
  background: radial-gradient(ellipse at center, rgba(52, 211, 153, 0.24) 0%, rgba(45, 212, 191, 0.16) 45%, transparent 74%);
  animation: capBlobFloat1 28s ease-in-out infinite alternate;
}
.cap-blob.c2 {
  width: 720px; height: 540px; right: -12%; top: 16%;
  border-radius: 42% 58% 38% 62% / 56% 40% 60% 44%;
  background: radial-gradient(ellipse at center, rgba(56, 189, 248, 0.26) 0%, rgba(59, 130, 246, 0.18) 48%, transparent 74%);
  animation: capBlobFloat2 32s ease-in-out infinite alternate;
}
.cap-blob.c3 {
  width: 620px; height: 480px; left: 18%; bottom: -12%;
  border-radius: 63% 37% 54% 46% / 38% 62% 38% 62%;
  background: radial-gradient(ellipse at center, rgba(129, 140, 248, 0.24) 0%, rgba(167, 139, 250, 0.14) 50%, transparent 75%);
  animation: capBlobFloat3 36s ease-in-out infinite alternate;
}
.cap-blob.c4 {
  width: 520px; height: 400px; right: 16%; bottom: 22%;
  border-radius: 50% 50% 36% 64% / 60% 36% 64% 40%;
  background: radial-gradient(ellipse at center, rgba(34, 211, 238, 0.18) 0%, rgba(110, 231, 183, 0.12) 50%, transparent 74%);
  animation: capBlobFloat1 25s ease-in-out infinite alternate-reverse;
}
@keyframes capBlobFloat1 {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(110px, 60px, 0) scale(1.12); }
  100% { transform: translate3d(40px, 120px, 0) scale(0.94); }
}
@keyframes capBlobFloat2 {
  0% { transform: translate3d(0, 0, 0) scale(1.05); }
  50% { transform: translate3d(-120px, 70px, 0) scale(0.94); }
  100% { transform: translate3d(-60px, -50px, 0) scale(1.14); }
}
@keyframes capBlobFloat3 {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(100px, -70px, 0) scale(1.1); }
  100% { transform: translate3d(-70px, -110px, 0) scale(0.96); }
}
.sec-head { text-align: center; max-width: 700px; margin: 0 auto 52px; display: flex; flex-direction: column; align-items: center; }
.sec-head h2 { margin: 0; font-size: clamp(28px, 3.8vw, 42px); line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; color: var(--text-strong); }
.sec-head p { margin: 16px 0 0; font-size: 17px; line-height: 1.7; color: var(--text-muted); font-weight: 300; }

.bento-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
.bento-card { position: relative; display: flex; flex-direction: column; background: linear-gradient(180deg, rgba(255, 255, 255, 0.025) 0%, rgba(255, 255, 255, 0) 100%), #111620; border: 1px solid var(--line); border-radius: var(--radius-lg); padding: 32px; overflow: hidden; transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease; }
.bento-card::before { content: ""; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(360px circle at var(--mx, 50%) var(--my, 0%), rgba(79, 134, 255, 0.1), transparent 65%); opacity: 0; transition: opacity 0.3s ease; }
.bento-card:hover { transform: translateY(-4px); border-color: rgba(79, 134, 255, 0.36); box-shadow: var(--shadow-card); }
.bento-card:hover::before { opacity: 1; }
.bento-card > * { position: relative; }
.bento-card h3 { margin: 0 0 10px; font-size: 22px; font-weight: 600; letter-spacing: -0.01em; color: var(--text-strong); line-height: 1.35; }
.bento-card > p { margin: 0; font-size: 15px; line-height: 1.7; color: var(--text-muted); max-width: 44ch; }
.bento-visual { margin-top: 28px; border-radius: 14px; background: var(--h-bg); border: 1px solid var(--h-line); padding: 18px; flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; gap: 10px; }

.cap-tree { display: flex; flex-direction: column; gap: 8px; }
.cap-module { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 10px; background: var(--h-surface); border: 1px solid var(--h-line-soft); font-size: 13px; color: var(--h-fg); }
.cap-module.is-locked { opacity: 0.62; border-style: dashed; }
.cap-module-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mod-icon { width: 28px; height: 28px; border-radius: 7px; flex: none; background: var(--gva-primary-soft); color: var(--gva-primary-bright); display: inline-flex; align-items: center; justify-content: center; }
.mod-icon.is-locked-icon { background: var(--h-surface-hi); color: var(--h-fg-3); }
.cap-flow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; font-family: var(--font-mono); font-size: 11px; color: var(--h-fg-3); }
.cap-flow code { background: var(--h-surface-hi); border: 1px solid var(--h-line); padding: 4px 8px; border-radius: 6px; color: var(--gva-primary-bright); }

.policy-list { display: flex; flex-direction: column; gap: 8px; }
.policy-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 10px; background: var(--h-surface); border: 1px solid var(--h-line-soft); font-size: 13px; }
.policy-row-left { display: flex; align-items: center; gap: 10px; color: var(--h-fg); }
.policy-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }

.key-row { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 10px; background: var(--h-surface); border: 1px solid var(--h-line-soft); }
.key-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--ok-soft); color: var(--ok); display: flex; align-items: center; justify-content: center; flex: none; }
.key-meta { display: grid; gap: 1px; }
.key-meta b { font-size: 13px; color: var(--h-fg); font-weight: 500; }
.key-meta small { font-size: 11.5px; color: var(--h-fg-3); font-family: var(--font-mono); }
.pii-box { padding: 11px 12px; border-radius: 10px; background: var(--h-bg-elev); border: 1px solid var(--h-line-soft); font-family: var(--font-mono); font-size: 12px; display: flex; flex-direction: column; gap: 6px; }
.pii-old { color: var(--h-fg-3); text-decoration: line-through; }
.pii-new { color: var(--ok); }

.distill-flow { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: 8px; margin-bottom: 12px; }
.distill-node { padding: 10px 8px; border-radius: 10px; background: var(--h-surface); border: 1px solid var(--h-line); text-align: center; font-size: 12.5px; color: var(--h-fg); font-weight: 500; }
.distill-node.is-hl { background: var(--gva-primary-soft); border-color: rgba(91, 142, 247, 0.36); color: var(--gva-primary-bright); }
.distill-arrow { color: var(--h-fg-3); display: flex; }
.model-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.model-tag { font-size: 11.5px; color: var(--h-fg-2); padding: 4px 9px; border-radius: 6px; background: var(--h-surface-hi); border: 1px solid var(--h-line-soft); }

/* 四张能力卡专属循环演示动画（同步最新扁平暗夜色板） */
.cap-module:not(.is-locked) { animation: capScanRow 7.2s ease-in-out infinite; }
.bento-card .cap-module:nth-child(2) { animation-delay: 1.2s; }
.cap-module.is-locked { animation: capLockPulse 7.2s ease-in-out 2.4s infinite; }
.cap-module .tag-ok { animation: capBadgeTick 7.2s ease-in-out infinite; }
.cap-module:nth-child(2) .tag-ok { animation-delay: 1.2s; }
.cap-flow code { animation: capFlowStep 4.8s ease-in-out infinite; }
.cap-flow code:nth-of-type(2) { animation-delay: 0.7s; }
.cap-flow code:nth-of-type(3) { animation-delay: 1.4s; }
@keyframes capScanRow {
  0%, 100% { border-color: var(--h-line-soft); background-color: #151920; transform: translateX(0); }
  8%, 22% { border-color: rgba(91, 142, 247, 0.48); background-color: rgba(34, 100, 242, 0.12); transform: translateX(4px); }
  34% { border-color: var(--h-line-soft); background-color: #151920; transform: translateX(0); }
}
@keyframes capLockPulse { 0%, 100% { opacity: 0.56; } 10%, 20% { opacity: 0.28; } 32% { opacity: 0.56; } }
@keyframes capBadgeTick { 0%, 100% { transform: scale(1); } 10%, 20% { transform: scale(1.06); } 32% { transform: scale(1); } }
@keyframes capFlowStep {
  0%, 100% { background: #1b2028; color: #5b8ef7; border-color: #242a34; }
  14%, 30% { background: rgba(34, 100, 242, 0.24); color: #ffffff; border-color: rgba(91, 142, 247, 0.65); }
  45% { background: #1b2028; color: #5b8ef7; border-color: #242a34; }
}

.policy-row { position: relative; overflow: hidden; animation: policyRowCycle 6.6s ease-in-out infinite; }
.policy-row:nth-child(2) { animation-delay: 1.5s; }
.policy-row:nth-child(3) { animation-delay: 3s; }
.policy-dot { animation: policyDotPing 2.6s ease-out infinite; }
.policy-row:nth-child(2) .policy-dot { animation-delay: 0.85s; }
.policy-row:nth-child(3) .policy-dot { animation-delay: 1.7s; }
.redacted { animation: redactFlicker 4.2s steps(1, end) infinite; }
@keyframes policyRowCycle {
  0%, 100% { background-color: #151920; border-color: var(--h-line-soft); }
  10%, 24% { background-color: #1b2028; border-color: var(--h-line); }
  36% { background-color: #151920; border-color: var(--h-line-soft); }
}
@keyframes policyDotPing { 0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.28); } 70% { box-shadow: 0 0 0 7px rgba(255, 255, 255, 0); } 100% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); } }
@keyframes redactFlicker { 0%, 76%, 100% { opacity: 1; filter: blur(0); } 80% { opacity: 0.35; filter: blur(1.5px); } 86% { opacity: 1; filter: blur(0); } 90% { opacity: 0.45; filter: blur(1px); } }

.key-icon { animation: keyShieldBreath 3.2s ease-in-out infinite; }
.pii-box { position: relative; overflow: hidden; }
.pii-box::after { content: ""; position: absolute; left: 0; right: 0; top: -40%; height: 38%; pointer-events: none; background: linear-gradient(180deg, transparent 0%, rgba(91, 201, 125, 0.16) 75%, rgba(91, 201, 125, 0.5) 98%, transparent 100%); animation: piiScanSweep 4.6s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
.pii-new { display: inline-block; animation: piiNewGlow 4.6s ease-in-out infinite; }
.pii-box > div:nth-child(2) .pii-new { animation-delay: 0.35s; }
.pii-box > div:nth-child(3) .pii-new { animation-delay: 0.7s; }
@keyframes keyShieldBreath { 0%, 100% { box-shadow: 0 0 0 0 rgba(91, 201, 125, 0.3); } 55% { box-shadow: 0 0 0 8px rgba(91, 201, 125, 0), 0 0 16px rgba(91, 201, 125, 0.2); } }
@keyframes piiScanSweep { 0% { top: -42%; opacity: 0; } 10% { opacity: 1; } 62% { top: 104%; opacity: 1; } 70%, 100% { top: 108%; opacity: 0; } }
@keyframes piiNewGlow { 0%, 100% { color: #5bc97d; text-shadow: none; } 26%, 42% { color: #9be8b2; text-shadow: 0 0 12px rgba(91, 201, 125, 0.55); } 58% { color: #5bc97d; text-shadow: none; } }

.distill-node { animation: distillNodeRelay 5.4s ease-in-out infinite; }
.distill-node.is-hl { animation-name: distillNodeRelayHl; animation-delay: 0.85s; }
.distill-flow > .distill-node:last-child { animation-delay: 1.7s; }
.distill-arrow:nth-of-type(2) { animation-delay: 0.4s; }
.distill-arrow:nth-of-type(4) { animation-delay: 1.3s; }
.distill-arrow { animation: distillArrowFlow 5.4s ease-in-out infinite; }
.model-tag { animation: modelTagWave 6.4s ease-in-out infinite; }
.model-tag:nth-child(1) { animation-delay: 0s; }
.model-tag:nth-child(2) { animation-delay: 0.25s; }
.model-tag:nth-child(3) { animation-delay: 0.5s; }
.model-tag:nth-child(4) { animation-delay: 0.75s; }
.model-tag:nth-child(5) { animation-delay: 1s; }
.model-tag:nth-child(6) { animation-delay: 1.25s; }
.model-tag:nth-child(7) { animation-delay: 1.5s; }
.model-tag:nth-child(8) { animation-delay: 1.75s; }
@keyframes distillNodeRelay {
  0%, 100% { border-color: var(--h-line); background: #151920; transform: translateY(0); }
  14%, 28% { border-color: rgba(91, 142, 247, 0.55); background: rgba(34, 100, 242, 0.16); transform: translateY(-2px); }
  44% { border-color: var(--h-line); background: #151920; transform: translateY(0); }
}
@keyframes distillNodeRelayHl {
  0%, 100% { border-color: rgba(91, 142, 247, 0.36); background: rgba(34, 100, 242, 0.16); transform: translateY(0); }
  14%, 30% { border-color: rgba(91, 142, 247, 0.85); background: rgba(34, 100, 242, 0.32); color: #ffffff; transform: translateY(-2px) scale(1.03); }
  46% { border-color: rgba(91, 142, 247, 0.36); background: rgba(34, 100, 242, 0.16); transform: translateY(0); }
}
@keyframes distillArrowFlow { 0%, 100% { color: #6f7887; transform: translateX(0); } 14%, 26% { color: #5b8ef7; transform: translateX(4px); } 40% { color: #6f7887; transform: translateX(0); } }
@keyframes modelTagWave {
  0%, 100% { background: #1b2028; border-color: #1c212a; color: #a8b0bc; }
  10%, 20% { background: rgba(34, 100, 242, 0.2); border-color: rgba(91, 142, 247, 0.45); color: #e8ebf0; }
  32% { background: #1b2028; border-color: #1c212a; color: #a8b0bc; }
}

/* ---------- Scenarios Tabs ---------- */
.scen-layout { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 32px; align-items: stretch; }
.scen-tabs { display: flex; flex-direction: column; gap: 12px; }
.scen-tab { text-align: left; padding: 20px 22px; border-radius: 14px; border: 1px solid var(--h-line-soft); background: var(--h-bg-elev); color: inherit; transition: background-color 0.2s ease, border-color 0.2s ease; display: grid; gap: 6px; }
.scen-tab:hover { background: var(--h-surface); border-color: var(--h-line); }
.scen-tab[aria-selected="true"] { background: rgba(34, 100, 242, 0.11); border-color: rgba(91, 142, 247, 0.36); }
.scen-tab-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.scen-tab-title { display: block; font-size: 18px; font-weight: 600; color: var(--text-strong); }
.scen-tab-desc { display: block; font-size: 14px; line-height: 1.65; color: var(--text-muted); }
.scen-num { font-family: var(--font-mono); font-size: 12px; color: var(--gva-primary-bright); }
.scen-stage { border-radius: var(--radius-lg); border: 1px solid var(--h-line); background: var(--h-bg); padding: 26px; min-height: 420px; display: flex; flex-direction: column; }
.scen-pane { display: flex; flex-direction: column; gap: 16px; flex: 1; }
.h-scen-approval { border-radius: 12px; border: 1px solid var(--h-line); background: var(--h-bg-elev); padding: 14px 16px; }
.diff-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.diff-table th, .diff-table td { padding: 9px 10px 9px 2px; text-align: left; border-bottom: 1px solid var(--h-line-soft); }
.diff-table th { color: var(--h-fg-3); font-weight: 500; font-size: 11.5px; border-bottom-color: var(--h-line); }
.diff-table td { color: var(--h-fg); }
.diff-table tbody tr:last-child td { border-bottom: 0; }
.diff-old { color: var(--h-fg-3); text-decoration: line-through; margin-right: 6px; }
.diff-new { color: var(--ok); font-weight: 500; }
.chart-wrap { border-radius: 10px; border: 1px solid var(--h-line); background: var(--h-bg-elev); padding: 14px 16px; }

/* ---------- Quickstart ---------- */
.steps-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.step-card { position: relative; border: 1px solid var(--line); background: #111620; border-radius: var(--radius-lg); padding: 28px; overflow: hidden; }
.step-num { font-family: var(--font-mono); font-size: 32px; font-weight: 700; color: rgba(79, 134, 255, 0.28); line-height: 1; display: block; margin-bottom: 18px; }
.step-card h3 { margin: 0 0 10px; font-size: 19px; font-weight: 600; color: var(--text-strong); }
.step-card p { margin: 0; font-size: 14.5px; line-height: 1.7; color: var(--text-muted); }
.step-card code { font-family: var(--font-mono); font-size: 12.5px; color: #a9c5ff; background: rgba(34, 100, 242, 0.12); padding: 1px 5px; border-radius: 4px; }

.install-trust-card {
  margin-top: 28px;
  scroll-margin-top: 88px;
  border: 1px solid rgba(227, 180, 94, 0.28);
  background: linear-gradient(180deg, rgba(227, 180, 94, 0.06) 0%, rgba(17, 22, 32, 0.96) 100%);
  border-radius: var(--radius-lg);
  padding: 24px 28px;
}
.install-trust-head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 18px;
}
.install-trust-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(227, 180, 94, 0.14);
  border: 1px solid rgba(227, 180, 94, 0.32);
  color: #f0c979;
}
.install-trust-head h3 {
  margin: 0 0 6px;
  font-size: 17px;
  font-weight: 600;
  color: var(--text-strong);
}
.install-trust-head p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text-muted);
}
.install-trust-head a {
  color: #82aeff;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.install-trust-head a:hover {
  color: #b4ceff;
}
.install-trust-head code,
.install-trust-steps code {
  font-family: var(--font-mono);
  font-size: 12px;
  color: #a9c5ff;
  background: rgba(34, 100, 242, 0.14);
  padding: 1px 5px;
  border-radius: 4px;
}
.install-trust-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.install-trust-item {
  border: 1px solid var(--line);
  background: rgba(12, 15, 22, 0.72);
  border-radius: 12px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.install-trust-os {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--h-fg-2);
}
.install-os-pill {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-strong);
  background: rgba(79, 134, 255, 0.16);
  border: 1px solid rgba(91, 142, 247, 0.34);
  border-radius: 6px;
  padding: 2px 8px;
}
.install-trust-steps {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-muted);
}
.install-trust-steps strong {
  color: var(--text-strong);
  font-weight: 600;
}
.install-cmd-box {
  margin-top: 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--h-line);
  background: #0a0d12;
}
.install-cmd-box code {
  font-family: var(--font-mono);
  font-size: 12px;
  color: #cfe0ff;
  word-break: break-all;
}
.install-copy-btn {
  flex: none;
  border: 1px solid rgba(91, 142, 247, 0.38);
  background: rgba(34, 100, 242, 0.16);
  color: #b7d0ff;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.install-copy-btn:hover {
  background: rgba(34, 100, 242, 0.28);
  border-color: rgba(91, 142, 247, 0.65);
  color: #ffffff;
}

/* ---------- Final CTA & Footer ---------- */
.final-cta { position: relative; padding: 104px 0 96px; text-align: center; border-top: 1px solid var(--line-soft); background: radial-gradient(720px 360px at 50% 110%, rgba(34, 100, 242, 0.26), transparent 72%), #0b0d13; overflow: hidden; }
.final-cta h2 { margin: 0 0 14px; font-size: clamp(28px, 4vw, 42px); font-weight: 600; letter-spacing: -0.02em; color: var(--text-strong); }
.final-cta h2 span { color: #6b9bf8; }
.final-cta p { margin: 0 0 32px; font-size: 16px; color: var(--text-muted); }
.final-links { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
.final-link-btn {
  --blob-a: rgba(59, 130, 246, 0.58);
  --blob-b: rgba(56, 189, 248, 0.4);
  --btn-border-hover: rgba(96, 165, 250, 0.52);
  --btn-glow-hover: rgba(34, 100, 242, 0.32);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 124px;
  min-height: 46px;
  padding: 0 24px;
  border-radius: 12px;
  background-color: rgba(18, 23, 33, 0.88);
  color: #f1f5fc !important;
  font-size: 14.5px;
  font-weight: 500;
  letter-spacing: 0.015em;
  white-space: nowrap;
  border: 1px solid rgba(255, 255, 255, 0.13);
  box-shadow: 0 10px 26px -14px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: background-color 0.25s ease, border-color 0.25s ease, color 0.2s ease, transform 0.2s ease, box-shadow 0.25s ease;
}
.final-link-btn::before,
.final-link-btn::after {
  content: "";
  position: absolute;
  z-index: -1;
  pointer-events: none;
  border-radius: 50%;
  filter: blur(14px);
  transition: opacity 0.28s ease, transform 0.32s ease;
}
.final-link-btn::before {
  width: 72px;
  height: 42px;
  left: -4px;
  bottom: -12px;
  background: radial-gradient(ellipse at center, var(--blob-a) 0%, transparent 74%);
  opacity: 0.9;
}
.final-link-btn::after {
  width: 58px;
  height: 34px;
  right: -4px;
  top: -10px;
  background: radial-gradient(ellipse at center, var(--blob-b) 0%, transparent 74%);
  opacity: 0.82;
}
.final-link-btn:nth-child(2) {
  --blob-a: rgba(45, 212, 191, 0.5);
  --blob-b: rgba(59, 130, 246, 0.38);
  --btn-border-hover: rgba(45, 212, 191, 0.45);
  --btn-glow-hover: rgba(45, 212, 191, 0.22);
}
.final-link-btn:nth-child(3) {
  --blob-a: rgba(129, 140, 248, 0.56);
  --blob-b: rgba(167, 139, 250, 0.38);
  --btn-border-hover: rgba(129, 140, 248, 0.5);
  --btn-glow-hover: rgba(129, 140, 248, 0.26);
}
.final-link-btn:nth-child(4) {
  --blob-a: rgba(56, 189, 248, 0.48);
  --blob-b: rgba(129, 140, 248, 0.42);
  --btn-border-hover: rgba(56, 189, 248, 0.48);
  --btn-glow-hover: rgba(56, 189, 248, 0.24);
}
.final-link-btn:nth-child(even)::before {
  top: -12px;
  bottom: auto;
}
.final-link-btn:nth-child(even)::after {
  top: auto;
  bottom: -10px;
}
.final-link-btn:hover {
  background-color: rgba(24, 30, 44, 0.94);
  border-color: var(--btn-border-hover);
  color: #ffffff !important;
  transform: translateY(-2px);
  box-shadow: 0 14px 30px -12px var(--btn-glow-hover), inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.final-link-btn:hover::before {
  opacity: 1;
  transform: scale(1.18) translateX(4px);
}
.final-link-btn:hover::after {
  opacity: 1;
  transform: scale(1.15) translateX(-4px);
}
.final-link-btn:active {
  transform: translateY(0);
}
.final-link-btn:focus-visible {
  outline: 2px solid var(--gva-primary-bright);
  outline-offset: 2px;
}

.site-footer { background: #080a0e; border-top: 1px solid var(--line-soft); padding: 64px 0 28px; }
.footer-grid { display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr; gap: 40px; padding-bottom: 40px; border-bottom: 1px solid var(--line-soft); }
.footer-brand { display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 600; color: var(--text-strong); }
.footer-brand img { width: 30px; height: 30px; object-fit: contain; }
.footer-desc { margin: 14px 0 0; font-size: 13.5px; color: var(--text-muted); max-width: 280px; line-height: 1.7; }
.footer-col h4 { margin: 0 0 14px; font-size: 13px; font-weight: 600; color: var(--text-strong); letter-spacing: 0.04em; }
.footer-col a { display: block; font-size: 14px; color: #a2adbf; margin-bottom: 10px; transition: color 0.16s ease; }
.footer-col a:hover { color: #fff; }
.footer-bottom { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding-top: 24px; font-size: 13px; color: var(--text-faint); }
.footer-bottom a { color: #a2adbf; }
.footer-bottom a:hover { color: #fff; }
.gva-harness-legal { display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; padding-top: 20px; font-size: 12.5px; }
.gva-harness-legal a { color: rgba(162, 173, 191, 0.72); }
.gva-harness-legal a:hover { color: #fff; }

.toast {
  position: fixed; left: 50%; bottom: 32px; transform: translate(-50%, 16px); z-index: 200;
  background: #1a2231; color: #edf2fc; border: 1px solid rgba(79, 134, 255, 0.4);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5); border-radius: 10px;
  padding: 10px 18px; font-size: 13.5px; opacity: 0; pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.toast.is-visible { opacity: 1; transform: translate(-50%, 0); }

/* ---------- Entrance & scroll-reveal ---------- */
.fade-up { animation: heroBlurEnter 0.85s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.fade-up-d1 { animation: heroBlurEnter 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.12s backwards; }
.fade-up-d2 { animation: heroBlurEnter 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.24s backwards; }
@keyframes heroBlurEnter {
  from { opacity: 0; transform: translateY(26px); filter: blur(10px); }
  to { opacity: 1; transform: translateY(0); filter: blur(0); }
}
:global(html.gva-harness-motion-ok) [data-reveal] {
  opacity: 0;
  transform: translateY(var(--reveal-y, 32px));
  filter: blur(8px);
  transition:
    opacity 0.75s cubic-bezier(0.22, 1, 0.36, 1) var(--reveal-delay, 0ms),
    transform 0.85s cubic-bezier(0.22, 1, 0.36, 1) var(--reveal-delay, 0ms),
    filter 0.75s ease-out var(--reveal-delay, 0ms);
}
:global(html.gva-harness-motion-ok) [data-reveal].is-in {
  opacity: 1;
  transform: translateY(0);
  filter: blur(0);
}
:global(html.gva-harness-motion-ok) .bento-card[data-reveal].is-in:hover { transform: translateY(-4px); }

.line-draw { stroke-dasharray: 900; stroke-dashoffset: 0; transition: stroke-dashoffset 1.4s cubic-bezier(0.22, 1, 0.36, 1) 0.15s; }
:global(html.gva-harness-motion-ok) .line-draw { stroke-dashoffset: 900; }
:global(html.gva-harness-motion-ok) .scen-stage.is-in .line-draw { stroke-dashoffset: 0; }

/* ---------- Responsive ---------- */
@media (max-width: 960px) {
  .app-window { grid-template-columns: 204px minmax(0, 1fr); }
  .scen-layout { grid-template-columns: 1fr; }
  .scen-tabs { flex-direction: row; overflow-x: auto; padding-bottom: 4px; }
  .scen-tab { flex: 1 0 220px; padding: 16px 18px; }
  .scen-tab-desc { display: none; }
}
@media (max-width: 760px) {
  .container, .container-wide, .preview-stage { width: min(100% - 32px, 1100px); }
  .hero { padding-top: calc(var(--vp-nav-height, 64px) + 48px); padding-bottom: 56px; }
  .hero h1 .h1-cn { letter-spacing: 0.02em; }
  .hero-actions { width: 100%; flex-direction: column; align-items: center; }
  .dl-wrap { width: 100%; max-width: 360px; }
  .dl-main { flex: 1; }
  .dl-menu, .dl-menu-right { left: 50%; right: auto; transform: translateX(-50%); }

  .preview-stage { margin-top: 40px; }
  .app-window { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); height: 640px; }
  .mac-traffic { display: none; }
  .app-sidebar { height: auto; min-height: 0; border-right: 0; border-bottom: 1px solid var(--h-line); padding: 10px 12px; gap: 8px; }
  .app-sidebar .side-conv-section, .app-sidebar .side-rule, .app-sidebar .side-account-footer, .side-dash-list { display: none; }
  .h-brand { padding-bottom: 4px; }
  .side-nav { flex-direction: row; overflow-x: auto; scrollbar-width: none; gap: 4px; }
  .side-nav::-webkit-scrollbar { display: none; }
  .side-btn { width: auto; flex: none; height: 34px; padding: 0 10px; }
  .nav-more-wrap { flex: none; position: static; }
  .nav-more-popover { left: 12px; right: 12px; top: 96px; }
  .app-body { padding: 14px 12px; }
  .h-composer-wrap { padding: 8px 12px 12px; }
  .h-kpi-grid { grid-template-columns: 1fr; }
  .msg-user { max-width: 94%; font-size: 13px; }
  .ac-actions { flex-direction: column; align-items: stretch; }
  .ac-actions-left, .ac-actions-right { justify-content: space-between; }
  .ac-actions-right .abtn { flex: 1 1 auto; }
  .h-chart-head-actions { display: none; }
  .reset-link { margin-left: 0; }

  .section { padding: 64px 0; }
  .sec-head { margin-bottom: 32px; }
  .sec-head p { font-size: 15px; }
  .bento-grid, .steps-grid, .install-trust-grid { grid-template-columns: 1fr; gap: 16px; }
  .bento-card, .step-card, .install-trust-card { padding: 24px 20px; }
  .bento-visual { padding: 14px; }
  .scen-stage { padding: 16px; min-height: 360px; }
  .diff-table th:nth-child(4), .diff-table td:nth-child(4) { display: none; }
  .distill-flow { grid-template-columns: 1fr; }
  .distill-arrow { transform: rotate(90deg); justify-self: center; }
  .final-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; max-width: 340px; gap: 10px; }
  .final-link-btn { min-width: 0; width: 100%; }
  .footer-grid { grid-template-columns: 1fr 1fr; gap: 28px; }
  .footer-brand-col { grid-column: 1 / -1; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  [data-reveal], .line-draw { opacity: 1 !important; transform: none !important; filter: none !important; stroke-dashoffset: 0 !important; }
}
</style>
