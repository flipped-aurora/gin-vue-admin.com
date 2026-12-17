<script setup>
import { computed, nextTick, ref } from 'vue'
import CopyButton from './CopyButton.vue'
import ProductPicker from './ProductPicker.vue'
import {
  addAttachments, attachmentHint, channels, contactErrors, extensions,
  formatProducts, otherProduct, submitRequirement
} from './request.mjs'

const selected = ref([])
const contacts = ref({ email: '', wechat: '', phone: '' })
const active = computed(() => channels.filter(channel => selected.value.includes(channel.key)))
const products = ref([])
const other = ref('')
const description = ref('')
const attachments = ref([])
const fileError = ref('')
const attempted = ref(false)
const errors = computed(() => attempted.value ? contactErrors(active.value, contacts.value) : {})
const submitting = ref(false)
const submitted = ref(false)
const submitError = ref('')
const heading = ref(null)
const errorSummary = ref(null)

function focusField(key) {
  const field = document.getElementById(key)
  field?.focus({ preventScroll: true })
  field?.scrollIntoView({ block: 'center' })
}

function selectFiles(event) {
  const { accepted, rejected } = addAttachments(attachments.value, event.target.files)
  attachments.value = accepted
  fileError.value = rejected.length ? '请检查文件格式、数量和大小，已跳过 ' + rejected.join('、') : ''
  event.target.value = ''
}

const summary = computed(() => ({
  联系方式: active.value.map(({ key, name }) => name + '：' + contacts.value[key].trim()).join('；'),
  产品类型: formatProducts(products.value, other.value),
  需求描述: description.value.trim(),
  附件: attachments.value.map(file => file.name).join('、') || '未选择'
}))
const summaryText = computed(() => Object.entries(summary.value)
  .map(([label, value]) => label + '：' + (value || '未填写')).join('\n'))

async function showResult(success) {
  submitted.value = success
  await nextTick()
  heading.value.focus({ preventScroll: true })
  heading.value.scrollIntoView({ block: 'start' })
}

async function submit() {
  if (submitting.value || submitted.value) return
  submitError.value = ''
  attempted.value = true
  if (Object.keys(errors.value).length) {
    await nextTick()
    errorSummary.value.focus({ preventScroll: true })
    errorSummary.value.scrollIntoView({ block: 'center' })
    return
  }
  attempted.value = false
  submitting.value = true
  try {
    submitError.value = await submitRequirement({
      active: active.value,
      contacts: contacts.value,
      products: products.value,
      other: other.value,
      description: description.value,
      attachments: attachments.value
    })
    if (!submitError.value) await showResult(true)
  } catch {
    submitError.value = '未能确认提交结果，已保留填写内容。请检查网络或通过下方微信联系我们。'
  } finally {
    submitting.value = false
  }
}

function reset() {
  selected.value = []
  contacts.value = { email: '', wechat: '', phone: '' }
  products.value = []
  other.value = description.value = fileError.value = ''
  attachments.value = []
  showResult(false)
}
</script>

