import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { HTTPException } from 'hono/http-exception'

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export const VARIANTS = { thumb: 480, md: 1280, lg: 2048 } as const
export type Variant = keyof typeof VARIANTS
export const isVariant = (v: string): v is Variant => v in VARIANTS

export const variantKey = (id: string, v: Variant) => `photos/${id}/${v}.webp`

const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'heif'])

export type Processed = {
  width: number
  height: number
  dominantColor: string
  sourceHash: string
  variants: Record<Variant, Buffer>
}

/**
 * Checks and converts an upload: auto-rotates, strips every bit of metadata
 * (including GPS) and writes three WebP sizes.
 */
export async function processImage(input: Buffer): Promise<Processed> {
  if (input.length > MAX_UPLOAD_BYTES) throw new HTTPException(413, { message: 'Photos must be under 25 MB.' })

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>
  try {
    meta = await sharp(input).metadata()
  } catch {
    throw new HTTPException(415, { message: "That file isn't a photo this site can read. Use JPEG, PNG or WebP." })
  }
  if (!meta.format || !ACCEPTED.has(meta.format))
    throw new HTTPException(415, { message: 'Use a JPEG, PNG, WebP or HEIC photo.' })

  // .rotate() applies the EXIF orientation. sharp writes no metadata unless asked, so EXIF/GPS is dropped.
  const base = sharp(input, { failOn: 'error' }).rotate()
  let rotated: { data: Buffer; info: { width: number; height: number } }
  try {
    rotated = await base.toBuffer({ resolveWithObject: true })
  } catch {
    // HEIC from phones needs a codec sharp's prebuilt binaries don't ship.
    throw new HTTPException(415, {
      message: "This photo format couldn't be read. On iPhone, set Camera › Formats to Most Compatible, or export as JPEG.",
    })
  }
  const { width, height } = rotated.info

  const variants = {} as Record<Variant, Buffer>
  for (const [name, w] of Object.entries(VARIANTS) as [Variant, number][]) {
    variants[name] = await sharp(rotated.data).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
  }

  const { dominant } = await sharp(rotated.data).stats()
  const hex = (n: number) => n.toString(16).padStart(2, '0')

  return {
    width,
    height,
    dominantColor: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`,
    sourceHash: createHash('sha256').update(input).digest('hex'),
    variants,
  }
}
