/**
 * The radar, behind one interface.
 *
 * Same idea as ThermalFeed: screens and components never learn where radar
 * data comes from. Today it comes from the Raspberry Pi the XM125 radar is
 * plugged into (PiRadarFeed, over HTTP). If the readings later travel through
 * rosbridge like everything else, that is a second implementation of this
 * interface and no screen changes.
 *
 * The radar has one antenna, so it knows how far away something is but not
 * which way: there is a distance here and deliberately no position. Units are
 * metres, radians and seconds; rates are per minute.
 */

/** A breathing or pulse rate read from the movement of someone's chest. */
export type RadarVital = {
  perMinute: number
  /** False when a rhythm was found but is too weak to trust. */
  reliable: boolean
}

/** Somebody the radar can see, because something at that distance is moving. */
export type RadarPerson = {
  /** Stays with this person while they stay in view. */
  id: number
  distance: number
  /** Moving people cannot have their breathing or pulse read. */
  moving: boolean
  /** How long they have held still, which is what the readings wait for. */
  stillFor: number
  /** Null until they have held still long enough for a reading. */
  breathing: RadarVital | null
  pulse: RadarVital | null
}

/** Something that reflects steadily and does not move: a wall, furniture. */
export type RadarStructure = {
  distance: number
  /** How strong the echo is, 0..1. */
  strength: number
}

export type RadarStatus = 'connecting' | 'live' | 'lost'

/** Whether the sensor itself is producing readings, as its computer reports. */
export type RadarSensor = 'ready' | 'warming-up' | 'not-answering'

export type RadarState = {
  status: RadarStatus
  sensor: RadarSensor
  /** True when the readings are made up by the radar computer, with no sensor. */
  simulated: boolean
  /** The nearest and farthest distance the radar is watching. */
  range: { near: number; far: number }
  /** How wide the radar's view is, edge to edge. */
  beamWidth: number
  /** How long someone must hold still before each reading appears. */
  settle: { breathing: number; pulse: number }
  /** Nearest first. */
  people: RadarPerson[]
  structures: RadarStructure[]
  /** When this app last heard from the feed, ms since the epoch, or null. */
  receivedAt: number | null
}

export interface RadarFeed {
  /** Where the feed comes from, for telling the crew what to check. */
  readonly source: string
  getState(): RadarState
  subscribe(listener: () => void): () => void
  connect(): void
  disconnect(): void
}
