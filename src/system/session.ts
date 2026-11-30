import { useOS } from './store'

export function lockSession() {
  try {
    sessionStorage.removeItem('lumen-session')
  } catch {
    /* storage unavailable */
  }
  useOS.getState().lock()
}

export function rememberSession() {
  try {
    sessionStorage.setItem('lumen-session', '1')
  } catch {
    /* storage unavailable */
  }
}
