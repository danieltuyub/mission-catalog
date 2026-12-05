import MapView from '../components/MapView'

export default function MapPage() {
  return (
    // From `md` the map reaches the bottom edge; `map-page` keeps its corner clear of the folded message bar.
    <div className="map-page mx-auto pb-3 md:w-4/5 md:pb-0">
      <div className="h-[calc(100svh-7rem)] md:h-[calc(100svh-6.25rem)] min-h-[420px] overflow-hidden shadow ring-1 ring-black/5 md:rounded-t-2xl">
        <MapView />
      </div>
    </div>
  )
}
