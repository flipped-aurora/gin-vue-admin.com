import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import config from '../docs/.vitepress/config.ts'
import { DOWNLOAD_OPTIONS, DOWNLOAD_URLS, resolveDownloadUrl, triggerDownload } from '../docs/.vitepress/theme/components/harness/download.mjs'

const navLinks = config.themeConfig.nav.flatMap((item) =>
  item.items ? item.items.map((sub) => sub.link) : [item.link]
)

test('官网主导航将 AI 桌面端置顶，折叠文档中心下拉，并包含唯一入口', () => {
  assert.equal(new Set(navLinks).size, navLinks.length, 'nav links should be unique')
  assert.deepEqual(config.themeConfig.nav[0], { text: 'AI 桌面端', link: '/gva-harness' })
  const docsGroup = config.themeConfig.nav.find((i) => i.text === '文档中心')
  assert.ok(docsGroup && Array.isArray(docsGroup.items), '文档中心 dropdown should exist')
  assert.deepEqual(
    docsGroup.items.map((i) => [i.text, i.link]),
    [
      ['文档', '/guide/start-quickly/initialization'],
      ['更新日志', '/changelog'],
      ['授权查询', '/empower/check'],
    ]
  )
  assert.equal(
    config.themeConfig.nav.filter((i) => i.text === '定制开发' && i.link === '/customize').length,
    1
  )
  assert.equal(harnessLinkCount(), 1)
})

function harnessLinkCount() {
  return config.themeConfig.nav.filter((i) => i.text === 'AI 桌面端' && i.link === '/gva-harness').length
}

test('gva-harness.md 使用整页 page 布局并挂载 HarnessPage 组件', async () => {
  const md = await readFile(new URL('../docs/gva-harness.md', import.meta.url), 'utf8')
  assert.match(md, /layout:\s*page/)
  assert.match(md, /pageClass:\s*gva-harness-page/)
  assert.match(md, /sidebar:\s*false/)
  assert.match(md, /footer:\s*false/)
  assert.match(md, /<HarnessPage\s*\/>/)
})

test('HarnessPage.vue 可通过 SFC 解析，并包含最新文案与下载下拉', async () => {
  const source = await readFile(new URL('../docs/.vitepress/theme/components/harness/HarnessPage.vue', import.meta.url), 'utf8')
  const { descriptor, errors } = parse(source, { filename: 'HarnessPage.vue' })
  assert.deepEqual(errors, [])
  assert.ok(descriptor.template)
  assert.ok(descriptor.scriptSetup)
  assert.match(source, /查数改单开口即办，关键操作由你拍板/)
  assert.doesNotMatch(source, /了解核心能力/)
  assert.doesNotMatch(source, /PII 自动脱敏/)
  assert.doesNotMatch(source, /从源码运行 GVA Harness/)
  assert.match(source, /自动脱敏/)
  // 下载下拉层叠修复：外层容器需高于预览窗口的 z-index: 2
  assert.match(source, /\.hero-inner\s*\{[^}]*z-index:\s*3/)
  assert.match(source, /\.hero-actions\s*\{[^}]*z-index:\s*100/)
  assert.match(source, /\.dl-menu\s*\{[^}]*z-index:\s*999/)
})

test('下载地址集中配置，留空时不跳转并回调提示', () => {
  assert.equal(DOWNLOAD_OPTIONS.length, 4)
  assert.equal(resolveDownloadUrl('macArm', { macArm: '  https://example.com/a.dmg  ' }), 'https://example.com/a.dmg')
  assert.equal(DOWNLOAD_URLS.default, '')
  let notified = 0
  assert.equal(triggerDownload('default', { onEmpty: () => notified++ }), false)
  assert.equal(notified, 1)
  let opened = ''
  assert.equal(triggerDownload('default', { openUrl: (u) => { opened = u } }), false)
  assert.equal(opened, '')
})

test('进入 AI 桌面端页面自动开启暗夜模式，离开后自动关闭', async () => {
  const layout = await readFile(new URL('../docs/.vitepress/theme/gvaLayout.vue', import.meta.url), 'utf8')
  const { errors } = parse(layout, { filename: 'gvaLayout.vue' })
  assert.deepEqual(errors, [])
  assert.match(layout, /const\s*\{\s*page,\s*isDark\s*\}\s*=\s*useData\(\)/)
  assert.match(layout, /watch\(isHarness/)
  assert.match(layout, /isDark\.value\s*=\s*true/)
  assert.match(layout, /isDark\.value\s*=\s*false/)
})
