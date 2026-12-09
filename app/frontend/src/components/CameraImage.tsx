import { CAMERA_ROTATION_DEG } from '../config'
import { sideways } from '../robot/cameraRotation'

/**
 * A camera picture turned upright, fitted inside its positioned parent.
 * Turned a quarter, the picture's width runs along the parent's height,
 * which is what the container units are for.
 */
export function CameraImage({
  src,
  alt,
  fit = 'contain',
  className = '',
}: {
  src: string
  alt: string
  fit?: 'contain' | 'cover'
  className?: string
}) {
  const quarter = sideways()
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ containerType: 'size' }}>
      <img
        src={src}
        alt={alt}
        className={`absolute left-1/2 top-1/2 max-w-none ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`}
        style={{
          width: quarter ? '100cqh' : '100cqw',
          height: quarter ? '100cqw' : '100cqh',
          transform: `translate(-50%, -50%) rotate(${CAMERA_ROTATION_DEG}deg)`,
        }}
      />
    </div>
  )
}
