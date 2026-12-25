<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { DOWNLOAD_OPTIONS, triggerDownload } from './download.mjs'
import { showToast, toastState } from './toast.mjs'

const fullText = '统计本月各渠道订单成交额，看看最近的趋势。'

const appTabs = [
  { key: 'chat', label: '业务对话', icon: 'chat' },
  { key: 'capabilities', label: '能力目录', icon: 'grid', badge: 'MCP' },
  { key: 'skills', label: '技能与插件', icon: 'layers', badge: '扩展' },
  { key: 'schedule', label: '定时巡检', icon: 'clock', badge: '计划' },
  { key: 'audit', label: '审批与审计', icon: 'shield', dynamicBadge: true }
]

const appTabTitles = {
  chat: '本月渠道成交额汇总',
  capabilities: '角色能力目录',
  skills: '技能与插件中心',
  schedule: '定时巡检计划',
  audit: '审批与审计日志'
}

const modelTags = ['DeepSeek', '通义千问', 'OpenAI', 'Anthropic', 'Gemini', 'Ollama', 'OpenRouter', 'NewAPI']
const scenarioList = [
  { key: 'query', num: '01', title: '查数据 · 自动汇总成图', desc: '跨模块问数，直接生成内联图表与统计卡片。' },
  { key: 'write', num: '02', title: '办业务 · 写前先确认', desc: '批量调整参数一目了然，核对无误再点放行。' },
  { key: 'auto', num: '03', title: '定时巡检 · 按计划执行', desc: '定时任务自动触发，结果沉淀为可复用技能。' }
]

const activeAppTab = ref('chat')
const appViewTitle = ref(appTabTitles.chat)
const dlMenuOpen = ref(false)
const dlWrapRef = ref(null)

const approvalStatus = ref('pending')
const sideAuditBadge = ref('待审')
const dynamicAudit = ref(null)

const demoTypedTextRef = ref(null)
const demoCaretRef = ref(null)
const demoSteps = ref([])
const appWindowRef = ref(null)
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

function onDownload(key) {
  const ok = triggerDownload(key, {
    onEmpty: () => showToast('下载安装包即将开放，敬请期待')
  })
  if (ok) dlMenuOpen.value = false
}

function onDefaultDownload(e) {
  e.preventDefault()
  onDownload('default')
}

function onToggleDl(e) {
  e.stopPropagation()
  dlMenuOpen.value = !dlMenuOpen.value
}

function onGlobalClick(e) {
  if (!dlWrapRef.value || !dlWrapRef.value.contains(e.target)) {
    dlMenuOpen.value = false
  }
}

function onGlobalKeydown(e) {
  if (e.key === 'Escape') dlMenuOpen.value = false
}

