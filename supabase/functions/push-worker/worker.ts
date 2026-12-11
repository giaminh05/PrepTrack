export type Delivery = {
  id: string; token: string; tag: string; title: string; body: string
  recipient: string; endpoint: string; p256dh: string; auth: string
}

export function allowedPushEndpoint(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && (url.hostname === 'fcm.googleapis.com' || url.hostname === 'updates.push.services.mozilla.com'
        || /^[a-z0-9-]+\.push\.apple\.com$/.test(url.hostname))
  } catch { return false }
}

export async function deliverPushBatch(
  deliveries: Delivery[],
  send: (delivery: Delivery) => Promise<number>,
  finish: (id: string, token: string, status: number) => Promise<void>,
) {
  await Promise.all(deliveries.map(async delivery => {
    let status = 410
    if (allowedPushEndpoint(delivery.endpoint)) {
      try { status = await send(delivery) } catch { status = 503 }
    }
    await finish(delivery.id, delivery.token, status)
  }))
  return deliveries.length
}
