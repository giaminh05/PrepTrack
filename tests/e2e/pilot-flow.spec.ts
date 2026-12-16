import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, test } from '@playwright/test'
import { installFixture, login, person } from './fixture'

const image = 'postgres:17-alpine@sha256:cc4e2396139bef278ab10859a6c70354cdf388d845381a01ca0aadce12f104c0'

test('the browser records prep, delivery and stock in the same PostgreSQL database', async ({ page }) => {
  test.setTimeout(90_000)
  const container = 'preptrack-browser-' + randomUUID().slice(0, 8)
  execFileSync('docker', ['run', '--rm', '-d', '--name', container, '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', image])
  const db = (input: string) => execFileSync('docker', ['exec', '-i', container, 'psql', '-qAt', '-v', 'ON_ERROR_STOP=1',
    '-U', 'postgres'], { input, encoding: 'utf-8' }).trim()
  try {
    let ready = false
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        execFileSync('docker', ['exec', container, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1'], { stdio: 'ignore' })
        ready = true
        break
      } catch { await delay(400) }
    }
    expect(ready).toBe(true)
    db('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;')
    for (const name of readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort()) {
      db(readFileSync('supabase/migrations/' + name, 'utf-8'))
    }
    db("insert into prep.members values ('" + person.id + "','Pilot manager','manager',array['norcross','duluth'],true);")
    await installFixture(page, command => {
      const encoded = Buffer.from(JSON.stringify(command)).toString('base64')
      const result = db("set role service_role; with input as (select convert_from(decode('" + encoded +
        "','base64'),'UTF8')::jsonb as data) select public.preptrack_session_command('" + person.id +
        "', (data->>'requestId')::uuid, data->>'action',data->'payload') from input;")
      return { apiResult: JSON.parse(result) }
    })
    await login(page)

    await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
    await page.getByLabel('Chi nhánh thao tác').selectOption('duluth')
    await page.getByLabel('Tìm món').fill('Classic Milk Tea')
    await page.getByLabel('Classic Milk Tea số lượng').fill('1')
    await page.getByLabel('Ngày làm', { exact: true }).fill(db("select prep.business_date('duluth') - 1"))
    await page.getByLabel('Hạn dùng', { exact: true }).fill(db("select prep.business_date('duluth') + 6"))
    await page.getByRole('button', { name: 'Gửi kiểm kê' }).click()
    await expect(page.getByText('Đã gửi phiếu kiểm kê.')).toBeVisible()

    await page.getByRole('link', { name: 'Tồn kho' }).click()
    await page.getByRole('searchbox', { name: 'Tìm món' }).fill('Classic Milk Tea')
    await page.getByRole('button', { name: 'Sửa Classic Milk Tea', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Đặt ngưỡng sắp hết', exact: true }).click()
    const thresholdDialog = page.getByRole('dialog', { name: 'Ngưỡng sắp hết · Classic Milk Tea' })
    await thresholdDialog.getByLabel('Phạm vi').selectOption('duluth')
    await thresholdDialog.getByLabel('Ngưỡng sắp hết').fill('1')
    await thresholdDialog.getByRole('button', { name: 'Lưu ngưỡng', exact: true }).click()
    await expect(page.getByText('Đã lưu ngưỡng.')).toBeVisible()

    await page.getByRole('link', { name: 'Cảnh báo' }).click()
    const duluthAlert = page.getByRole('article').filter({ hasText: 'Classic Milk Tea' }).filter({ hasText: 'Duluth' })
    await expect(duluthAlert).toContainText('Sắp hết')

    await page.getByRole('link', { name: 'Làm mẻ' }).click()
    await page.getByLabel('Chi nhánh thao tác').selectOption('norcross')
    await page.getByLabel('Hũ 1 số lượng').fill('3')
    await page.getByRole('button', { name: 'Lưu mẻ' }).click()
    await expect(page.getByRole('dialog', { name: 'Xem tem' })).toContainText('3 L')
    await page.getByRole('button', { name: 'Đóng', exact: true }).click()

    await page.getByRole('link', { name: 'Giao hàng' }).click()
    await page.getByText('Tạo phiếu Norcross → Duluth').click()
    await page.getByLabel('Lượng muốn giao (L)').fill('3')
    await page.getByRole('button', { name: 'Lưu phiếu giao' }).click()
    await page.getByRole('button', { name: 'Đã giao', exact: true }).click()
    await expect(page.getByText('Thực giao 3 L')).toBeVisible()

    await page.getByRole('link', { name: 'Tồn kho' }).click()
    await page.getByRole('button', { name: 'Xem tồn Duluth' }).click()
    await page.getByRole('searchbox', { name: 'Tìm món' }).fill('Classic Milk Tea')
    await expect(page.getByText('4 L', { exact: true })).toBeVisible()
    expect(db("select trim_scale(sum(quantity)) from prep.stock where store_id='duluth' and item_id='classic-milk-tea'")).toBe('4')

    await page.getByRole('link', { name: 'Cảnh báo' }).click()
    await expect(page.getByText('Đã phục hồi', { exact: true })).toBeVisible()
  } finally {
    execFileSync('docker', ['stop', container], { stdio: 'ignore' })
  }
})
