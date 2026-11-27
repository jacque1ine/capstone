import { SOURCES } from '../robot/sources'
import { store } from '../state/store'
import { useScout } from '../state/useScout'

/**
 * Where the app's data comes from.
 *
 * On the Ready screen only. During a scan the source is fixed: swapping the
 * robot out from under a running incident would be its own hazard, and the
 * status cluster says which one is live the whole time anyway.
 */
export function SourcePicker() {
  const { source } = useScout()

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-caption font-semibold uppercase tracking-wider text-text-secondary">
        Data source
      </div>
      <div className="flex gap-gap">
        {SOURCES.map((option) => {
          const selected = option.id === source
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              className={`flex min-h-target w-64 flex-col gap-1 rounded-button border-2 px-4 py-3 text-left ${
                selected
                  ? 'border-robot-outline bg-floor-selected-bg text-floor-selected-text'
                  : 'border-divider bg-surface text-text'
              }`}
              onClick={() => store.setSource(option.id)}
            >
              <span className="text-label font-bold">{option.label}</span>
              <span
                className={`text-caption font-semibold ${
                  selected ? 'text-floor-selected-caption' : 'text-text-secondary'
                }`}
              >
                {option.detail}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