<template>
  <div class="sheet">
    <section v-if="submitted" class="review">
      <svg class="check" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <path d="M18 26l5 5 11-11" fill="none" stroke="currentColor" stroke-width="2"/>
      </svg>
      <h2 ref="heading" tabindex="-1">定制需求已提交</h2>
      <p>我们已收到你的需求，会通过你留下的联系方式与你沟通。如需补充信息，也可以添加下方微信。</p>
      <dl>
        <div v-for="(value, label) in summary" :key="label">
          <dt>{{ label }}</dt>
          <dd>{{ value || '未填写' }}</dd>
        </div>
      </dl>
      <div class="actions">
        <CopyButton :text="summaryText" label="复制需求清单" />
        <button type="button" @click="reset">重新填写一份</button>
      </div>
    </section>

    <form v-else novalidate :aria-busy="submitting" @submit.prevent="submit">
      <fieldset class="form-body" :disabled="submitting">
        <div class="form-head">
          <h2 ref="heading" tabindex="-1">定制需求表</h2>
          <small>带 <b>*</b> 为必填</small>
        </div>
        <div v-if="Object.keys(errors).length" ref="errorSummary" class="errors" role="alert" tabindex="-1">
          <h3>还有几处需要补充</h3>
          <ul>
            <li v-for="(message, key) in errors" :key="key">
              <button type="button" @click="focusField(key)">{{ message }}</button>
            </li>
          </ul>
        </div>

        <fieldset aria-describedby="contact-hint">
          <legend>联系方式 <b>*</b></legend>
          <p id="contact-hint">可多选，至少选择一种并填写对应信息，方便我们联系你。</p>
          <div class="choices">
            <label v-for="({ key, name }, index) in channels" :key="key" :class="{ chosen: selected.includes(key) }">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <g v-if="key === 'email'">
                  <rect x="2" y="5" width="20" height="15" rx="2"/>
                  <path d="m3 6 9 7 9-7"/>
                </g>
                <g v-else-if="key === 'wechat'" stroke="#09be65">
                  <path d="M6 19l-3 1 1-4A9 9 0 1 1 9 21"/>
                  <path d="M8 12h.3m3.6 0h.3m3.6 0h.3" stroke-width="2.5"/>
                </g>
                <path v-else stroke="#ff8217" d="M5 3h4l1 5-2 2c1 3 3 5 6 6l2-2 5 1v4q0 2-2 2A18 18 0 0 1 3 5q0-2 2-2Z"/>
              </svg>
              {{ name }}
              <input :id="index === 0 ? 'channels' : undefined" v-model="selected" type="checkbox" :value="key">
            </label>
          </div>
          <p v-if="errors.channels" class="error">{{ errors.channels }}</p>
          <div v-for="{ key, label, type, placeholder } in active" :key="key" class="subfield">
            <label :for="key">{{ label }} <b>*</b></label>
            <input
              :id="key" v-model="contacts[key]" :type="type" class="control"
              :maxlength="{ email: 254, wechat: 64, phone: 32 }[key]"
              :autocomplete="type === 'text' ? 'off' : type" :placeholder="placeholder" required
              :aria-invalid="!!errors[key]" :aria-describedby="errors[key] ? key + '-error' : undefined"
            >
            <p v-if="errors[key]" :id="key + '-error'" class="error">{{ errors[key] }}</p>
          </div>
        </fieldset>

        <div>
          <label id="product-label" for="product">你想定制什么产品？<small>选填</small></label>
          <p id="product-hint">可选择一个或多个产品类型，不确定也没关系，直接描述你的想法即可。</p>
          <ProductPicker v-model="products" />
          <div v-if="products.includes(otherProduct)" class="subfield">
            <label for="other">补充产品类型 <small>选填</small><small class="count">{{ other.length }} / 100</small></label>
            <input id="other" v-model="other" class="control" maxlength="100" placeholder="例如：门店巡检系统、设备数据看板……">
          </div>
        </div>

        <div>
          <label for="description">需求描述 <small>选填</small><small class="count">{{ description.length }} / 500</small></label>
          <p>最多 500 字。可以从使用对象、现在遇到的问题、希望达到的效果说起。</p>
          <textarea
            id="description" v-model="description" class="control" maxlength="500" rows="6"
            placeholder="例如：我们有一批蓝牙设备，现在连接步骤太复杂，想做一个 App 帮用户快速配网，同时需要一个后台查看设备状态……"
          />
        </div>

        <div>
          <label for="files">上传需求附件 <small>选填</small></label>
          <p>{{ attachmentHint }}</p>
          <label class="upload">
            <input id="files" type="file" :accept="extensions.join(',')" multiple @change="selectFiles">
            <svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5"/>
            </svg>
            <span>点击选择文件<small>支持文档和 zip，可一次选择多个文件</small></span>
          </label>
          <p v-if="fileError" class="error" role="alert">{{ fileError }}</p>
          <ul v-if="attachments.length" class="files">
            <li v-for="(file, index) in attachments" :key="index">
              {{ file.name }}
              <button type="button" :aria-label="'移除 ' + file.name" @click="attachments.splice(index, 1); fileError = ''">移除</button>
            </li>
          </ul>
        </div>

        <div class="submit">
          <button type="submit" class="gva-btn gva-btn--primary" :disabled="submitting">
            {{ submitting ? '正在提交…' : '提交定制需求' }}
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
          </button>
          <p v-if="submitError" class="error" role="alert">{{ submitError }}</p>
          <p>提交后，我们只会通过你留下的联系方式与你沟通本次需求。</p>
        </div>
      </fieldset>
    </form>
  </div>
</template>

