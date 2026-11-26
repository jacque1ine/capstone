import { Button } from './Button'
import { store } from '../state/store'

/**
 * STOP. Rendered once, by the app shell, not by any screen.
 *
 * Why it lives here and not on each screen: the hard rule is that STOP is in
 * the same place on every screen and works in 1 tap. A screen that forgets to
 * render it, or renders it somewhere else, breaks that quietly. There is one
 * STOP in the app, in one position, and a screen cannot move or remove it.
 *
 * It sits above the sheet scrim too, so a modal never covers or dims it: the
 * crew can stop the robot while a question is on screen.
 */
export function StopButton() {
  return (
    <div className="fixed left-screen-inset top-screen-inset z-100 w-[var(--layout-stop-width)] [&_button]:w-full [&_button]:justify-center">
      <Button variant="stop" size="xl" icon="stop" label="STOP" id="stop" onPress={() => store.stopRobot()} />
    </div>
  )
}
