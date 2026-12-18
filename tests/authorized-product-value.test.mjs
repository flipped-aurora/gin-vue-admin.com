import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const readSource = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('homepage presents the authorized edition as a product upgrade', async () => {
  const home = await readSource('../docs/.vitepress/theme/components/home/HomeLanding.vue')
  const section = await readSource('../docs/.vitepress/theme/components/home/sections/LicensedEdition.vue')

  assert.match(home, /<LicensedEdition\s*\/>/)
  assert.match(home, /import LicensedEdition/)
  assert.match(section, /从开发底座，升级为可交付的业务系统/)
  assert.match(section, /表单 · 流程 · 通知/)
  assert.match(section, /数据集 · 看板 · 报表/)
  assert.match(section, /达梦 · 人大金仓/)
  assert.match(section, /授权版即包含上述业务、数据与国产数据库能力/)
  assert.match(section, /客户专属私有仓库/)
  assert.match(section, /商标与品牌定制/)
  assert.match(section, /客户自己的框架/)
  assert.match(section, /href="\/empower\/"/)
  assert.match(section, /了解授权版/)
  assert.doesNotMatch(section, /授权版提供私有仓库|上述私有源码能力由独立版提供/)
})

test('homepage authorized edition inherits the landing page visual language', async () => {
  const section = await readSource('../docs/.vitepress/theme/components/home/sections/LicensedEdition.vue')

  assert.match(section, /bg-white dark:bg-\[var\(--gva-bg-base\)\]/)
  assert.match(section, /text-\[clamp\(28px,3\.6vw,40px\)\]/)
  assert.match(section, /text-\[var\(--gva-primary\)\]/)
  assert.match(section, /border-\[var\(--gva-border\)\]/)
  assert.match(section, /bg-\[var\(--gva-bg-base\)\]/)
  assert.doesNotMatch(section, /#f4f7fb|#1f8f68|\.licensed-section\s*\{/i)
})

test('authorization page explains value before plans and stays readable', async () => {
  const empower = await readSource('../docs/.vitepress/components/EmPower.vue')

  assert.doesNotMatch(empower, /window\.location\.href/)
  assert.match(empower, /授权不只是合规，更是缩短交付路径/)
  assert.match(empower, /class="empower-title-outcome"/)
  assert.match(empower, /\.empower-title-outcome\s*\{[\s\S]*?white-space:\s*nowrap;/)
  assert.match(empower, /业务协作闭环/)
  assert.match(empower, /数据分析闭环/)
  assert.match(empower, /企业交付能力/)
  assert.match(empower, /自用版授权/)
  assert.match(empower, /无限制版授权/)
  assert.match(empower, /独立版/)
  assert.match(empower, /具体权益与交付内容以购买页所选方案为准/)
  assert.match(empower, /上述业务、数据与国产数据库能力由授权版提供/)
  assert.match(empower, /独立版的差异在于/)
  assert.match(empower, /客户专属私有仓库/)
  assert.match(empower, /客户自己的框架/)
  assert.doesNotMatch(empower, /不默认包含独立私有仓库及独立版源码能力/)
  assert.match(empower, /Gin-Vue-Admin/)
  assert.match(empower, /flipped-aurora/)
  assert.match(empower, /必须先获得对应授权/)
  assert.match(empower, /https:\/\/plugin\.gin-vue-admin\.com\/license/)
})
