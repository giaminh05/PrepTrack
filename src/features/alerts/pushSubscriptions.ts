import { invoke } from '../../data/api'

const publicKey = String(import.meta.env.VITE_PREPTRACK_VAPID_PUBLIC ?? '')

function decodeKey(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0))
}

export async function enableDevicePush() {
  if (!publicKey || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Thiết bị hoặc cấu hình hiện tại chưa hỗ trợ thông báo.')
  }
  if (await Notification.requestPermission() !== 'granted') throw new Error('Hãy cho phép PrepTrack gửi thông báo trên thiết bị.')
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) throw new Error('Hãy mở lại PrepTrack để hoàn tất cài đặt thông báo.')
  const existing = await registration.pushManager.getSubscription()
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: decodeKey(publicKey),
  })
  const keys = subscription.toJSON().keys
  if (!keys?.p256dh || !keys.auth) throw new Error('Thiết bị chưa cung cấp được khóa nhận thông báo.')
  try {
    await invoke('register_push', { endpoint: subscription.endpoint, p256dh: keys.p256dh, auth: keys.auth }, crypto.randomUUID())
  } catch (error) {
    if (!existing) await subscription.unsubscribe().catch(() => undefined)
    throw error
  }
}

export async function disableDevicePush() {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  try { await invoke('disable_push', { endpoint: subscription.endpoint }, crypto.randomUUID(), AbortSignal.timeout(4000)) }
  finally { await subscription.unsubscribe() }
}
