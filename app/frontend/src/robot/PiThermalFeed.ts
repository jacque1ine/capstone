import { PollingFeed } from './PollingFeed'
import type {
  ThermalCamera,
  ThermalFeed,
  ThermalHotspotKind,
  ThermalPictureKind,
  ThermalState,
} from './ThermalFeed'

type PiCamera = {
  serial: string
  resolution?: [number, number]
  min_c?: number
  max_c?: number
  center_c?: number
  calibration?: string
}

type PiAnalysis = {
  serial: string
  ambient_c: number
  person_like: number
  people_source: string
  people: { x: number; y: number; width: number; height: number; score: number }[]
  hotspots: {
    kind: ThermalHotspotKind
    new: boolean
    center: [number, number]
    area_fraction: number
    mean_c: number
    max_c: number
  }[]
  zones_c: number[][]
}

export class PiThermalFeed extends PollingFeed<ThermalState> implements ThermalFeed {
  constructor(baseUrl: string) {
    super(baseUrl, { status: 'connecting', cameras: [], receivedAt: null })
  }

  pictureUrl(serial: string, kind: ThermalPictureKind): string {
    return `${this.source}/cam/${encodeURIComponent(serial)}/${kind}.jpg`
  }

  protected async read(signal: AbortSignal): Promise<ThermalState> {
    const [cameras, analyses] = await Promise.all([
      this.getJson<PiCamera[]>('/api/cameras', signal),
      this.getJson<PiAnalysis[]>('/api/analysis', signal),
    ])
    return {
      status: 'live',
      cameras: cameras.flatMap((camera) => {
        const analysis = analyses.find((entry) => entry.serial === camera.serial)
        return analysis ? [toCamera(camera, analysis)] : []
      }),
      receivedAt: Date.now(),
    }
  }
}

function toCamera(camera: PiCamera, analysis: PiAnalysis): ThermalCamera {
  const [width, height] = camera.resolution ?? [1, 1]
  return {
    serial: camera.serial,
    roomTemp: analysis.ambient_c,
    minTemp: camera.min_c ?? analysis.ambient_c,
    maxTemp: camera.max_c ?? analysis.ambient_c,
    centreTemp: camera.center_c ?? analysis.ambient_c,
    calibrated: camera.calibration === 'shutter',
    people: analysis.people.map((p) => ({
      centre: { x: (p.x + p.width / 2) / width, y: (p.y + p.height / 2) / height },
      box: { x: p.x / width, y: p.y / height, w: p.width / width, h: p.height / height },
      confidence: p.score,
    })),
    peopleFromModel: analysis.people_source === 'model',
    warmBodies: analysis.person_like,
    hotspots: analysis.hotspots.map((h) => ({
      kind: h.kind,
      isNew: h.new,
      centre: { x: h.center[0], y: h.center[1] },
      areaFraction: h.area_fraction,
      meanTemp: h.mean_c,
      maxTemp: h.max_c,
    })),
    zones: analysis.zones_c,
  }
}