function switchAppTab(key) {
  activeAppTab.value = key
  appViewTitle.value = appTabTitles[key] || 'GVA Harness'
  stopDemo(true)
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

function onMockSend() {
  showToast('界面预览演示：审批卡片可直接点击体验')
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
  if (demoCaretRef.value) demoCaretRef.value.hidden = true
}

function runDemoSequence() {
  const win = appWindowRef.value
  if (!win || demoRunning || !previewInView || document.hidden) return
  if (activeAppTab.value !== 'chat') return
  if (Date.now() - userInteractedAt < 30000) return

  demoRunning = true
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
              win.querySelectorAll('.bar-fill').forEach((b) => {
                b.style.animation = 'none'
                void b.offsetWidth
                b.style.animation = ''
              })
            }
          }, stepIdx * 850)
        })
        later(finishDemo, demoSteps.value.length * 850 + 1600)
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

  // 离开首屏或滚动时关闭下载下拉，避免菜单悬浮在页面其他区域上方
  let lastY = window.scrollY
  const onWinScroll = () => {
    if (Math.abs(window.scrollY - lastY) > 40) {
      dlMenuOpen.value = false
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
        <div class="hero-actions fade-up-d2">
          <div ref="dlWrapRef" class="dl-wrap" :class="{ 'is-open': dlMenuOpen }">
            <a class="btn btn-primary dl-main" href="" @click="onDefaultDownload">下载桌面端</a>
            <button
              type="button"
              class="dl-toggle"
              aria-label="选择操作系统版本"
              :aria-expanded="String(dlMenuOpen)"
              @click="onToggleDl"
            >
              <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div v-show="dlMenuOpen" class="dl-menu">
              <a
                v-for="opt in DOWNLOAD_OPTIONS"
                :key="opt.key"
                href=""
                @click.prevent="onDownload(opt.key); dlMenuOpen = false"
              >
                <span>{{ opt.label }}</span><span class="dl-item-sub">{{ opt.sub }}</span>
              </a>
            </div>
          </div>
        </div>
        <div class="hero-meta fade-up-d2">
          <span>支持 macOS · Windows · Linux</span>
        </div>
      </div>

      <!-- Hero 高保真桌面端预览 -->
      <div class="preview-stage fade-up-d2">
        <div ref="appWindowRef" class="app-window" role="region" aria-label="GVA Harness 桌面端界面预览">
          <div class="win-titlebar">
            <div class="traffic" aria-hidden="true"><i></i><i></i><i></i></div>
            <span class="win-title">GVA Harness — Official Desktop Client</span>
            <span class="win-title">v0.1 · MCP</span>
          </div>

          <aside class="app-sidebar" aria-label="桌面端功能导航">
            <div class="od-row" style="--od-gap:8px;padding:0 8px">
              <img src="/logo.png" width="24" height="24" alt="" style="object-fit:contain">
              <strong style="font-size:13.5px;color:#eef3fc;font-weight:600">GVA Harness</strong>
            </div>
            <div class="side-section">
              <div class="side-group-label">工作台</div>
              <nav class="side-nav">
                <button
                  v-for="tab in appTabs"
                  :key="tab.key"
                  type="button"
                  class="side-btn"
                  :class="{ 'is-active': activeAppTab === tab.key }"
                  @click="switchAppTab(tab.key)"
                >
                  <span class="side-btn-left">
                    <svg v-if="tab.icon === 'chat'" class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    <svg v-else-if="tab.icon === 'grid'" class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
                    <svg v-else-if="tab.icon === 'layers'" class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 7l10 4 10-4-10-4Z"/><path d="m2 17 10 4 10-4M2 12l10 4 10-4"/></svg>
                    <svg v-else-if="tab.icon === 'clock'" class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                    <svg v-else class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                    <span>{{ tab.label }}</span>
                  </span>
                  <span v-if="tab.dynamicBadge" class="side-pill is-warn">{{ sideAuditBadge }}</span>
                  <span v-else-if="tab.badge" class="side-pill">{{ tab.badge }}</span>
                </button>
              </nav>
            </div>

            <div class="side-section">
              <div class="side-group-label">对话历史</div>
              <div class="conv-item is-current">本月渠道成交额汇总</div>
              <div class="conv-item">异常订单标记跟进</div>
              <div class="conv-item">每周权限变更巡检</div>
            </div>

            <div class="side-status">
              <div class="mcp-line"><span class="dot"></span>GVA MCP 已连接</div>
              <div class="mcp-url">127.0.0.1:8889/mcp</div>
              <div style="color:#9fb3d9;font-size:11px">角色权限已同步 · Casbin</div>
            </div>
          </aside>

          <div class="app-main">
            <div class="app-topbar">
              <div class="topbar-title">
                <span>{{ appViewTitle }}</span>
                <span class="env-chip">本地环境</span>
              </div>
              <div class="topbar-tools">
                <span class="tool-chip">一键进后台</span>
                <span class="tool-chip blue">DeepSeek · 思考强度可调</span>
              </div>
            </div>

            <div class="app-body">
              <!-- 默认：业务对话 -->
              <div v-show="activeAppTab === 'chat'">
                <div class="msg-user demo-item"><span ref="demoTypedTextRef">{{ fullText }}</span><span ref="demoCaretRef" class="type-caret" hidden></span></div>
                <div :ref="setDemoSteps" class="msg-assistant demo-item">
                  <div class="msg-meta">
                    <span class="avatar-h">G</span>
                    <span>GVA Harness</span>
                    <span class="tag-ok">只读查询 · 自动放行</span>
                  </div>
                  <div class="tool-trace" style="margin:8px 0 10px">
                    <span>execute_gva_api</span>
                    <span style="color:#657494">·</span>
                    <span>order.stats · 3 个模块按需加载</span>
                  </div>
                  <p class="msg-text" style="margin:0">已按当前登录角色权限查询订单模块，汇总如下：</p>
                  <div class="mini-panel">
                    <div class="panel-head">
                      <span>本月各渠道成交额</span>
                      <span class="panel-tag">示例数据 · execute_gva_api</span>
                    </div>
                    <div class="bars" role="img" aria-label="本月各渠道成交额柱状图（示例数据）">
                      <div class="bar-col"><span class="bar-val">¥ 48.2w</span><div class="bar-fill" style="height:88%"></div><span class="bar-label">自营商城</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 35.6w</span><div class="bar-fill" style="height:66%"></div><span class="bar-label">小程序</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 26.4w</span><div class="bar-fill" style="height:50%"></div><span class="bar-label">分销渠道</span></div>
                      <div class="bar-col"><span class="bar-val">¥ 17.8w</span><div class="bar-fill" style="height:34%"></div><span class="bar-label">线下门店</span></div>
                    </div>
                  </div>
                </div>

                <div :ref="setDemoSteps" class="msg-user demo-item" style="margin-top:16px">把未发货超时订单标记为“优先跟进”。</div>
                <div
                  :ref="setDemoSteps"
                  class="approval-card demo-item"
                  :class="{ 'is-done': approvalStatus === 'done', 'is-denied': approvalStatus === 'denied' }"
                  style="margin-top:12px"
                >
                  <div class="approval-head">
                    <span class="od-row" style="--od-gap:6px">
                      <svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>
                      <span>写操作需人工审批</span>
                    </span>
                    <span class="approval-status-pill">
                      {{ approvalStatus === 'done' ? '已执行' : approvalStatus === 'denied' ? '已拒绝' : '待确认' }}
                    </span>
                  </div>
                  <div class="approval-body">
                    <div class="cmd-line">
                      <span class="cmd-badge">中风险</span>
                      <span>order.batchUpdateStatus</span>
                    </div>
                    <pre class="code-box">{
  "orderIds": [1024, 1025, 1031],
  "followFlag": "priority",
  "operatorToken": <span class="redacted">"[REDACTED]"</span>  // 敏感参数自动脱敏
}</pre>
                    <div class="approval-actions" @click="userInteractedAt = Date.now(); stopDemo()">
                      <button type="button" class="abtn allow" :disabled="approvalStatus !== 'pending'" @click="decideApproval('once')">允许本次</button>
                      <button type="button" class="abtn" :disabled="approvalStatus !== 'pending'" @click="decideApproval('session')">本次会话允许</button>
                      <button type="button" class="abtn deny" :disabled="approvalStatus !== 'pending'" @click="decideApproval('deny')">拒绝</button>
                      <button v-show="approvalStatus !== 'pending'" type="button" class="reset-link" @click.stop="resetApproval">重置演示</button>
                    </div>
                  </div>
                </div>

                <div class="composer">
                  <span>描述业务任务，/ 调用技能，@ 引用文件…</span>
                  <button type="button" class="composer-send" aria-label="发送演示" @click="onMockSend">
                    <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m0 0-6 6m6-6 6 6"/></svg>
                  </button>
                </div>
              </div>

              <!-- 能力目录 -->
              <div v-show="activeAppTab === 'capabilities'">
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
                          <strong style="font-size:13px;color:#eef3fc;font-weight:500">订单管理</strong>
                          <span style="font-size:11px;color:var(--text-muted)">查询、导出、状态流转接口已就绪</span>
                        </div>
                      </div>
                      <span class="tag-ok">按需加载</span>
                    </div>
                    <div class="cap-module">
                      <div class="cap-module-left">
                        <span class="mod-icon"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></svg></span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-size:13px;color:#eef3fc;font-weight:500">用户与权限</strong>
                          <span style="font-size:11px;color:var(--text-muted)">角色、菜单与接口权限受 Casbin 约束</span>
                        </div>
                      </div>
                      <span class="tag-ok">按角色开放</span>
                    </div>
                    <div class="cap-module is-locked">
                      <div class="cap-module-left">
                        <span class="mod-icon" style="background:rgba(255,255,255,0.06);color:#7d889b"><svg class="od-icon" style="--od-icon-size:15px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>
                        <div class="od-stack" style="--od-gap:0">
                          <strong style="font-size:13px;font-weight:500">财务结算</strong>
                          <span style="font-size:11px;color:var(--text-muted)">当前角色无权限，不进入模型工具列表</span>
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

              <!-- 技能与插件 -->
              <div v-show="activeAppTab === 'skills'">
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>技能与插件中心</span>
                    <span class="panel-tag">plugin.gin-vue-admin.com</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">每日订单异常核对</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">由成功操作轨迹蒸馏生成 · 已自动脱敏</span>
                    </div>
                    <span class="tag-blue">Skill</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">GVA 插件市场技能</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">从官方市场检索并安装，或导入本地 ZIP</span>
                    </div>
                    <span class="tag-ok">已启用</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">外部 MCP 服务</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">在 GVA 之外扩展第三方工具与上下文</span>
                    </div>
                    <span class="tag-blue">MCP Hub</span>
                  </div>
                </div>
              </div>

              <!-- 定时巡检 -->
              <div v-show="activeAppTab === 'schedule'">
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>定时任务与巡检</span>
                    <span class="panel-tag">Cron · 本地计划调度</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">每日异常订单巡检</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">每天 09:00 · 汇总超时未发货订单</span>
                    </div>
                    <span class="tag-ok">运行中</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">权限与菜单变更核查</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">每周五 17:00 · 仅查询不修改</span>
                    </div>
                    <span class="tag-ok">已计划</span>
                  </div>
                  <div class="kv-row">
                    <div class="od-stack" style="--od-gap:0">
                      <strong style="font-weight:500;color:#eef3fc">系统后台健康巡检</strong>
                      <span style="font-size:11.5px;color:var(--text-muted)">可配合受控浏览器分屏查看执行过程</span>
                    </div>
                    <span class="tag-blue">浏览器协同</span>
                  </div>
                </div>
              </div>

              <!-- 审批与审计 -->
              <div v-show="activeAppTab === 'audit'">
                <div class="mini-panel">
                  <div class="panel-head">
                    <span>本地审计留痕</span>
                    <span class="panel-tag">参数已脱敏 · 可追溯</span>
                  </div>
                  <div>
                    <div v-if="dynamicAudit" class="kv-row">
                      <div class="od-stack" style="--od-gap:0">
                        <strong style="font-weight:500;color:#eef3fc;font-family:var(--font-mono);font-size:12px">order.batchUpdateStatus</strong>
                        <span style="font-size:11.5px;color:var(--text-muted)">刚刚 · {{ dynamicAudit.ok ? '人工确认后执行' : '用户拒绝执行' }}</span>
                      </div>
                      <span :class="dynamicAudit.ok ? 'tag-ok' : 'tag-muted'">{{ dynamicAudit.text }}</span>
                    </div>
                    <div class="kv-row">
                      <div class="od-stack" style="--od-gap:0">
                        <strong style="font-weight:500;color:#eef3fc;font-family:var(--font-mono);font-size:12px">order.stats / order.list</strong>
                        <span style="font-size:11.5px;color:var(--text-muted)">只读命令 · 按策略自动执行</span>
                      </div>
                      <span class="tag-ok">自动放行</span>
                    </div>
                    <div class="kv-row">
                      <div class="od-stack" style="--od-gap:0">
                        <strong style="font-weight:500;color:#eef3fc;font-family:var(--font-mono);font-size:12px">user.resetPassword</strong>
                        <span style="font-size:11.5px;color:var(--text-muted)">高危操作 · 禁止会话自动放行</span>
                      </div>
                      <span class="tag-warn">需单独确认</span>
                    </div>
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
            <!-- 场景 1：查数据 -->
            <div v-show="activeScenario === 'query'" class="scen-pane is-in" role="tabpanel" id="pane-query" aria-labelledby="tab-query">
              <div class="msg-user" style="font-size:13px">对比这周和上周的各渠道订单量，画个趋势对比。</div>
              <div class="chart-wrap" style="flex:1;display:flex;flex-direction:column;justify-content:center">
                <div class="panel-head" style="margin-bottom:14px">
                  <span>渠道订单量周环比</span>
                  <span class="od-row" style="--od-gap:14px;font-size:11.5px;font-weight:400">
                    <span style="color:#7ea8ff">— 本周</span>
                    <span style="color:#8b96ab">— 上周</span>
                  </span>
                </div>
                <svg viewBox="0 0 560 210" style="width:100%;height:auto;display:block" role="img" aria-label="本周与上周渠道订单量趋势对比折线图（示例数据）">
                  <g stroke="rgba(255,255,255,0.07)" stroke-width="1">
                    <line x1="44" y1="24" x2="540" y2="24"/><line x1="44" y1="74" x2="540" y2="74"/><line x1="44" y1="124" x2="540" y2="124"/><line x1="44" y1="174" x2="540" y2="174"/>
                  </g>
                  <g font-size="11" fill="#8b96ab" font-family="sans-serif">
                    <text x="14" y="28">400</text><text x="14" y="78">300</text><text x="14" y="128">200</text><text x="14" y="178">100</text>
                    <text x="44" y="198">周一</text><text x="126" y="198">周二</text><text x="208" y="198">周三</text><text x="290" y="198">周四</text><text x="372" y="198">周五</text><text x="454" y="198">周六</text><text x="522" y="198">周日</text>
                  </g>
                  <polyline points="54,132 136,118 218,122 300,96 382,104 464,70 530,58" fill="none" stroke="#56647c" stroke-width="2" stroke-dasharray="5 4"/>
                  <polyline class="line-draw" points="54,108 136,90 218,98 300,62 382,74 464,40 530,34" fill="none" stroke="#4f86ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                  <g fill="#4f86ff"><circle cx="54" cy="108" r="4"/><circle cx="136" cy="90" r="4"/><circle cx="218" cy="98" r="4"/><circle cx="300" cy="62" r="4"/><circle cx="382" cy="74" r="4"/><circle cx="464" cy="40" r="4"/><circle cx="530" cy="34" r="4"/></g>
                </svg>
              </div>
              <div class="od-cluster" style="--od-gap:8px">
                <span class="tag-ok">已核对权限</span>
                <span class="tag-blue">InlineChartCard 内联图表</span>
                <span class="tag-muted">支持导出结果</span>
              </div>
            </div>

            <!-- 场景 2：办业务 -->
            <div v-show="activeScenario === 'write'" class="scen-pane is-in" role="tabpanel" id="pane-write" aria-labelledby="tab-write">
              <div class="msg-user" style="font-size:13px">把这三张超时订单的负责人改给售后主管，备注原因。</div>
              <div class="mini-panel" style="padding:0;overflow:hidden">
                <div class="panel-head" style="padding:14px 16px 0;margin-bottom:8px">
                  <span>变更确认预览</span>
                  <span class="tag-warn">写操作 · 待审批</span>
                </div>
                <table class="diff-table">
                  <thead><tr><th>订单号</th><th>变更项</th><th>调用接口</th></tr></thead>
                  <tbody>
                    <tr><td class="od-nowrap">#1024</td><td><span class="diff-old">客服 A 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px">order.update</td></tr>
                    <tr><td class="od-nowrap">#1025</td><td><span class="diff-old">客服 B 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px">order.update</td></tr>
                    <tr><td class="od-nowrap">#1031</td><td><span class="diff-old">客服 A 组</span><span class="diff-new">售后主管</span></td><td style="font-family:var(--font-mono);font-size:11.5px">order.update</td></tr>
                  </tbody>
                </table>
              </div>
              <div class="od-cluster" style="--od-gap:8px;margin-top:auto">
                <span class="tag-ok">本次会话内复用授权</span>
                <span class="tag-muted">生产环境切换时顶栏醒目提醒</span>
              </div>
            </div>

            <!-- 场景 3：定时巡检 -->
            <div v-show="activeScenario === 'auto'" class="scen-pane is-in" role="tabpanel" id="pane-auto" aria-labelledby="tab-auto">
              <div class="msg-user" style="font-size:13px">每天上午 9 点检查超时未处理工单，生成清单发给我。</div>
              <div class="mini-panel">
                <div class="panel-head">
                  <span>计划任务已创建</span>
                  <span class="tag-ok">已启用</span>
                </div>
                <div class="kv-row"><span style="color:var(--text-muted)">触发规则</span><code style="font-family:var(--font-mono);color:#e6edf9">0 9 * * *</code></div>
                <div class="kv-row"><span style="color:var(--text-muted)">时区</span><span>Asia/Shanghai（UTC+8）</span></div>
                <div class="kv-row"><span style="color:var(--text-muted)">下次执行</span><span>明天 09:00 · 自动拉取 GVA 工单</span></div>
              </div>
              <div class="mini-panel" style="background:rgba(34,100,242,0.06);border-color:rgba(79,134,255,0.24)">
                <div class="od-row" style="--od-gap:10px;justify-content:space-between">
                  <div class="od-stack" style="--od-gap:2px">
                    <strong style="font-size:13.5px;color:#eef3fc;font-weight:600">跑通后，一键“蒸馏为 Skill”</strong>
                    <span style="font-size:12.5px;color:var(--text-muted)">自动总结标准步骤与 API 清单，下次直接复用。</span>
                  </div>
                  <span class="tag-blue">Skill</span>
                </div>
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
      </div>
    </section>

    <!-- ===================== 04 Final CTA ===================== -->
    <section class="final-cta" data-reveal>
      <div class="container" style="display:flex;flex-direction:column;align-items:center">
        <h2>让 GVA 后台，<span>开口即办</span></h2>
        <p>了解更多 GVA 生态动态，或加入社区与开发者一起交流。</p>
        <div class="final-links">
          <a class="final-link-btn" href="/">
            GVA 官网
            <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </a>
          <a class="final-link-btn" href="https://plugin.gin-vue-admin.com/community" target="_blank" rel="noopener">
            GVA 社区
            <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </a>
          <a class="final-link-btn" href="https://plugin.gin-vue-admin.com/" target="_blank" rel="noopener">
            插件市场
            <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </a>
          <a class="final-link-btn" href="https://github.com/flipped-aurora/gin-vue-admin" target="_blank" rel="noopener">
            GitHub
            <svg class="od-icon" style="--od-icon-size:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
          </a>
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
  --gva-primary-bright: #4f86ff;
  --gva-primary-hover: #3b78f5;
  --gva-primary-soft: rgba(34, 100, 242, 0.16);

  --text-strong: #f3f5f9;
  --text-body: rgba(230, 236, 248, 0.76);
  --text-muted: #9aa5b6;
  --text-faint: #7d889b;

  --line-soft: rgba(255, 255, 255, 0.07);
  --line: rgba(255, 255, 255, 0.11);
  --line-strong: rgba(255, 255, 255, 0.18);

  --ok: #3fce7a;
  --ok-soft: rgba(63, 206, 122, 0.13);
  --warn: #e6b45c;
  --warn-soft: rgba(230, 180, 92, 0.14);
  --danger: #f27d7d;
  --danger-soft: rgba(242, 125, 125, 0.13);

  --ds-window-bg: #0f131b;
  --ds-window-sidebar: #111620;
  --radius-pill: 999px;
  --radius-lg: 20px;
  --shadow-window: 0 48px 120px -32px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.08);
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

/* Download split button + dropdown
   注意：下拉菜单的祖先 .hero-inner / .hero-actions 都创建了层叠上下文（z-index: 1），
   而预览窗口 .preview-stage 为 z-index: 2，所以必须提高 .hero-actions 与 .dl-menu 的 z-index 才能盖住预览窗口。 */
.dl-wrap { position: relative; display: inline-flex; }
.dl-wrap.is-open { z-index: 100; }
.dl-main { border-top-right-radius: 0; border-bottom-right-radius: 0; padding-right: 20px; }
.dl-toggle {
  border-top-left-radius: 0; border-bottom-left-radius: 0;
  border-top-right-radius: 12px; border-bottom-right-radius: 12px;
  padding: 0 14px; min-height: 48px;
  color: #fff;
  background: linear-gradient(180deg, #2a6aee 0%, #1b52d4 100%);
  border: 1px solid transparent;
  border-left: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 8px 28px -8px rgba(34, 100, 242, 0.65);
  display: inline-flex; align-items: center; justify-content: center;
  transition: background-color 0.2s ease;
}
.dl-toggle:hover { background: #2f6bf0; }
.dl-menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 999;
  min-width: 232px;
  padding: 6px;
  border-radius: 12px;
  background: #171c26;
  border: 1px solid var(--line-strong);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.6);
}
.dl-menu a {
  display: flex; align-items: center; justify-content: space-between;
  width: 100%;
  min-height: 42px;
  padding: 8px 12px;
  border-radius: 8px;
  color: var(--text-strong) !important;
  font-size: 14px;
  text-align: left;
  transition: background-color 0.15s ease;
}
.dl-menu a:hover { background: rgba(79, 134, 255, 0.14); }
.dl-item-sub { font-size: 12px; color: var(--text-muted); }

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

/* ---------- Desktop App Mockup Window ---------- */
.app-window {
  display: grid;
  grid-template-columns: 228px minmax(0, 1fr);
  grid-template-rows: 40px auto;
  border-radius: 16px;
  background: var(--ds-window-bg);
  box-shadow: var(--shadow-window);
  overflow: hidden;
  text-align: left;
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.win-titlebar {
  grid-column: 1 / -1;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 16px;
  background: #0d1118;
  border-bottom: 1px solid var(--line-soft);
  font-size: 12px; color: var(--text-muted);
}
.traffic { display: flex; gap: 7px; }
.traffic i { width: 11px; height: 11px; border-radius: 50%; display: block; }
.traffic i:nth-child(1) { background: #ff5f57; }
.traffic i:nth-child(2) { background: #febc2e; }
.traffic i:nth-child(3) { background: #28c840; }
.win-title { font-family: var(--font-mono); font-size: 11.5px; color: #9aa6ba; }

.app-sidebar {
  background: var(--ds-window-sidebar);
  border-right: 1px solid var(--line-soft);
  padding: 14px 10px 12px;
  display: flex; flex-direction: column; gap: 14px;
  min-height: 540px;
}
.side-group-label { font-size: 11px; color: var(--text-faint); padding: 0 10px; letter-spacing: 0.04em; }
.side-nav { display: flex; flex-direction: column; gap: 3px; }
.side-btn {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; min-height: 36px; padding: 7px 10px;
  border: 0; border-radius: 8px;
  background: transparent;
  color: rgba(226, 233, 246, 0.76);
  font-size: 13px; text-align: left;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.side-btn:hover { background: rgba(255, 255, 255, 0.05); color: #fff; }
.side-btn.is-active { background: rgba(34, 100, 242, 0.2); color: #fff; font-weight: 500; }
.side-btn-left { display: inline-flex; align-items: center; gap: 9px; min-width: 0; }
.side-btn-left .od-icon { color: #8ea0bd; }
.side-btn.is-active .side-btn-left .od-icon { color: #7ea8ff; }
.side-pill { font-size: 11px; line-height: 1.4; padding: 0 6px; border-radius: 5px; background: rgba(255, 255, 255, 0.07); color: #b4bfd0; font-variant-numeric: tabular-nums; }
.side-pill.is-warn { background: var(--warn-soft); color: var(--warn); }
.side-section { display: flex; flex-direction: column; gap: 4px; }
.conv-item { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 7px; font-size: 12.5px; color: #9aa6b9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conv-item.is-current { color: #e5ebf7; background: rgba(255, 255, 255, 0.04); }
.conv-item::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: #3f4a5e; flex: none; }
.conv-item.is-current::before { background: var(--gva-primary-bright); }
.side-status { margin-top: auto; border: 1px solid var(--line-soft); background: rgba(255, 255, 255, 0.025); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; }
.mcp-line { display: flex; align-items: center; gap: 6px; color: #d9e3f5; font-weight: 500; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); flex: none; box-shadow: 0 0 0 3px rgba(63, 206, 122, 0.14); }
.mcp-url { font-family: var(--font-mono); font-size: 10.5px; color: var(--text-muted); }

.app-main { display: flex; flex-direction: column; min-width: 0; background: var(--ds-window-bg); }
.app-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 20px; border-bottom: 1px solid var(--line-soft); flex-wrap: wrap; }
.topbar-title { display: flex; align-items: center; gap: 10px; min-width: 0; color: var(--text-strong); font-size: 13.5px; font-weight: 600; }
.env-chip { font-size: 11px; font-weight: 400; padding: 2px 8px; border-radius: 6px; color: var(--warn); background: var(--warn-soft); border: 1px solid rgba(230, 180, 92, 0.24); }
.topbar-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tool-chip { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: #c6d0e2; padding: 4px 9px; border-radius: 7px; background: rgba(255, 255, 255, 0.04); border: 1px solid var(--line-soft); }
.tool-chip.blue { color: #8fb4ff; background: rgba(34, 100, 242, 0.12); border-color: rgba(79, 134, 255, 0.24); }

.app-body { padding: 20px 22px 22px; flex: 1 1 auto; }
.msg-user { margin-left: auto; max-width: 82%; width: fit-content; padding: 10px 14px; border-radius: 12px 12px 4px 12px; background: rgba(34, 100, 242, 0.22); border: 1px solid rgba(79, 134, 255, 0.26); color: #eef3ff; font-size: 13.5px; line-height: 1.6; }
.msg-assistant { margin-top: 14px; display: flex; flex-direction: column; gap: 12px; }
.msg-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text-muted); flex-wrap: wrap; }
.avatar-h { width: 22px; height: 22px; border-radius: 6px; background: linear-gradient(135deg, #3474f6, #1b52d4); color: #fff; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
.msg-text { font-size: 13.5px; color: #dde5f3; line-height: 1.65; }

.mini-panel { border: 1px solid var(--line); background: rgba(255, 255, 255, 0.02); border-radius: 12px; padding: 14px 16px; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; font-size: 12.5px; font-weight: 600; color: #e8eefb; flex-wrap: wrap; }
.panel-tag { font-size: 11px; font-weight: 400; color: var(--text-muted); font-family: var(--font-mono); }

.bars { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; align-items: end; height: 116px; padding-top: 8px; }
.bar-col { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
.bar-val { font-size: 11px; color: #cbd7ee; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bar-fill { width: 100%; max-width: 52px; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, #5b93ff 0%, #235fe0 100%); transform-origin: center bottom; animation: barGrow 0.8s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.bar-col:nth-child(1) .bar-fill { animation-delay: 0.05s; }
.bar-col:nth-child(2) .bar-fill { animation-delay: 0.15s; }
.bar-col:nth-child(3) .bar-fill { animation-delay: 0.25s; }
.bar-col:nth-child(4) .bar-fill { animation-delay: 0.35s; }
@keyframes barGrow { from { transform: scaleY(0); opacity: 0.3; } to { transform: scaleY(1); opacity: 1; } }

.tool-trace { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-family: var(--font-mono); font-size: 11px; color: #9fb9ea; padding: 6px 10px; border-radius: 8px; background: rgba(34, 100, 242, 0.08); border: 1px solid rgba(79, 134, 255, 0.18); position: relative; overflow: hidden; }
.tool-trace::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(120, 168, 255, 0.16), transparent); transform: translateX(-100%); animation: traceSweep 2.4s ease-in-out infinite; }
@keyframes traceSweep { to { transform: translateX(100%); } }
.demo-item { transition: opacity 0.6s ease, transform 0.65s cubic-bezier(0.22, 1, 0.36, 1); }
.app-window.is-cycling .demo-item { opacity: 0; transform: translateY(16px); transition: opacity 0.22s ease-in, transform 0.22s ease-in; }
.app-window.is-cycling .bar-fill { animation: none; transform: scaleY(0); opacity: 0; }
.type-caret { display: inline-block; width: 2px; height: 1.05em; background: #7ea8ff; vertical-align: -0.15em; margin-left: 2px; animation: caretBlink 0.85s steps(1) infinite; }
@keyframes caretBlink { 50% { opacity: 0; } }
.bar-label { font-size: 11px; color: var(--text-muted); }

.approval-card { border: 1px solid rgba(230, 180, 92, 0.32); background: linear-gradient(180deg, rgba(230, 180, 92, 0.07) 0%, rgba(230, 180, 92, 0.02) 100%), #131821; border-radius: 12px; overflow: hidden; }
.approval-card.is-done { border-color: rgba(63, 206, 122, 0.36); background: rgba(63, 206, 122, 0.05); }
.approval-card.is-denied { border-color: rgba(242, 125, 125, 0.3); background: rgba(242, 125, 125, 0.04); }
.approval-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line-soft); font-size: 13px; font-weight: 600; color: #f5d394; }
.approval-card.is-done .approval-head { color: #7ee2a4; }
.approval-card.is-denied .approval-head { color: #f59a9a; }
.approval-status-pill { font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 6px; background: var(--warn-soft); color: var(--warn); white-space: nowrap; }
.approval-card.is-done .approval-status-pill { background: var(--ok-soft); color: var(--ok); }
.approval-card.is-denied .approval-status-pill { background: var(--danger-soft); color: var(--danger); }
.approval-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.cmd-line { font-family: var(--font-mono); font-size: 12px; color: #e4ecfb; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.cmd-badge { font-family: var(--font-sans); font-size: 11px; padding: 1px 7px; border-radius: 5px; background: rgba(34, 100, 242, 0.18); color: #8fb4ff; }
.code-box { margin: 0; padding: 10px 12px; border-radius: 8px; background: #0b0e14; border: 1px solid var(--line-soft); font-family: var(--font-mono); font-size: 11.5px; line-height: 1.65; color: #b8c5db; overflow-x: auto; white-space: pre; }
.redacted { color: #f0b86b; display: inline-block; }
.approval-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.abtn { min-height: 34px; padding: 6px 13px; border-radius: 8px; font-size: 12.5px; font-weight: 500; border: 1px solid var(--line); background: rgba(255, 255, 255, 0.05); color: #e9effb; transition: background-color 0.16s ease, border-color 0.16s ease; }
.abtn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.1); }
.abtn.allow { background: var(--gva-primary); border-color: transparent; color: #fff; }
.abtn.allow:hover:not(:disabled) { background: var(--gva-primary-hover); }
.abtn.deny { color: #f09595; background: transparent; }
.abtn.deny:hover:not(:disabled) { background: var(--danger-soft); }
.abtn:disabled { opacity: 0.45; cursor: not-allowed; }
.reset-link { margin-left: auto; background: none; border: 0; color: var(--text-muted); font-size: 12px; text-decoration: underline; text-underline-offset: 3px; padding: 6px 4px; }
.reset-link:hover { color: #fff; }

.composer { margin-top: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px 10px 14px; border-radius: 11px; border: 1px solid var(--line); background: #131924; color: var(--text-muted); font-size: 12.5px; }
.composer-send { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 7px; background: var(--gva-primary); color: #fff; border: 0; flex: none; }

.kv-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; color: #d4dded; }
.kv-row:last-child { border-bottom: 0; }
.tag-ok { font-size: 11px; padding: 2px 8px; border-radius: 5px; background: var(--ok-soft); color: var(--ok); white-space: nowrap; }
.tag-blue { font-size: 11px; padding: 2px 8px; border-radius: 5px; background: rgba(34, 100, 242, 0.16); color: #8fb4ff; white-space: nowrap; }
.tag-warn { font-size: 11px; padding: 2px 8px; border-radius: 5px; background: var(--warn-soft); color: var(--warn); white-space: nowrap; }
.tag-muted { font-size: 11px; padding: 2px 8px; border-radius: 5px; background: rgba(255, 255, 255, 0.07); color: #c2cddd; white-space: nowrap; }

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
.bento-visual { margin-top: 28px; border-radius: 14px; background: #0b0f17; border: 1px solid var(--line-soft); padding: 18px; flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; gap: 10px; }

.cap-tree { display: flex; flex-direction: column; gap: 8px; }
.cap-module { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 10px; background: #131925; border: 1px solid var(--line-soft); font-size: 13px; color: #dde6f5; }
.cap-module.is-locked { opacity: 0.62; border-style: dashed; }
.cap-module-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mod-icon { width: 28px; height: 28px; border-radius: 7px; flex: none; background: rgba(34, 100, 242, 0.14); color: #7ea8ff; display: inline-flex; align-items: center; justify-content: center; }
.cap-flow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; font-family: var(--font-mono); font-size: 11px; color: #9fb3d9; }
.cap-flow code { background: rgba(34, 100, 242, 0.12); border: 1px solid rgba(79, 134, 255, 0.2); padding: 4px 8px; border-radius: 6px; color: #a9c5ff; }

.policy-list { display: flex; flex-direction: column; gap: 8px; }
.policy-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 10px; background: #121823; border: 1px solid var(--line-soft); font-size: 13px; }
.policy-row-left { display: flex; align-items: center; gap: 10px; color: #e3ebfa; }
.policy-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }

.key-row { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 10px; background: #131925; border: 1px solid var(--line-soft); }
.key-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--ok-soft); color: var(--ok); display: flex; align-items: center; justify-content: center; flex: none; }
.key-meta { display: grid; gap: 1px; }
.key-meta b { font-size: 13px; color: #edf2fc; font-weight: 500; }
.key-meta small { font-size: 11.5px; color: var(--text-muted); font-family: var(--font-mono); }
.pii-box { padding: 11px 12px; border-radius: 10px; background: #0d121c; border: 1px solid var(--line-soft); font-family: var(--font-mono); font-size: 12px; display: flex; flex-direction: column; gap: 6px; }
.pii-old { color: #8894a8; text-decoration: line-through; }
.pii-new { color: #7ee2a4; }

.distill-flow { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: 8px; margin-bottom: 12px; }
.distill-node { padding: 10px 8px; border-radius: 10px; background: #131a28; border: 1px solid var(--line); text-align: center; font-size: 12.5px; color: #e3ebfa; font-weight: 500; }
.distill-node.is-hl { background: rgba(34, 100, 242, 0.16); border-color: rgba(79, 134, 255, 0.36); color: #bcd3ff; }
.distill-arrow { color: #5d739c; display: flex; }
.model-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.model-tag { font-size: 11.5px; color: #b7c4da; padding: 4px 9px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid var(--line-soft); }

/* 四张能力卡专属循环演示动画 */
.cap-module:not(.is-locked) { animation: capScanRow 7.2s ease-in-out infinite; }
.bento-card .cap-module:nth-child(2) { animation-delay: 1.2s; }
.cap-module.is-locked { animation: capLockPulse 7.2s ease-in-out 2.4s infinite; }
.cap-module .tag-ok { animation: capBadgeTick 7.2s ease-in-out infinite; }
.cap-module:nth-child(2) .tag-ok { animation-delay: 1.2s; }
.cap-flow code { animation: capFlowStep 4.8s ease-in-out infinite; }
.cap-flow code:nth-of-type(2) { animation-delay: 0.7s; }
.cap-flow code:nth-of-type(3) { animation-delay: 1.4s; }
@keyframes capScanRow {
  0%, 100% { border-color: var(--line-soft); background-color: #131925; transform: translateX(0); }
  8%, 22% { border-color: rgba(79, 134, 255, 0.5); background-color: rgba(34, 100, 242, 0.13); box-shadow: 0 0 22px -8px rgba(59, 130, 246, 0.55); transform: translateX(4px); }
  34% { border-color: var(--line-soft); background-color: #131925; transform: translateX(0); }
}
@keyframes capLockPulse { 0%, 100% { opacity: 0.56; } 10%, 20% { opacity: 0.28; } 32% { opacity: 0.56; } }
@keyframes capBadgeTick { 0%, 100% { transform: scale(1); } 10%, 20% { transform: scale(1.08); } 32% { transform: scale(1); } }
@keyframes capFlowStep {
  0%, 100% { background: rgba(34, 100, 242, 0.12); color: #a9c5ff; border-color: rgba(79, 134, 255, 0.2); box-shadow: none; }
  14%, 30% { background: rgba(79, 134, 255, 0.32); color: #ffffff; border-color: rgba(129, 168, 255, 0.75); box-shadow: 0 0 16px -4px rgba(79, 134, 255, 0.6); }
  45% { background: rgba(34, 100, 242, 0.12); color: #a9c5ff; border-color: rgba(79, 134, 255, 0.2); box-shadow: none; }
}

.policy-row { position: relative; overflow: hidden; animation: policyRowCycle 6.6s ease-in-out infinite; }
.policy-row:nth-child(2) { animation-delay: 1.5s; }
.policy-row:nth-child(3) { animation-delay: 3s; }
.policy-dot { animation: policyDotPing 2.6s ease-out infinite; }
.policy-row:nth-child(2) .policy-dot { animation-delay: 0.85s; }
.policy-row:nth-child(3) .policy-dot { animation-delay: 1.7s; }
.redacted { animation: redactFlicker 4.2s steps(1, end) infinite; }
@keyframes policyRowCycle {
  0%, 100% { background-color: #121823; border-color: var(--line-soft); }
  10%, 24% { background-color: rgba(255, 255, 255, 0.055); border-color: rgba(255, 255, 255, 0.22); }
  36% { background-color: #121823; border-color: var(--line-soft); }
}
@keyframes policyDotPing { 0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.32); } 70% { box-shadow: 0 0 0 7px rgba(255, 255, 255, 0); } 100% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); } }
@keyframes redactFlicker { 0%, 76%, 100% { opacity: 1; filter: blur(0); } 80% { opacity: 0.35; filter: blur(1.5px); } 86% { opacity: 1; filter: blur(0); } 90% { opacity: 0.45; filter: blur(1px); } }

.key-icon { animation: keyShieldBreath 3.2s ease-in-out infinite; }
.pii-box { position: relative; overflow: hidden; }
.pii-box::after { content: ""; position: absolute; left: 0; right: 0; top: -40%; height: 38%; pointer-events: none; background: linear-gradient(180deg, transparent 0%, rgba(63, 206, 122, 0.16) 75%, rgba(63, 206, 122, 0.55) 98%, transparent 100%); animation: piiScanSweep 4.6s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
.pii-new { display: inline-block; animation: piiNewGlow 4.6s ease-in-out infinite; }
.pii-box > div:nth-child(2) .pii-new { animation-delay: 0.35s; }
.pii-box > div:nth-child(3) .pii-new { animation-delay: 0.7s; }
@keyframes keyShieldBreath { 0%, 100% { box-shadow: 0 0 0 0 rgba(63, 206, 122, 0.32); } 55% { box-shadow: 0 0 0 8px rgba(63, 206, 122, 0), 0 0 18px rgba(63, 206, 122, 0.22); } }
@keyframes piiScanSweep { 0% { top: -42%; opacity: 0; } 10% { opacity: 1; } 62% { top: 104%; opacity: 1; } 70%, 100% { top: 108%; opacity: 0; } }
@keyframes piiNewGlow { 0%, 100% { color: #7ee2a4; text-shadow: none; } 26%, 42% { color: #b6ffd0; text-shadow: 0 0 12px rgba(63, 206, 122, 0.65); } 58% { color: #7ee2a4; text-shadow: none; } }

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
  0%, 100% { border-color: var(--line); background: #131a28; box-shadow: none; transform: translateY(0); }
  14%, 28% { border-color: rgba(79, 134, 255, 0.65); background: rgba(34, 100, 242, 0.2); box-shadow: 0 6px 20px -8px rgba(59, 130, 246, 0.65); transform: translateY(-3px); }
  44% { border-color: var(--line); background: #131a28; box-shadow: none; transform: translateY(0); }
}
@keyframes distillNodeRelayHl {
  0%, 100% { border-color: rgba(79, 134, 255, 0.36); background: rgba(34, 100, 242, 0.16); box-shadow: none; transform: translateY(0); }
  14%, 30% { border-color: rgba(129, 178, 255, 0.9); background: rgba(59, 130, 246, 0.36); color: #ffffff; box-shadow: 0 0 24px -4px rgba(59, 130, 246, 0.65); transform: translateY(-3px) scale(1.04); }
  46% { border-color: rgba(79, 134, 255, 0.36); background: rgba(34, 100, 242, 0.16); box-shadow: none; transform: translateY(0); }
}
@keyframes distillArrowFlow { 0%, 100% { color: #5d739c; transform: translateX(0); } 14%, 26% { color: #8fb4ff; transform: translateX(4px); } 40% { color: #5d739c; transform: translateX(0); } }
@keyframes modelTagWave {
  0%, 100% { background: rgba(255, 255, 255, 0.04); border-color: var(--line-soft); color: #b7c4da; }
  10%, 20% { background: rgba(34, 100, 242, 0.24); border-color: rgba(79, 134, 255, 0.5); color: #dbe8ff; }
  32% { background: rgba(255, 255, 255, 0.04); border-color: var(--line-soft); color: #b7c4da; }
}

/* ---------- Scenarios Tabs ---------- */
.scen-layout { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 32px; align-items: stretch; }
.scen-tabs { display: flex; flex-direction: column; gap: 12px; }
.scen-tab { text-align: left; padding: 20px 22px; border-radius: 16px; border: 1px solid var(--line-soft); background: rgba(255, 255, 255, 0.02); color: inherit; transition: background-color 0.2s ease, border-color 0.2s ease; display: grid; gap: 6px; }
.scen-tab:hover { background: rgba(255, 255, 255, 0.045); }
.scen-tab[aria-selected="true"] { background: linear-gradient(135deg, rgba(34, 100, 242, 0.18) 0%, rgba(34, 100, 242, 0.06) 100%); border-color: rgba(79, 134, 255, 0.42); }
.scen-tab-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.scen-tab-title { display: block; font-size: 18px; font-weight: 600; color: var(--text-strong); }
.scen-tab-desc { display: block; font-size: 14px; line-height: 1.65; color: var(--text-muted); }
.scen-num { font-family: var(--font-mono); font-size: 12px; color: #7ea8ff; }
.scen-stage { border-radius: var(--radius-lg); border: 1px solid var(--line); background: #0d111a; padding: 28px; min-height: 420px; display: flex; flex-direction: column; }
.scen-pane { display: flex; flex-direction: column; gap: 16px; flex: 1; }
.diff-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.diff-table th, .diff-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--line-soft); }
.diff-table th { color: var(--text-muted); font-weight: 500; font-size: 12px; background: rgba(255, 255, 255, 0.02); }
.diff-table td { color: #dbe4f5; }
.diff-old { color: #93a0b5; text-decoration: line-through; margin-right: 6px; }
.diff-new { color: #7ee2a4; font-weight: 500; }
.chart-wrap { border-radius: 12px; border: 1px solid var(--line-soft); background: #111722; padding: 16px; }

/* ---------- Quickstart ---------- */
.steps-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.step-card { position: relative; border: 1px solid var(--line); background: #111620; border-radius: var(--radius-lg); padding: 28px; overflow: hidden; }
.step-num { font-family: var(--font-mono); font-size: 32px; font-weight: 700; color: rgba(79, 134, 255, 0.28); line-height: 1; display: block; margin-bottom: 18px; }
.step-card h3 { margin: 0 0 10px; font-size: 19px; font-weight: 600; color: var(--text-strong); }
.step-card p { margin: 0; font-size: 14.5px; line-height: 1.7; color: var(--text-muted); }
.step-card code { font-family: var(--font-mono); font-size: 12.5px; color: #a9c5ff; background: rgba(34, 100, 242, 0.12); padding: 1px 5px; border-radius: 4px; }

/* ---------- Final CTA & Footer ---------- */
.final-cta { position: relative; padding: 104px 0 96px; text-align: center; border-top: 1px solid var(--line-soft); background: radial-gradient(720px 360px at 50% 110%, rgba(34, 100, 242, 0.26), transparent 72%), #0b0d13; overflow: hidden; }
.final-cta h2 { margin: 0 0 14px; font-size: clamp(28px, 4vw, 42px); font-weight: 600; letter-spacing: -0.02em; color: var(--text-strong); }
.final-cta h2 span { color: #6b9bf8; }
.final-cta p { margin: 0 0 32px; font-size: 16px; color: var(--text-muted); }
.final-links { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
.final-link-btn {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 12px 24px; border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, 0.6); color: #0d1526 !important;
  font-size: 14.5px; font-weight: 600; letter-spacing: 0.01em;
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 10px 28px -14px rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  transition: background-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}
.final-link-btn:hover { background: rgba(255, 255, 255, 0.85); color: #081022 !important; transform: translateY(-2px); box-shadow: 0 14px 32px -12px rgba(0, 0, 0, 0.65); }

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
:global(html.gva-harness-motion-ok) #scenarios.is-in .line-draw { stroke-dashoffset: 0; }

/* ---------- Responsive ---------- */
@media (max-width: 960px) {
  .app-window { grid-template-columns: 196px minmax(0, 1fr); }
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
  .dl-menu { left: 50%; transform: translateX(-50%); }

  .preview-stage { margin-top: 40px; }
  .app-window { grid-template-columns: 1fr; grid-template-rows: 38px auto auto; }
  .app-sidebar { min-height: 0; border-right: 0; border-bottom: 1px solid var(--line-soft); padding: 10px 12px; gap: 8px; }
  .app-sidebar .side-section, .app-sidebar .side-group-label, .side-status { display: none; }
  .app-sidebar > .side-section:first-of-type { display: block; }
  .side-nav { flex-direction: row; overflow-x: auto; scrollbar-width: none; }
  .side-nav::-webkit-scrollbar { display: none; }
  .side-btn { width: auto; flex: none; min-height: 38px; padding: 7px 11px; }
  .app-body { padding: 16px 14px; }
  .msg-user { max-width: 94%; font-size: 13px; }
  .win-title { display: none; }
  .approval-actions .abtn { flex: 1 1 auto; justify-content: center; }
  .reset-link { margin-left: 0; }

  .section { padding: 64px 0; }
  .sec-head { margin-bottom: 32px; }
  .sec-head p { font-size: 15px; }
  .bento-grid, .steps-grid { grid-template-columns: 1fr; gap: 16px; }
  .bento-card, .step-card { padding: 24px 20px; }
  .bento-visual { padding: 14px; }
  .scen-stage { padding: 16px; min-height: 360px; }
  .diff-table th:nth-child(3), .diff-table td:nth-child(3) { display: none; }
  .distill-flow { grid-template-columns: 1fr; }
  .distill-arrow { transform: rotate(90deg); justify-self: center; }
  .footer-grid { grid-template-columns: 1fr 1fr; gap: 28px; }
  .footer-brand-col { grid-column: 1 / -1; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  [data-reveal], .line-draw { opacity: 1 !important; transform: none !important; filter: none !important; stroke-dashoffset: 0 !important; }
}
</style>
