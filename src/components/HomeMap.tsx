import L from 'leaflet'
import 'leaflet-gesture-handling'
import 'leaflet-gesture-handling/dist/leaflet-gesture-handling.css'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'
import { useTranslation } from 'react-i18next'
import { usePins } from '../hooks/usePins'
import { markerIcon } from './pinIcons'

/**
 * The map as the home page shows it: the published pins, nothing to edit, no location asked and the saved
 * view of the real map left alone. A pin opens on the real map.
 */
export default function HomeMap() {
  const { t } = useTranslation('map')
  const { pins, error } = usePins()
  return (
    <div className="relative h-full w-full">
      <MapContainer
        // Touch only (tablets that call themselves desktops included): one finger scrolls the page, two move the map.
        {...{ gestureHandling: L.Browser.mobile || !!window.matchMedia?.('(pointer: coarse)').matches, gestureHandlingOptions: { text: { touch: t('gesture.touch'), scroll: t('gesture.scroll'), scrollMac: t('gesture.scroll') } } }}
        center={[20, 0]}
        zoom={3}
        minZoom={3}
        maxZoom={14}
        maxBounds={[
          [-85, -180],
          [85, 180],
        ]}
        maxBoundsViscosity={1}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            position={[pin.lat, pin.lng]}
            icon={markerIcon(pin)}
            title={pin.title}
            eventHandlers={{
              click: () => {
                window.location.hash = `#/mapa?pin=${encodeURIComponent(pin.id)}`
              },
            }}
          />
        ))}
      </MapContainer>
      {error && (
        <p role="alert" className="absolute bottom-8 left-1/2 z-[1000] -translate-x-1/2 rounded-md bg-white/95 px-3 py-1.5 text-sm text-gray-700 shadow">
          {error}
        </p>
      )}
    </div>
  )
}
