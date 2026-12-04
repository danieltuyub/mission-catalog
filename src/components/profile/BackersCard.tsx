import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { ghostButton, inputClass, primaryButton } from '../../pages/admin/styles'
import { ConfirmButton } from '../../pages/admin/ui'
import {
  BACKER_KINDS,
  MAX_BACKERS,
  addBacker,
  deleteBacker,
  listBackers,
  updateBacker,
  type Backer,
  type BackerInput,
} from '../../services/profileDetails'
import FormSelect from '../FormSelect'
import { Card, ErrorText, Loaded, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

const EMPTY: BackerInput = { kind: 'church', name: '', phone: '', email: '' }

/** The form of a contact: a reference, or the sender, who also has a contact person. */
export function BackerForm<T extends BackerInput & { contactName?: string }>({
  label,
  initial,
  write,
  onDone,
  onCancel,
  plain = false,
  extra,
}: {
  /** The whole card is the form: no box of its own, as the other cards. */
  plain?: boolean
  /** At the start of the buttons. */
  extra?: ReactNode
  label: string
  initial: T
  write: (backer: T) => Promise<void>
  onDone: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('profile')
  const [backer, setBacker] = useState(initial)
  const status = useCardSave()
  const set = (changes: Partial<BackerInput & { contactName: string }>) => setBacker({ ...backer, ...changes })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!backer.name.trim()) return status.fail(t('backers.nameRequired'))
    if (!backer.phone.trim() && !backer.email.trim()) return status.fail(t('backers.contactRequired'))
    void status.save({
      write: async () => {
        await write(backer)
        onDone()
      },
    })
  }

  const fields = [
    { key: 'name', type: 'text', max: 150 },
    ...(initial.contactName === undefined ? [] : [{ key: 'contactName', type: 'text', max: 150 } as const]),
    { key: 'phone', type: 'tel', max: 40 },
    { key: 'email', type: 'email', max: 200 },
  ] as const

  return (
    <form noValidate aria-label={label} onSubmit={submit} className={plain ? 'space-y-4' : 'space-y-3 rounded-md bg-stone-50 p-3'}>
      <fieldset disabled={status.saving} className={`grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] ${plain ? 'gap-4' : 'gap-3'}`}>
        <label className="block text-sm text-gray-700">
          {t('backers.kind')}
          <FormSelect
            value={backer.kind}
            onChange={(e) => set({ kind: e.target.value as BackerInput['kind'] })}
            className={`${inputClass} mt-1 w-full bg-white`}
          >
            {BACKER_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`backers.kinds.${k}`)}
              </option>
            ))}
          </FormSelect>
        </label>
        {fields.map((f) => (
          <label key={f.key} className="block text-sm text-gray-700">
            {t(`backers.${f.key}`)}
            <input
              type={f.type}
              maxLength={f.max}
              value={backer[f.key]}
              onChange={(e) => set({ [f.key]: e.target.value })}
              className={`${inputClass} mt-1 w-full ${plain ? '' : 'bg-white'}`}
            />
          </label>
        ))}
      </fieldset>
      {status.error && <ErrorText>{status.error}</ErrorText>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {extra && <div className="mr-auto">{extra}</div>}
        <button type="button" onClick={onCancel} disabled={status.saving} className={ghostButton}>
          {t('cancel')}
        </button>
        <button type="submit" disabled={status.saving} className={primaryButton}>
          {status.saving ? t('saving') : t('save')}
        </button>
      </div>
    </form>
  )
}

type ListProps = CardProps & { backers: Backer[]; reload: () => void; editing: boolean; onClose: () => void }

function BackerList({ userId, backers, reload, editing, onClose }: ListProps) {
  const { t } = useTranslation('profile')
  /** The backer open in the form: an id, or `new`. */
  const [open, setOpen] = useState<string | null>(null)
  const removal = useCardSave()
  const own = useAuth().userId === userId

  const done = () => {
    setOpen(null)
    reload()
  }
  const remove = (id: string) =>
    void removal.save({
      write: async () => {
        await deleteBacker(id)
        reload()
      },
    })

  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-500">{own ? t('backers.hint', { max: MAX_BACKERS }) : t('backers.hintOther')}</p>
      {backers.length === 0 && <p className="text-sm text-stone-500">{own ? t('backers.noneOwn') : t('backers.none')}</p>}
      <ul className="divide-y divide-stone-100">
        {backers.map((b) => (
          <li key={b.id} className="py-3">
            {editing && open === b.id ? (
              <BackerForm
                label={t('backers.editAria', { name: b.name })}
                initial={b}
                write={(next) => updateBacker(b.id, next)}
                onDone={done}
                onCancel={() => setOpen(null)}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand-primary">{b.name}</p>
                  <p className="text-[13px] text-stone-500">{[t(`backers.kinds.${b.kind}`), b.phone, b.email].filter(Boolean).join(' · ')}</p>
                </div>
                {editing && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setOpen(b.id)} aria-label={t('backers.editAria', { name: b.name })} className={ghostButton}>
                      {t('backers.edit')}
                    </button>
                    <ConfirmButton
                      label={t('backers.remove')}
                      confirmLabel={t('backers.confirmRemove')}
                      disabled={removal.saving}
                      onConfirm={() => remove(b.id)}
                    />
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {removal.error && <ErrorText>{removal.error}</ErrorText>}
      {editing &&
        (open === 'new' ? (
          <BackerForm
            label={t('backers.formNew')}
            initial={EMPTY}
            write={(next) => addBacker(userId, next)}
            onDone={done}
            onCancel={() => setOpen(null)}
          />
        ) : (
          backers.length < MAX_BACKERS && (
            <button type="button" onClick={() => setOpen('new')} className={ghostButton}>
              {t('backers.add')}
            </button>
          )
        ))}
      {editing && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setOpen(null)
              onClose()
            }}
            className={primaryButton}
          >
            {t('done')}
          </button>
        </div>
      )}
    </div>
  )
}

/** References: up to five people or churches who can confirm the profile. Changing them drops no verification. */
export default function BackersCard(props: CardProps) {
  const { t } = useTranslation('profile')
  const state = useLoad(listBackers, props.userId)
  const [editing, setEditing] = useState(false)
  return (
    <Card title={t('backers.title')} editing={editing} onEdit={props.readOnly ? undefined : () => setEditing(true)}>
      <Loaded state={state}>
        {(backers) => <BackerList {...props} backers={backers} reload={state.reload} editing={editing} onClose={() => setEditing(false)} />}
      </Loaded>
    </Card>
  )
}