<style scoped lang="scss">
.sheet { padding: var(--inset) var(--inset) 34px; }
.form-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 26px; }
.form-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 1px solid var(--line);
  padding-bottom: 16px;
}
h2 { font-size: var(--title); font-weight: 600; line-height: 1.45; scroll-margin-top: calc(var(--vp-nav-height) + 36px); }
h3, legend, label { font-weight: 600; }
label { display: block; }
b { color: var(--error); font-weight: 500; }
small, p { color: var(--muted); font-weight: 400; }
small { font-size: var(--caption); margin-left: 8px; }
p { font-size: var(--small); margin-top: 6px; line-height: 1.75; }
.count { float: right; font-family: var(--vp-font-family-mono); line-height: 2; }
svg { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
fieldset { min-width: 0; }
.choices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
  label {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 0 12px;
    min-height: 54px;
    color: var(--body);
    border: 1px solid var(--outline);
    border-radius: 3px;
    cursor: pointer;
    font-weight: 500;
    transition: background-color .15s, border-color .15s;
    &:hover, &.chosen { border-color: var(--gva-primary); background: var(--gva-primary-soft); }
    &.chosen { color: var(--ink); box-shadow: inset 0 0 0 1px var(--gva-primary); }
  }
  input {
    appearance: none;
    flex: none;
    width: 18px;
    height: 18px;
    margin-left: auto;
    border: 1px solid #94adad;
    border-radius: 50%;
    cursor: pointer;
    &:focus-visible { outline: 2px solid var(--gva-primary); outline-offset: 3px; }
    &:checked {
      background: var(--gva-primary);
      border-color: var(--gva-primary);
      &::after {
        content: '';
        display: block;
        width: 5px;
        height: 9px;
        margin: 2px auto;
        border: solid white;
        border-width: 0 1.5px 1.5px 0;
        transform: rotate(45deg);
      }
    }
  }
}
.subfield {
  margin-top: 14px;
  label { color: var(--body); font-size: var(--small); }
  .control { margin-top: 8px; }
}
.control {
  display: block;
  width: 100%;
  min-height: 50px;
  padding: 10px 14px;
  margin-top: 12px;
  border: 1px solid var(--outline);
  border-radius: 3px;
  background: var(--gva-bg-base);
  color: var(--ink);
  font: inherit;
  scroll-margin-top: calc(var(--vp-nav-height) + 50px);
  &:focus { outline: 0; border-color: var(--gva-primary); box-shadow: 0 0 0 3px var(--gva-primary-soft); }
  &::placeholder { color: var(--muted); }
  &[aria-invalid=true] { border-color: var(--error); }
}
textarea.control { resize: vertical; line-height: 1.8; min-height: 194px; }
.upload {
  position: relative;
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  border: 1px dashed var(--outline);
  border-radius: 3px;
  padding: 10px 14px;
  font-size: var(--small);
  cursor: pointer;
  &:hover, &:focus-within { border-color: var(--gva-primary); background: var(--tint); }
  input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  svg { flex: none; padding: 9px; color: var(--gva-primary); background: var(--tint); border: 1px solid var(--line); border-radius: 3px; }
  small { display: block; margin: 2px 0 0; }
}
.files li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: var(--small);
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  button { flex: none; color: var(--gva-primary); }
}
.submit {
  text-align: center;
  button { width: 100%; height: 54px; border-radius: 3px; font-size: inherit; font-weight: 600; }
  p { margin-top: 12px; font-size: var(--caption); }
}
.dark .sheet {
  .submit button, .actions .copy-btn {
    background: var(--vp-c-brand);
    &:hover { background: var(--vp-c-brand-dark); }
  }
}
.error, .errors { color: var(--error); font-size: var(--small); }
.errors {
  padding: 14px 20px;
  background: rgba(228, 73, 38, .07);
  border: 1px solid rgba(228, 73, 38, .35);
  border-radius: 3px;
  ul { padding-left: 20px; list-style: disc; }
  button { text-align: left; text-decoration: underline; }
}
.review {
  .check { color: var(--gva-primary); background: var(--gva-primary-soft); border-radius: 50%; padding: 12px; margin-bottom: 16px; }
  p { margin: 18px 0; padding: 14px; background: var(--tint); border: 1px solid var(--line); }
  dl { border-top: 1px solid var(--outline); }
  dl div { display: grid; grid-template-columns: 6em 1fr; border-bottom: 1px solid var(--line); padding: 14px 0; font-size: var(--small); }
  dt { color: var(--muted); }
  dd { white-space: pre-wrap; }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    color: var(--gva-primary);
    margin-top: 26px;
    font-size: var(--small);
    .copy-btn { font-size: inherit; padding: 10px 16px; background: var(--gva-primary); color: white; }
  }
}
@media (max-width: 600px) {
  .choices {
    gap: 8px;
    label { gap: 4px; padding: 0 9px; min-height: 52px; font-size: 15px; }
    svg { display: none; }
  }
  .review dl div { grid-template-columns: 1fr; gap: 4px; }
}
@media (max-width: 359px) {
  .sheet { padding-inline: 14px; }
  .choices label { padding-inline: 5px; }
}
@media (min-width: 2560px) {
  .form-body { gap: 34px; }
  .control, .choices label, .submit button { min-height: 66px; }
}
</style>
