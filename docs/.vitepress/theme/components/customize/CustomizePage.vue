<script setup>
import RequestForm from './RequestForm.vue'
import CopyButton from './CopyButton.vue'

const wechat = 'shouzi_1994'
const steps = [
  ['读一遍你的需求', '先看清你选的联系方式、产品类型和描述，不让你重复讲一遍。'],
  ['约一次沟通', '围绕使用对象、现有流程和边界，把真正要解决的问题问清楚。'],
  ['给出建议与下一步', '一起判断范围、优先级和推进节奏，再决定怎么开始。']
]
const industries = ['制造业', '智能穿戴', '健康服务', '客户管理', '增长获客', '柔性定制']
</script>

<template>
  <div class="gva-landing customize">
    <header class="gva-section intro">
      <div class="ruler" aria-hidden="true">GVA</div>
      <div class="gva-container">
        <h1>说说你的想法，<br>做成能落地的系统。</h1>
        <p>留下至少一种联系方式，写清你想定制的产品和大致需求。我们会通过你选择的方式与你沟通。</p>
      </div>
    </header>

    <main class="gva-section request">
      <div class="gva-container columns">
        <div class="panel">
          <RequestForm />
          <section class="direct">
            <div>
              <h2>更习惯直接聊？</h2>
              <p>扫码添加微信，或搜索微信号。</p>
              <div class="wechat">
                微信号 <strong>{{ wechat }}</strong>
                <CopyButton :text="wechat" label="复制" />
              </div>
            </div>
            <figure class="qr">
              <a href="/customize/wechat.png" target="_blank" rel="noopener" aria-label="查看微信二维码原图">
                <img src="/customize/wechat.png" width="135" height="135" alt="微信联系二维码" loading="lazy">
              </a>
              <figcaption>微信扫码添加</figcaption>
            </figure>
          </section>
        </div>

        <aside aria-label="定制服务说明">
          <section class="next">
            <p class="eyebrow">下一步 / NEXT</p>
            <h2>提交之后，会发生什么？</h2>
            <ol>
              <li v-for="([title, detail], index) in steps" :key="title">
                <span aria-hidden="true">0{{ index + 1 }}</span>
                <div>
                  <h3>{{ title }}</h3>
                  <p>{{ detail }}</p>
                </div>
              </li>
            </ol>
          </section>
          <section class="experience">
            <h2 class="eyebrow">为什么是 GVA</h2>
            <p class="metric"><strong>60+</strong> 家企业的定制化选择</p>
            <p>从制造现场、智能穿戴到客户管理与增长获客，我们服务过不同类型的定制需求，也习惯处理跨端的复杂问题。</p>
            <ul>
              <li v-for="item in industries" :key="item">{{ item }}</li>
            </ul>
          </section>
        </aside>
      </div>
    </main>

    <footer class="gva-section signature">
      <div class="gva-container">
        <a class="brand" href="/customize">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <path d="M4 11V4h7m6 0h7v7m0 6v7h-7m-6 0H4v-7" stroke="currentColor" stroke-width="2"/>
            <path d="M14 10l4 4-4 4-4-4z" fill="#f4cd80"/>
          </svg>
          SHOUZI <span>数字定制</span>
        </a>
        <p>专注定制化软件与数字化系统，把复杂业务做成真正好用的产品。</p>
        <div class="copyright">
          <span>© {{ new Date().getFullYear() }} SHOUZI 数字定制. 保留所有权利。</span>
          <span>制造现场 · 智能硬件 · 健康服务 · 客户增长</span>
        </div>
      </div>
    </footer>
  </div>
</template>

