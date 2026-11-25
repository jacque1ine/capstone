import { useState } from 'react'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorButton, FloorRail, FloorRailDivider, FollowChip, RailButton } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Icon, type IconName } from '../components/Icon'
import { Joystick } from '../components/Joystick'
import { StatusCluster, StatusPill } from '../components/StatusPill'
import { Legend, TempReadout } from './parts'
import { fakeMapFor } from '../robot/fakeMap'
import { touch } from '../styles/tokens'
import './GalleryScreen.css'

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
    <div className="gallery">
      <header className="gallery-head">
        <h1>SCOUT components</h1>
        <p>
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
        <FloorRail>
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
          <FloorRailDivider />
          <FollowChip following={following} onPress={() => setFollowing((v) => !v)} />
          <RailButton icon="floors" label="Moved floors" />
        </FloorRail>
      </Section>

      <Section title="Choice tiles" note="Label and confirm are the same tap.">
        <div className="gallery-grid">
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
              className={`speed-btn${speed === s ? ' speed-on' : ''}`}
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
            >
              {s === 'slow' ? 'Slow' : 'Fast'}
              <span>{s === 'slow' ? '0.20 m/s' : '0.31 m/s'}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Panels and legend">
        <FloatingPanel>
          <div className="panel-title">Scan · 2:14</div>
          <div className="panel-subtitle">Started 2:14 PM</div>
        </FloatingPanel>
        <FloatingPanel tone="alert">
          <div className="panel-title">ROBOT SIGNAL LOST · 0:12</div>
          <div className="panel-subtitle">Robot stopped. Map frozen at last update.</div>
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
          <span className="gallery-icon" key={name}>
            <Icon name={name} size={32} />
            {name}
          </span>
        ))}
      </Section>

      <Section title="Floor map" note="Live, frozen and empty.">
        <div className="gallery-map">
          <FloorMap map={fakeMapFor('1')} pose={{ x: 7.1, y: 5.2, theta: 0.1 }} home={{ floor: '1', x: 3.4, y: 0.4, label: 'Front door' }} compact />
        </div>
        <div className="gallery-map">
          <FloorMap map={fakeMapFor('1')} pose={{ x: 7.1, y: 5.2, theta: 0.1 }} home={null} state="frozen" compact />
        </div>
        <div className="gallery-map">
          <FloorMap map={null} pose={null} home={null} compact />
        </div>
      </Section>
    </div>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="gallery-section">
      <h2>{title}</h2>
      {note ? <p className="gallery-note">{note}</p> : null}
      <div className="gallery-row">{children}</div>
    </section>
  )
}
