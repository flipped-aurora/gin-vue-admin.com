import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addAttachments, channels, contactErrors, formatProducts, productTypes, requirementForm, submitRequirement, toggleProduct
} from '../docs/.vitepress/theme/components/customize/request.mjs'

test('13 种产品类型均包含示例或说明，可多选和取消选择', () => {
  assert.equal(new Set(productTypes.map(([name]) => name)).size, 13)
  assert.ok(productTypes.every(([name, hint]) => name && hint))
  const selected = toggleProduct(['企业管理系统'], 'AI 智能应用')
  assert.deepEqual(selected, ['企业管理系统', 'AI 智能应用'])
  assert.deepEqual(toggleProduct(selected, '企业管理系统'), ['AI 智能应用'])
})

test('暂不确定与具体需求互斥，也可以取消', () => {
  const unsure = toggleProduct(['其他定制需求', '移动应用与小程序'], '暂不确定')
  assert.deepEqual(unsure, ['暂不确定'])
  assert.deepEqual(toggleProduct(unsure, '现有系统二次开发'), ['现有系统二次开发'])
  assert.deepEqual(toggleProduct(unsure, '暂不确定'), [])
})

test('清单只包含已选名称，补充说明仅随其他定制需求显示', () => {
  const types = ['客户与销售管理', '其他定制需求']
  assert.equal(formatProducts(types, '  巡检  '), '客户与销售管理、其他定制需求（巡检）')
  assert.equal(formatProducts(types, ' '), '客户与销售管理、其他定制需求')
  assert.equal(formatProducts(['客户与销售管理'], '巡检'), '客户与销售管理')
  assert.equal(formatProducts([], '巡检'), '')
})

test('至少选一项，选中的联系方式必须逐项填写', () => {
  assert.ok(contactErrors([], {}).channels)
  const empty = { email: ' ', wechat: '', phone: '' }
  assert.deepEqual(Object.keys(contactErrors(channels, empty)), Object.keys(empty))
})

test('只校验选中项，取消选择后不受隐藏输入影响', () => {
  const values = { email: 'dev@example.com', wechat: 'two words', phone: '123' }
  const emailOnly = channels.filter(item => item.key === 'email')
  assert.deepEqual(contactErrors(emailOnly, values), {})
  assert.deepEqual(Object.keys(contactErrors(channels, values)), ['wechat', 'phone'])
  assert.ok(contactErrors(emailOnly, { email: 'dev@' }).email)
})

test('支持带区号的座机、手机及国际区号', () => {
  for (const phone of ['010-12345678', '13812345678', '+86 138 1234 5678']) {
    assert.deepEqual(contactErrors(channels, { email: 'dev@example.com', wechat: 'test_123', phone }), {})
  }
})

test('可追加多份文档和 ZIP，排除重复文件和不支持的后缀', () => {
  const doc = { name: '需求.docx', size: 1024, lastModified: 100 }
  const zip = { name: '资料.ZIP', size: 2048, lastModified: 100 }
  const updated = { ...doc, lastModified: 101 }
  const { accepted, rejected } = addAttachments([doc], [{ ...doc }, zip, updated, { name: 'x.pdf.exe' }])
  assert.deepEqual(accepted, [doc, zip, updated])
  assert.deepEqual(rejected, ['x.pdf.exe'])
})

test('附件按已选文件累计限制数量、大小并拒绝空文件', () => {
  const mb = 1024 ** 2
  const files = [0, 6, 4, 4, 3, 2].map((size, i) => ({ name: i + '.pdf', size: size * mb }))
  const { accepted, rejected } = addAttachments([], files)
  assert.deepEqual(rejected, ['0.pdf', '1.pdf', '4.pdf'])
  assert.deepEqual(accepted.map(file => file.name), ['2.pdf', '3.pdf', '5.pdf'])
  const many = [...Array(6)].map((_, i) => ({ name: i + '.txt', size: 1 }))
  assert.deepEqual(addAttachments(many.slice(0, 5), many.slice(5)).rejected, ['5.txt'])
})

const fields = {
  active: channels.filter(item => item.key === 'wechat'),
  contacts: { email: 'hidden@example.com', wechat: ' demo ', phone: '123' },
  products: ['移动应用与小程序', 'AI 智能应用'],
  other: '已取消',
  description: ' 平台需求 ',
  attachments: []
}

test('提交只包含已选联系方式和产品类型，附件保留文件名和内容', async () => {
  const files = ['a.txt', '需求.md'].map(name => Object.assign(new Blob([name]), { name }))
  const body = requirementForm({ ...fields, attachments: files })
  assert.equal(body.get('wechat'), 'demo')
  assert.equal(body.has('email') || body.has('phone') || body.has('otherProduct'), false)
  assert.deepEqual(body.getAll('productTypes'), fields.products)
  assert.equal(body.get('description'), '平台需求')
  for (const file of body.getAll('attachments')) assert.equal(await file.text(), file.name)
  assert.equal(body.getAll('attachments').length, 2)
  assert.equal(requirementForm({ ...fields, products: ['其他定制需求'], other: '巡检' }).get('otherProduct'), '巡检')
})

test('仅 HTTP 成功并且业务 code 为 0 才显示提交成功', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0 }))
  assert.equal(await submitRequirement(fields), '')
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url, '/pluginApi/customRequirement/create')
  assert.equal(options.method, 'POST')
  assert.ok(options.body instanceof FormData)
  request.mock.mockImplementation(async () => Response.json({ code: 7, msg: '请稍后再试' }))
  assert.equal(await submitRequirement(fields), '请稍后再试')
  request.mock.mockImplementation(async () => new Response(null, { status: 413 }))
  assert.match(await submitRequirement(fields), /附件大小/)
  request.mock.mockImplementation(async () => new Response('Bad Gateway', { status: 502 }))
  assert.match(await submitRequirement(fields), /提交失败/)
})
