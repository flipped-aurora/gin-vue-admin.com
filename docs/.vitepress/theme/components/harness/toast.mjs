import { reactive } from 'vue'

export const toastState = reactive({
  message: '',
  visible: false
})

let toastTimer = null

export function showToast(message) {
  toastState.message = message
  toastState.visible = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastState.visible = false
  }, 2600)
}