<style lang="scss">
/* #app 默认的 overflow-x: hidden 会让说明栏相对 #app 吸顶。 */
#app:has(.gva-customize-page) { overflow-x: clip; }
.gva-customize-page .gva-legal-footer-links {
  background: #071a32;
  a { color: #adc1d2; }
  a:hover { color: white; }
}
</style>

<style scoped lang="scss">
.customize {
  --ink: #102b4c;
  --body: #435f83;
  --muted: #586f90;
  --line: #d3e1fc;
  --outline: #b1c9fb;
  --tint: #f5f8ff;
  --error: #ba3621;
  --inset: clamp(24px, 3vw, 42px);
  --small: 14px;
  --caption: 12px;
  --title: 28px;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.dark .customize {
  --ink: var(--gva-text-strong);
  --body: #c4d2ea;
  --muted: var(--gva-text-body);
  --line: #2c3c56;
  --outline: #445a7e;
  --tint: #141e2f;
  --error: #ff9786;
}
.intro {
  overflow: hidden;
  padding-block: 42px;
  background: linear-gradient(120deg, var(--gva-primary-soft), transparent 46%, var(--gva-primary-soft)), var(--tint);
  border-bottom: 1px solid var(--line);
  .gva-container { position: relative; }
  h1 { font-size: clamp(28px, 3vw, 40px); font-weight: 600; line-height: 1.25; }
  p { max-width: min(50%, 35em); margin-top: 10px; line-height: 1.8; color: var(--body); }
}
.ruler {
  position: absolute;
  inset: 0 0 0 53%;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  margin-right: -.09em;
  background:
    repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 12px) 0 0 / 100% 6px,
    repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 60px) 0 0 / 100% 13px,
    repeating-linear-gradient(0deg, currentColor 0 1px, transparent 1px 12px) 0 0 / 6px 100%,
    repeating-linear-gradient(0deg, currentColor 0 1px, transparent 1px 60px) 0 0 / 13px 100%;
  background-repeat: no-repeat;
  border: solid currentColor;
  border-width: 1px 0 0 1px;
  font: bold min(14vw, 200px)/.82 Arial, sans-serif;
  color: var(--gva-primary);
  opacity: .13;
  -webkit-text-fill-color: transparent;
  -webkit-text-stroke: 1px;
}
.request { padding-top: 46px; }
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 29%;
  gap: clamp(24px, 3vw, 44px);
  align-items: start;
}
.panel, aside section {
  border: 1px solid var(--line);
  border-radius: 6px;
}
.panel { box-shadow: 0 36px 60px -44px rgba(11, 38, 75, .28); }
.direct {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  border-top: 1px solid var(--line);
  border-radius: 0 0 6px 6px;
  padding: 32px var(--inset);
  color: var(--body);
  background: var(--tint);
  font-size: var(--small);
  h2 { font-size: 1.4rem; font-weight: 600; color: var(--gva-primary); margin-bottom: 6px; }
}
.qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: var(--caption);
  color: var(--muted);
}
.qr img {
  display: block;
  width: 135px;
  height: 135px;
  background: white;
  outline: 1px solid var(--line);
  border-radius: 4px;
  cursor: zoom-in;
}
.wechat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  strong { font: 600 1rem var(--vp-font-family-mono); color: var(--ink); user-select: all; }
}
aside {
  position: sticky;
  top: calc(var(--vp-nav-height) + 20px);
  font-size: var(--small);
  line-height: 1.8;
  section { padding: clamp(20px, 2vw, 28px); }
}
.eyebrow {
  font: 500 var(--caption)/1.6 var(--vp-font-family-mono);
  color: var(--gva-primary);
  letter-spacing: .09em;
}
.next {
  h2 { font-size: 1.14rem; font-weight: 600; margin: 10px 0; }
  li {
    padding: 16px 0;
    border-top: 1px solid var(--line);
    display: grid;
    grid-template-columns: 2.4em 1fr;
    &:last-child { padding-bottom: 0; }
  }
  span { font: var(--caption)/2 var(--vp-font-family-mono); color: var(--gva-primary); }
  h3 { font-weight: 600; margin-bottom: 3px; }
  li p { color: var(--muted); }
}
.experience {
  margin-top: 18px;
  padding-bottom: 44px;
  background: #0e2949;
  border-color: #102e54;
  color: #bdcedb;
  h2 { font-size: var(--small); color: #f4cd80; }
  .metric { display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; margin: 16px 0; }
  strong { color: #edf3ff; font: 3.2rem/1 Georgia, serif; letter-spacing: -.04em; }
  ul { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
  li { font-size: var(--caption); border: 1px solid #304863; border-radius: 2px; padding: 3px 9px; }
}
.signature {
  padding-block: 54px 16px;
  background: #071a32;
  color: #a3bac6;
  font-size: var(--small);
  p { margin: 22px 0 32px; }
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: #edf4ff;
  font-size: 1rem;
  font-weight: 500;
  letter-spacing: .15em;
  span { border-left: 1px solid #455769; padding-left: 10px; color: #bfd0d8; font-size: .8em; line-height: 1; }
}
.copyright {
  border-top: 1px solid #253952;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px;
  padding-top: 20px;
  font-size: var(--caption);
}
@media (max-width: 960px) {
  .intro p { max-width: 35em; }
  .columns { grid-template-columns: minmax(0, 1fr); }
  aside { position: static; }
}
@media (max-width: 860px) {
  .customize { --title: 23px; --inset: 20px; --small: 13px; }
  .request { padding-top: 26px; }
  .intro {
    padding-block: 28px;
    h1 { font-size: 28px; line-height: 1.32; }
    p { font-size: 14px; }
  }
  .ruler { left: 26%; font-size: 19vw; opacity: .09; }
  .direct { padding-block: 24px; }
  .qr { flex-direction: row; gap: 14px; }
}
@media (min-width: 2560px) {
  .customize { --small: 18px; --caption: 16px; --title: 36px; --inset: 56px; font-size: 20px; }
  .intro h1 { font-size: 56px; }
  .ruler { font-size: 280px; }
  aside section { padding: 40px; }
  .next h2, .direct h2 { font-size: 26px; }
}
</style>
