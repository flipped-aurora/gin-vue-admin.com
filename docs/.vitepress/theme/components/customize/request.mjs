export const otherProduct = '其他定制需求'
const undecided = '暂不确定'

export const productTypes = [
  ['企业管理系统', 'ERP、OA、进销存、审批流程'],
  ['客户与销售管理', 'CRM、客户跟进、销售管理'],
  ['电商与交易平台', '商城、订单、支付、分销'],
  ['SaaS 服务平台', '多租户、订阅付费、企业服务'],
  ['AI 智能应用', '智能体、知识库、AI 客服、GEO'],
  ['数据分析与可视化', 'BI 报表、数据大屏、经营分析'],
  ['物联网与智能硬件', '设备管理、智能穿戴、远程控制'],
  ['工业与生产管理', 'MES、生产排程、质量追溯'],
  ['移动应用与小程序', 'App、微信小程序、H5'],
  ['官网与内容平台', '企业官网、社区、内容管理'],
  ['现有系统二次开发', 'GVA 定制、功能扩展、系统集成'],
  [otherProduct, '自行补充产品类型'],
  [undecided, '希望由团队协助梳理']
]

export function toggleProduct(selected, name) {
  if (selected.includes(name)) return selected.filter(item => item !== name)
  if (name === undecided) return [undecided]
  return [...selected.filter(item => item !== undecided), name]
}

export function formatProducts(selected, other) {
  const detail = other.trim()
  return selected.map(name => name === otherProduct && detail ? name + '（' + detail + '）' : name).join('、')
}

export const channels = [
  { key: 'email', type: 'email', name: '邮箱', label: '邮箱地址', placeholder: 'name@company.com' },
  { key: 'wechat', type: 'text', name: '微信', label: '你的微信号', placeholder: '方便我们添加你的微信号' },
  { key: 'phone', type: 'tel', name: '电话', label: '联系电话', placeholder: '手机号，或带区号的座机号码' }
]

export function contactErrors(selected, values) {
  if (!selected.length) return { channels: '请至少选择一种联系方式，并填写对应信息。' }

  const errors = {}
  for (const { key, label } of selected) {
    const value = values[key].trim()
    if (!value) {
      errors[key] = '请填写' + label + '。'
    } else if (key === 'email' && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)) {
      errors[key] = '请填写有效的邮箱地址。'
    } else if (key === 'phone' && !/^\+?\d{7,15}$/.test(value.replace(/[\s()-]/g, ''))) {
      errors[key] = '请填写有效的手机号或带区号的座机号码。'
    } else if (key === 'wechat' && /\s/.test(value)) {
      errors[key] = '微信号中不能有空格。'
    }
  }
  return errors
}

export const extensions = ['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.pdf', '.txt',
  '.md', '.csv', '.rtf', '.odt', '.ods', '.odp', '.zip']

export const attachmentHint = '最多 5 个文件，单个不超过 5 MB，合计不超过 10 MB。'

export function addAttachments(current, files) {
  const accepted = [...current]
  const rejected = []
  let total = current.reduce((sum, file) => sum + file.size, 0)
  for (const file of files) {
    if (!file.size || file.size > 5 * 1024 ** 2 || !extensions.some(ext => file.name.toLowerCase().endsWith(ext))) {
      rejected.push(file.name)
    } else if (!accepted.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) {
      if (accepted.length >= 5 || total + file.size > 10 * 1024 ** 2) {
        rejected.push(file.name)
        continue
      }
      accepted.push(file)
      total += file.size
    }
  }
  return { accepted, rejected }
}

export function requirementForm({ active, contacts, products, other, description, attachments }) {
  const form = new FormData()
  for (const { key } of active) form.append(key, contacts[key].trim())
  for (const name of products) form.append('productTypes', name)
  if (products.includes(otherProduct)) form.append('otherProduct', other.trim())
  form.append('description', description.trim())
  for (const file of attachments) form.append('attachments', file, file.name)
  return form
}

export async function submitRequirement(fields) {
  const response = await fetch('/pluginApi/customRequirement/create', {
    method: 'POST',
    body: requirementForm(fields)
  })
  if (response.status === 413) return '附件大小超过服务器限制，请减小文件后重试。'
  if (!response.ok) return '提交失败，请稍后重试或通过下方微信联系我们。'
  const result = await response.json()
  if (result.code === 0) return ''
  return result.msg || '提交失败，请稍后重试。'
}
