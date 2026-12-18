import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'

const readSource = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('homepage experience entries share the version dropdown', async () => {
  const hero = await readSource(
    '../docs/.vitepress/theme/components/home/sections/HeroSection.vue'
  )
  const finalCta = await readSource(
    '../docs/.vitepress/theme/components/home/sections/FinalCta.vue'
  )

  for (const source of [hero, finalCta]) {
    assert.match(source, /import ExperienceDropdown from ['"]\.\.\/ExperienceDropdown\.vue['"]/) 
    assert.match(source, /<ExperienceDropdown\b/)
    assert.doesNotMatch(source, /href="https:\/\/demo\.gin-vue-admin\.com"/)
  }
})

test('hero section does not clip the open experience menu', async () => {
  const hero = await readSource(
    '../docs/.vitepress/theme/components/home/sections/HeroSection.vue'
  )

  assert.doesNotMatch(hero, /<section[^>]*\boverflow-hidden\b/)
})

test('footer experience menu aligns within narrow viewports', async () => {
  const finalCta = await readSource(
    '../docs/.vitepress/theme/components/home/sections/FinalCta.vue'
  )
  const dropdown = await readSource(
    '../docs/.vitepress/theme/components/home/ExperienceDropdown.vue'
  )

  assert.match(finalCta, /<ExperienceDropdown\b[^>]*menu-align="left"/)
  assert.match(dropdown, /menuAlign === 'left'/)
})

test('experience dropdown exposes both requested versions and destinations', async () => {
  const file = '../docs/.vitepress/theme/components/home/ExperienceDropdown.vue'
  const source = await readSource(file)
  const { errors } = parse(source, { filename: file })

  assert.deepEqual(errors, [], 'ExperienceDropdown.vue must parse without errors')
  assert.match(source, />\s*立即体验\s*</)
  assert.match(source, /标准版[\s\S]*?v2\.9\.2/)
  assert.match(source, /href="https:\/\/demo\.gin-vue-admin\.com"/)
  assert.match(source, /授权版[\s\S]*?v3\.0\.1/)
  assert.match(source, /href="https:\/\/vip\.gin-vue-admin\.com"/)
})

test('experience dropdown button reports and controls its open state', async () => {
  const source = await readSource(
    '../docs/.vitepress/theme/components/home/ExperienceDropdown.vue'
  )

  assert.match(source, /aria-haspopup="menu"/)
  assert.match(source, /:aria-expanded="open"/)
  assert.match(source, /:aria-controls="menuId"/)
  assert.match(source, /:id="menuId"/)
  assert.match(source, /v-if="open"/)
  assert.match(source, /@click="toggle"/)
  assert.match(source, /@keydown\.escape="close"/)
})
