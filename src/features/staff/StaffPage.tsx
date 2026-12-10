import { useState } from 'react'
import type { FormEvent } from 'react'
import PinDialog from '../../components/PinDialog'
import PinField from '../../components/PinField'
import PageHeading from '../../components/PageHeading'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'

type Employee = { id: string; name: string; pinEnabled: boolean }

export default function StaffPage({ managerId, refresh }: { managerId: string; refresh: () => void }) {
  const { t } = useLocale()
  const roster = useQuery<Employee[]>('read_staff', managerId)
  const { post, busy, error, clearError } = useMutation(managerId)
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [selected, select] = useState<Employee>()
  const [message, setMessage] = useState<{ key: MessageKey; name: string }>()

  function saved(key: MessageKey, employeeName: string) {
    setMessage({ key, name: employeeName })
    roster.reload()
    refresh()
  }
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const employeeName = name.trim()
    const result = post('create_staff', { name: employeeName }, undefined, pin)
    setPin('')
    if (await result) { setName(''); saved('staffAdded', employeeName) }
  }
  async function reset(employee: Employee, newPin: string) {
    if (await post('reset_staff_pin', { staffId: employee.id }, undefined, newPin)) {
      select(undefined)
      saved('staffSaved', employee.name)
    }
  }
  async function revoke(employee: Employee) {
    if (await post('revoke_staff_pin', { staffId: employee.id })) saved('staffRevoked', employee.name)
  }

  return <>
    <PageHeading title={t('staffSettings')} />
    {message && <p role="status" className="notice">{t(message.key, { name: message.name })}</p>}
    <form className="panel" autoComplete="off" onSubmit={add}>
      <h2>{t('addStaff')}</h2>
      <div className="form-grid">
        <label>{t('staffName')}<input value={name} onChange={event => setName(event.target.value)} maxLength={80}
          autoComplete="off" required disabled={busy} /></label>
        <PinField value={pin} change={setPin} disabled={busy} />
      </div>
      <button disabled={busy || !name.trim() || pin.length !== 4}>{t('addStaff')}</button>
    </form>
    {error && !selected && <p className="error" role="alert">{error}</p>}
    {roster.loading && <p className="muted" role="status">{t('loadingStaff')}</p>}
    {roster.error && <div className="stack"><p role="alert" className="error">{roster.error}</p>
      <button type="button" className="secondary" onClick={roster.reload}>{t('retry')}</button></div>}
    {roster.value?.length === 0 && <p className="panel empty-state">{t('noStaff')}</p>}
    {roster.value?.map(employee => <article className="panel" key={employee.id}>
      <div className="item-title"><h3>{employee.name}</h3>
        <span className="status">{t(employee.pinEnabled ? 'pinEnabled' : 'pinDisabled')}</span></div>
      <div className="button-row">
        <button type="button" className="secondary" disabled={busy} onClick={() => { clearError(); select(employee) }}>
          {t('updatePin')}
        </button>
        {employee.pinEnabled && <button type="button" className="text-button" disabled={busy}
          onClick={() => void revoke(employee)}>{t('revokePin')}</button>}
      </div>
    </article>)}
    {selected && <PinDialog title={t('setStaffPin', { name: selected.name })} action={t('savePin')} busy={busy} error={error || undefined}
      close={() => { clearError(); select(undefined) }} submit={value => void reset(selected, value)} />}
  </>
}
