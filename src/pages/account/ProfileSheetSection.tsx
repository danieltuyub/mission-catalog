import ProfileCards from '../../components/profile/ProfileCards'
import { useAuth } from '../../hooks/useAuth'

/** "Mi ficha": the signed-in user's extended profile. */
export default function ProfileSheetSection() {
  const { userId } = useAuth()
  return userId ? <ProfileCards userId={userId} /> : null
}
