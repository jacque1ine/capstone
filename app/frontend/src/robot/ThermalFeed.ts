/**
 * The thermal camera, behind one interface.
 *
 * Same idea as RobotLink: screens and components never learn where thermal
 * data comes from. Today it comes from the Raspberry Pi the FLIR ONE Pro is
 * plugged into (PiThermalFeed, over HTTP). If the frames later reach ROS 2 and
 * travel through rosbridge like everything else, that is a second
 * implementation of this interface and no screen changes.
 *
 * Temperatures are Celsius. Positions are fractions of the picture, 0..1 from
 * the top-left, so nothing here depends on the sensor's resolution.
 */

export type ThermalHotspotKind = 'person_like' | 'hot_object' | 'warm_area'

/** A patch of the picture warmer than the room. */
export type ThermalHotspot = {
  kind: ThermalHotspotKind
  /** False for things that were already there: lights, vents, screens. */
  isNew: boolean
  centre: { x: number; y: number }
  /** Share of the picture it covers, 0..1. */
  areaFraction: number
  meanTemp: number
  maxTemp: number
}

/** A person found by the detector model. */
export type ThermalPerson = {
  centre: { x: number; y: number }
  /** The box around them, fractions of the picture, where the feed gives one. */
  box?: { x: number; y: number; w: number; h: number }
  /** 0..1 */
  confidence: number
}

export type ThermalCamera = {
  /** The camera's serial number: its only stable name. */
  serial: string
  roomTemp: number
  minTemp: number
  maxTemp: number
  centreTemp: number
  /** False until the camera's first self-calibration, when readings run high. */
  calibrated: boolean
  people: ThermalPerson[]
  /** False when the detector model is missing and a simpler rule is standing in. */
  peopleFromModel: boolean
  /** New warm patches that look like a body, from the simpler rule. */
  warmBodies: number
  hotspots: ThermalHotspot[]
  /** Average temperature of each zone of the picture, rows top to bottom. */
  zones: number[][]
}

export type ThermalStatus = 'connecting' | 'live' | 'lost'

export type ThermalState = {
  status: ThermalStatus
  cameras: ThermalCamera[]
  /** When this app last heard from the feed, ms since the epoch, or null. */
  receivedAt: number | null
}

export type ThermalPictureKind = 'thermal' | 'visible'

export interface ThermalFeed {
  /** Where the feed comes from, for telling the crew what to check. */
  readonly source: string
  getState(): ThermalState
  subscribe(listener: () => void): () => void
  /** Address of the latest picture from one camera. */
  pictureUrl(serial: string, kind: ThermalPictureKind): string
  connect(): void
  disconnect(): void
}
