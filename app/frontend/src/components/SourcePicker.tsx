import { SOURCES } from '../robot/sources'
import { store } from '../state/store'
import { useScout } from '../state/useScout'

/** Source selection is available before a scan starts. */
export function SourcePicker() {
  const { source } = useScout()

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <div className="text-caption font-semibold uppercase tracking-wider text-text-secondary">
        Data source
      </div>
      <div className="grid w-full grid-cols-2 gap-gap md:grid-cols-5">
        {SOURCES.map((option) => {
          const selected = option.id === source
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              className={`flex min-h-target min-w-0 flex-col gap-1 rounded-button border-2 px-3 py-2.5 text-left ${
                selected
                  ? 'border-robot-outline bg-floor-selected-bg text-floor-selected-text'
                  : 'border-divider bg-surface text-text'
              }`}
              onClick={() => store.setSource(option.id)}
            >
              <span className="text-label font-bold">{option.label}</span>
              <span
                className={`text-caption leading-snug font-semibold ${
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
