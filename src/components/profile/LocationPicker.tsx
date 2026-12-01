import type { LatLngTuple } from 'leaflet'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import { useGeolocation } from '../../hooks/useGeolocation'
import LocateControl from '../LocateControl'
import { pinIcon } from '../pinIcons'

const LOCATED_ZOOM = 13

interface Props {
  /** The chosen place, if any: the map opens on it. */
  position: LatLngTuple | null
  onPick: (position: LatLngTuple) => void
  disabled?: boolean
}

function ClickHandler({ onPick }: Pick<Props, 'onPick'>) {
  useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng.wrap()
      onPick([lat, lng])
    },
  })
  return null
}

/** A small map to choose one's own place: by clicking it, or from the device's location. */
export default function LocationPicker({ position, onPick, disabled = false }: Props) {
  // The permission is asked only when the button is used.
  const { status, locate } = useGeolocation({ auto: false })
  return (
    <div className="isolate h-72 overflow-hidden rounded-xl ring-1 ring-black/10">
      <MapContainer
        center={position ?? [20, 0]}
        zoom={position ? LOCATED_ZOOM : 2}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {!disabled && <ClickHandler onPick={onPick} />}
        <LocateControl
          zoom={LOCATED_ZOOM}
          disabled={disabled || status === 'unsupported'}
          onLocate={async () => {
            const found = await locate()
            if (found) onPick(found)
            return found
          }}
        />
        {position && <Marker position={position} icon={pinIcon} interactive={false} keyboard={false} />}
      </MapContainer>
    </div>
  )
}
