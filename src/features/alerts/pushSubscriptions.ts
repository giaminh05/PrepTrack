import { invoke, RequestError } from '../../data/api'
import { updateDevice } from '../../data/deviceStore'

const publicKey = String(import.meta.env.VITE_PREPTRACK_VAPID_PUBLIC ?? '')
type DevicePush = { actorId: string | null; enrolledFor: string | null }
const pushKey = 'push'

function decodeKey(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0))
}

async function closeDeviceNotifications() {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  for (const notification of await registration?.getNotifications() ?? []) notification.close()
}

async function currentDeviceSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration()
  return registration?.pushManager.getSubscription()
}

export async function syncPushActor(actorId: string | null) {
  let changed = false
  try {
    await updateDevice<DevicePush>(pushKey, current => {
      changed = current?.actorId !== actorId
      return changed ? { actorId, enrolledFor: null } : current
    })
  } catch {
    const subscription = await currentDeviceSubscription().catch(() => undefined)
    await subscription?.unsubscribe().catch(() => undefined)
    changed = true
  }
  if (changed) await closeDeviceNotifications().catch(() => undefined)
}

export async function clearPushEnrollment(actorId: string) {
  await updateDevice<DevicePush>(pushKey, current =>
    current?.actorId === actorId ? { actorId, enrolledFor: null } : current)
  await closeDeviceNotifications().catch(() => undefined)
}

export async function enableDevicePush(actorId: string) {
  if (!publicKey || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
    throw new RequestError('pushUnsupported')
  }
  if (await Notification.requestPermission() !== 'granted') throw new RequestError('pushPermission')
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) throw new RequestError('pushRegistration')
  const existing = await registration.pushManager.getSubscription()
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: decodeKey(publicKey),
  })
  const keys = subscription.toJSON().keys
  if (!keys?.p256dh || !keys.auth) throw new RequestError('pushKeys')
  try {
    await invoke('register_push', { endpoint: subscription.endpoint, p256dh: keys.p256dh, auth: keys.auth },
      crypto.randomUUID(), undefined, actorId)
    const state = await updateDevice<DevicePush>(pushKey, current =>
      current?.actorId === actorId ? { actorId, enrolledFor: actorId } : current)
    if (state?.enrolledFor !== actorId) throw new RequestError('pushSessionChanged')
  } catch (error) {
    if (!existing) await subscription.unsubscribe().catch(() => undefined)
    throw error
  }
}

export async function disableDevicePush(actorId: string) {
  const subscription = await currentDeviceSubscription()
  try {
    await clearPushEnrollment(actorId)
    if (subscription) await invoke('disable_push', { endpoint: subscription.endpoint }, crypto.randomUUID(),
      AbortSignal.timeout(4000), actorId)
  } finally { await subscription?.unsubscribe() }
}
