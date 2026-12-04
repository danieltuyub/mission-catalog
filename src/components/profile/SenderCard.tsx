import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { ConfirmButton } from '../../pages/admin/ui'
import { addSender, deleteSender, getSender, updateSender, type SenderInput } from '../../services/profileDetails'
import { BackerForm } from './BackersCard'
import { Card, ErrorText, Loaded, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

const EMPTY: SenderInput = { kind: 'church', name: '', contactName: '', phone: '', email: '' }

type BodyProps = CardProps & { sender: SenderInput | null; reload: () => void; editing: boolean; onClose: () => void }

function Sender({ userId, sender, reload, editing, onClose }: BodyProps) {
  const { t } = useTranslation('profile')
  const removal = useCardSave()
  const own = useAuth().userId === userId
  const done = () => {
    onClose()
    reload()
  }

  const hint = <p className="text-xs text-stone-500">{own ? t('sender.hint') : t('sender.hintOther')}</p>

  if (editing)
    return (
      <div className="space-y-4">
        {hint}
        <BackerForm
          plain
          label={t('sender.form')}
          initial={sender ?? EMPTY}
          write={(next) => (sender ? updateSender(userId, next) : addSender(userId, next))}
          onDone={done}
          onCancel={onClose}
          extra={
            sender && (
              <ConfirmButton
                label={t('sender.remove')}
                confirmLabel={t('backers.confirmRemove')}
                disabled={removal.saving}
                onConfirm={() =>
                  void removal.save({
                    write: async () => {
                      await deleteSender(userId)
                      done()
                    },
                  })
                }
              />
            )
          }
        />
        {removal.error && <ErrorText>{removal.error}</ErrorText>}
      </div>
    )

  return (
    <div className="space-y-4">
      {hint}
      {sender ? (
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-primary">{sender.name}</p>
          <p className="break-words text-[13px] text-stone-500">
            {[t(`backers.kinds.${sender.kind}`), sender.contactName, sender.phone, sender.email].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : (
        <p className="text-sm text-stone-500">{own ? t('sender.noneOwn') : t('sender.none')}</p>
      )}
    </div>
  )
}

/** Who sends the person: optional, one at most. It is not verified and never reaches the map. */
export default function SenderCard(props: CardProps) {
  const { t } = useTranslation('profile')
  const state = useLoad(getSender, props.userId)
  const [editing, setEditing] = useState(false)
  // The form needs what is there: no pencil until it is read.
  const editable = !props.readOnly && state.data !== undefined
  return (
    <Card title={t('sender.title')} editing={editing} onEdit={editable ? () => setEditing(true) : undefined}>
      <Loaded state={state}>
        {(sender) => <Sender {...props} sender={sender} reload={state.reload} editing={editing} onClose={() => setEditing(false)} />}
      </Loaded>
    </Card>
  )
}
