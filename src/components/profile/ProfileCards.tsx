import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { canEditProfile } from '../../services/profileDetails'
import BackersCard from './BackersCard'
import OriginCard from './OriginCard'
import SkillsCard from './SkillsCard'
import TestimonyCard from './TestimonyCard'
import TrainingsCard from './TrainingsCard'
import { Loaded } from './ui'
import VerificationCard from './VerificationCard'

/** A user's whole profile, one card per block, each saving on its own. Read only for who may not edit it. */
export default function ProfileCards({ userId }: { userId: string }) {
  const { t } = useTranslation('profile')
  const access = useLoad(canEditProfile, userId)
  const [version, setVersion] = useState(0)
  const saved = () => setVersion((v) => v + 1)

  return (
    <div className="max-w-3xl space-y-4">
      <Loaded state={access}>
        {(canEdit) => {
          const props = { userId, readOnly: !canEdit }
          return (
            <>
              {!canEdit && <p className="text-sm text-stone-500">{t('readOnly')}</p>}
              <TestimonyCard {...props} onSaved={saved} />
              <OriginCard {...props} />
              <SkillsCard {...props} onSaved={saved} />
              <TrainingsCard {...props} />
              <BackersCard {...props} />
              <VerificationCard userId={userId} version={version} />
            </>
          )
        }}
      </Loaded>
    </div>
  )
}
