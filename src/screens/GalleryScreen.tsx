import { useState } from 'react'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel, PanelSubtitle, PanelTitle } from '../components/FloatingPanel'
import { FloorButton, FollowChip, RailButton, RailLabel } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Icon, type IconName } from '../components/Icon'
import { Joystick } from '../components/Joystick'
import { StatusCluster, StatusPill } from '../components/StatusPill'
import { Legend, TempReadout } from './parts'
import { fakeMapFor } from '../robot/fakeMap'
import { touch } from '../styles/tokens'

/**
 * Every component in every state, on one page.
 *
 * This is for checking the parts against docs/design/screens/03-visual-language.png
 * and for glove testing: a firefighter can try every control here without a
 * scan running. Open it at ?gallery.
 *
 * It is not part of the app: App only routes here when the query string asks.
 */
export function GalleryScreen() {
  const [floor, setFloor] = useState('1')
  const [following, setFollowing] = useState(true)
  const [speed, setSpeed] = useState<'slow' | 'fast'>('slow')
  const [lastCommand, setLastCommand] = useState('released')

  return (
    <div className="absolute inset-0 overflow-y-auto bg-map-background px-10 pb-20 pt-8">
      <header>
        <h1 className="m-0 mb-1.5 text-[34px] font-bold">SCOUT components</h1>
        <p className="m-0 mb-2 text-label font-semibold text-text-secondary">
          Every component in every state. Minimum target {touch.minTarget} pt, critical{' '}
          {touch.criticalTarget} pt. Check against docs/design/screens/03-visual-language.png.
        </p>
      </header>

      <Section title="Buttons" note="One job per colour. Disabled always carries a reason.">
        <Button variant="primary" size="xl" icon="mapping" label="START SCAN" />
        <Button variant="primary" size="xl" icon="drive" label="Drive" sublabel="Manual control" />
        <Button variant="stop" size="xl" icon="stop" label="STOP" />
        <Button variant="home" size="lg" icon="home" label="Return Home" />
        <Button variant="secondary" size="md" icon="back" label="Map" />
        <Button variant="secondary" size="sm" label="Start new scan" sublabel="Clears the map" />
        <Button variant="primary" size="xl" icon="drive" label="Drive" disabled disabledReason="No signal" />
        <Button variant="home" size="lg" icon="home" label="Return Home" disabled disabledReason="Save Home first" />
      </Section>

      <Section title="Status pills" note="Every tone carries a word, never colour alone.">
        <StatusCluster>
          <StatusPill icon="mapping" label="Mapping" value="Mapping" tone="ok" />
          <StatusPill icon="signal" label="Signal" value="Strong" tone="ok" />
          <StatusPill icon="battery" label="Robot battery" value="78%" />
          <StatusPill icon="thermal" label="Thermal battery" value="46%" />
        </StatusCluster>
        <StatusCluster>
          <StatusPill icon="warning" label="Signal" value="No signal" tone="bad" />
          <StatusPill icon="battery" label="Robot battery" value="18%" tone="warn" />
          <StatusPill icon="thermal" label="Thermal battery" value="12%" tone="warn" />
        </StatusCluster>
        <TempReadout temp={118} />
        <TempReadout temp={46} />
      </Section>

      <Section title="Floor rail" note="Selected, robot here, partial, none. Tap to change.">
        <div className="flex w-[var(--layout-rail)] flex-col items-center gap-gap border border-divider bg-surface px-2 py-3">
          <RailLabel>Floor</RailLabel>
          {['2', '1', 'B'].map((f) => (
            <FloorButton
              key={f}
              floor={f}
              coverage={f === '2' ? 'partial' : f === '1' ? 'mapped' : 'none'}
              selected={f === floor}
              robotHere={f === '1'}
              onPress={() => setFloor(f)}
            />
          ))}
          <FollowChip following={following} onPress={() => setFollowing((v) => !v)} />
          <RailButton icon="floors" label="Moved floors" />
        </div>
      </Section>

      <Section title="Choice tiles" note="Label and confirm are the same tap.">
        <div className="grid w-[min(760px,100%)] grid-cols-2 gap-gap">
          <ChoiceTile icon="home" label="Front door" />
          <ChoiceTile icon="home" label="Garage" />
          <ChoiceTile badge="2" label="Floor 2" sublabel="Already mapped" />
          <ChoiceTile badge="B" label="Basement" sublabel="Not mapped yet" />
        </div>
      </Section>

      <Section title="Hold to confirm" note="END SCAN. Let go early and nothing happens.">
        <HoldToConfirm label="END SCAN" onConfirm={() => undefined} />
      </Section>

      <Section title="Joystick" note={`Hold to drive, 10 Hz while held. Last: ${lastCommand}`}>
        <Joystick
          onCommand={(forward, turn) =>
            setLastCommand(`forward ${forward.toFixed(2)}, turn ${turn.toFixed(2)}`)
          }
          onRelease={() => setLastCommand('released')}
        />
        <Joystick disabled onCommand={() => undefined} onRelease={() => undefined} />
        <div className="speed-toggle" role="group" aria-label="Speed">
          {(['slow', 'fast'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`flex min-h-target min-w-[118px] flex-col items-center justify-center gap-0.5 rounded-chip text-label font-bold ${
                speed === s ? 'bg-floor-selected-bg text-floor-selected-text' : 'bg-surface text-text-secondary'
              }`}
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
            >
              {s === 'slow' ? 'Slow' : 'Fast'}
              <span className="text-caption font-semibold">{s === 'slow' ? '0.20 m/s' : '0.31 m/s'}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Panels and legend">
        <FloatingPanel>
          <PanelTitle>Scan · 2:14</PanelTitle>
          <PanelSubtitle>Started 2:14 PM</PanelSubtitle>
        </FloatingPanel>
        <FloatingPanel tone="alert">
          <PanelTitle>ROBOT SIGNAL LOST · 0:12</PanelTitle>
          <PanelSubtitle tone="alert">Robot stopped. Map frozen at last update.</PanelSubtitle>
        </FloatingPanel>
        <Legend />
      </Section>

      <Section title="Icons">
        {(
          [
            'robot',
            'home',
            'stop',
            'drive',
            'signal',
            'battery',
            'thermal',
            'mapping',
            'following',
            'warning',
            'back',
            'stairs',
            'floors',
          ] as IconName[]
        ).map((name) => (
          <span className="flex w-24 flex-col items-center gap-1.5 text-caption font-semibold text-text-secondary" key={name}>
            <Icon name={name} size={32} />
            {name}
          </span>
        ))}
      </Section>

      <Section title="Floor map" note="Live, frozen and empty.">
        <div className="relative h-60 w-[340px] overflow-hidden rounded-panel shadow-floating">
          <FloorMap map={fakeMapFor('1')} pose={{ x: 7.1, y: 5.2, theta: 0.1 }} home={{ floor: '1', x: 3.4, y: 0.4, label: 'Front door' }} compact />
        </div>
        <div className="relative h-60 w-[340px] overflow-hidden rounded-panel shadow-floating">
          <FloorMap map={fakeMapFor('1')} pose={{ x: 7.1, y: 5.2, theta: 0.1 }} home={null} state="frozen" compact />
        </div>
        <div className="relative h-60 w-[340px] overflow-hidden rounded-panel shadow-floating">
          <FloorMap map={null} pose={null} home={null} compact />
        </div>
      </Section>
    </div>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-7 border-t border-divider pt-5">
      <h2 className="m-0 text-title font-bold">{title}</h2>
      {note ? <p className="m-0 mt-1 text-caption font-semibold text-text-secondary">{note}</p> : null}
      <div className="mt-[18px] flex flex-wrap items-start gap-5">{children}</div>
    </section>
  )
}
