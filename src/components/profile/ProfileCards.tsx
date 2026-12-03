import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { can, canAnywhere } from '../../services/permissions'
import { verifiable } from '../../services/verifications'
import { canEditProfile, getContentDates, type ContentDates, type Subject } from '../../services/profileDetails'
import { getProfileReview, type ProfileReview } from '../../services/profileReview'
import BackersCard from './BackersCard'
import ChangesCard from './ChangesCard'
import LocationCard from './LocationCard'
import SenderCard from './SenderCard'
import SkillsCard from './SkillsCard'
import TestimonyCard from './TestimonyCard'
import TrainingsCard from './TrainingsCard'
import { Loaded } from './ui'
import VerificationCard from './VerificationCard'

/** For who does not verify: there is nothing to read. */
const noDates = async (): Promise<ContentDates | null> => null
const noReview = async (): Promise<ProfileReview | null> => null

const isVerifiable = async (userId: string) => (await verifiable([userId])).includes(userId)
const never = async () => false

function Sheet({ userId, viewOnly, onStale }: { userId: string; viewOnly: boolean; onStale: () => void }) {
  const { t } = useTranslation('profile')
  const auth = useAuth()
  // Nobody verifies themselves. In zones, only the database knows whether this sheet is in one.
  const everywhere = !viewOnly && can(auth, 'profiles.verify')
  const asksZone = !viewOnly && !everywhere && canAnywhere(auth, 'profiles.verify') && userId !== auth.userId
  const inZone = useLoad(asksZone ? isVerifiable : never, userId)
  const verifies = (everywhere && userId !== auth.userId) || (asksZone && inZone.data === true)
  const access = useLoad(viewOnly ? never : canEditProfile, userId)
  // Read before the cards read the content, so a change in between is refused when verifying.
  const dates = useLoad<ContentDates | null>(verifies ? getContentDates : noDates, userId)
  /** The dates after the viewer's own saves. */
  const [own, setOwn] = useState<Partial<ContentDates>>({})
  const [version, setVersion] = useState(0)
  const reread = () => setVersion((v) => v + 1)
  const review = useLoad<ProfileReview | null>(verifies ? getProfileReview : noReview, userId, version)
  const pending = review.data?.pending

  function saved(subject: Subject, contentChanged: boolean) {
    reread()
    if (!verifies || !contentChanged) return
    getContentDates(userId).then(
      (now) => setOwn((before) => ({ ...before, [subject]: now[subject] })),
      () => {}, // the old date stays: verifying then reloads everything
    )
  }

  return (
    <div className="@container max-w-6xl space-y-4">
      <Loaded state={access}>
        {(canEdit) => (
          <Loaded state={dates}>
            {(read) => {
              const props = { userId, readOnly: !canEdit }
              return (
                <>
                  {!canEdit && !viewOnly && <p className="text-sm text-stone-500">{t('readOnly')}</p>}
                  {review.error && <Loaded state={review}>{() => null}</Loaded>}
                  {review.data && <ChangesCard review={review.data} />}
                  {/* Columns follow the room there is: the sheet also sits beside the admin menu. */}
                  <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <div className="min-w-0 space-y-4">
                      <TestimonyCard {...props} pending={pending?.testimony} onSaved={(changed) => saved('testimony', changed)} />
                      <SkillsCard {...props} pending={pending?.spiritual_skills} onSaved={(changed) => saved('spiritual_skills', changed)} />
                      <TrainingsCard {...props} />
                      <SenderCard {...props} />
                      <BackersCard {...props} />
                    </div>
                    {/* On one column the status closes the sheet, as the place to verify from. */}
                    <div className="flex min-w-0 flex-col gap-4">
                      {/* In a sheet just to be read, the testimony card already says where they are from. */}
                      {!viewOnly && (
                        <div className="@4xl:order-2">
                          <LocationCard {...props} version={version} />
                        </div>
                      )}
                      <div className="@4xl:order-1">
                        <VerificationCard
                          userId={userId}
                          version={version}
                          review={read ? { seen: { ...read, ...own }, onDone: reread, onStale } : undefined}
                        />
                      </div>
                    </div>
                  </div>
                </>
              )
            }}
          </Loaded>
        )}
      </Loaded>
    </div>
  )
}

/**
 * A user's whole profile, one card per block, each saving on its own. Read only for who may not edit it;
 * validators also get the verification buttons. `viewOnly` shows it just to be read, whatever the viewer may do.
 */
export default function ProfileCards({ userId, viewOnly = false }: { userId: string; viewOnly?: boolean }) {
  const [round, setRound] = useState(0)
  return <Sheet key={`${userId} ${round}`} userId={userId} viewOnly={viewOnly} onStale={() => setRound((r) => r + 1)} />
}
