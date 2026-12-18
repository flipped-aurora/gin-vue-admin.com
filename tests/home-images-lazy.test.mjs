import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'

const repoRoot = fileURLToPath(new URL('../', import.meta.url))
const homeRoot = join(repoRoot, 'docs/.vitepress/theme/components/home')
const sectionRoot = join(homeRoot, 'sections')
const themeRoot = join(repoRoot, 'docs/.vitepress/theme/components')

function walk(node, visit) {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

function loadingValue(node) {
  const loading = node.props?.find(
    (prop) => prop.type === 6 && prop.name === 'loading'
  )
  return loading?.value?.content
}

async function templateImages(filePath) {
  const source = await readFile(filePath, 'utf8')
  const { descriptor, errors } = parse(source, { filename: filePath })
  assert.deepEqual(errors, [], `${filePath} must parse without errors`)

  const images = []
  walk(descriptor.template?.ast, (node) => {
    if (node.type === 1 && node.tag === 'img') images.push(node)
  })
  return images
}

test('home template images use native lazy loading', async () => {
  const sectionFiles = (await readdir(sectionRoot))
    .filter((file) => file.endsWith('.vue'))
    .map((file) => join(sectionRoot, file))
  const files = [
    ...sectionFiles,
    join(homeRoot, 'ImageLightbox.vue'),
    join(themeRoot, 'GithubNav.vue'),
    join(themeRoot, 'HomeCompanyGroup.vue'),
    join(themeRoot, 'HomeCenterAd.vue'),
  ]

  for (const file of files) {
    for (const image of await templateImages(file)) {
      assert.equal(
        loadingValue(image),
        'lazy',
        `${file} contains an image without loading="lazy"`
      )
    }
  }
})

test('home footer icon markup uses native lazy loading', async () => {
  const source = await readFile(join(sectionRoot, 'SiteFooter.vue'), 'utf8')
  const lazyIcons = source.match(/icon: '<img[^>]+loading="lazy"[^>]+>/g) ?? []
  assert.equal(lazyIcons.length, 2, 'all footer image icon strings must be lazy')
})

test('home navigation logo uses native lazy loading', async () => {
  const source = await readFile(join(repoRoot, 'docs/.vitepress/config.ts'), 'utf8')
  assert.match(
    source,
    /logo:\s*\{[\s\S]*?src:\s*['"]\/logo\.png['"][\s\S]*?loading:\s*['"]lazy['"]/,
    'the VitePress navigation logo must be lazy'
  )
})
