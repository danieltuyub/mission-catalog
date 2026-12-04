import MapView from '../components/MapView'

export default function MapPage() {
  return (
    // From `md`, the room left under the map is the height of the folded message bar.
    <div className="mx-auto pb-3 md:w-4/5 md:pb-11">
      <div className="h-[calc(100svh-7rem)] md:h-[calc(100svh-9rem)] min-h-[420px] overflow-hidden shadow ring-1 ring-black/5 md:rounded-2xl">
        <MapView />
      </div>
    </div>
  )
}
