import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addAttachments, channels, contactErrors, formatProducts, productTypes, toggleProduct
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
