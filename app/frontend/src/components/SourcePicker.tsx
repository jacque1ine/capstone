import { SOURCES } from '../robot/sources'
import { store } from '../state/store'
import { useScout } from '../state/useScout'

/** Source selection is available before a scan starts. */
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
              className={`flex min-h-target w-52 flex-col gap-1 rounded-button border-2 px-4 py-3 text-left ${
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
