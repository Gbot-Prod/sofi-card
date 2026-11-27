import { DeleteObjectsCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { HTTPException } from 'hono/http-exception'
import { env } from '../env.ts'

// The Railway bucket (any S3-compatible store). Buckets are private, so the
// server streams images out through /img/:id/:variant.

let client: S3Client | undefined

export const storageConfigured = () => Boolean(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY)

function s3() {
  if (!storageConfigured()) throw new HTTPException(503, { message: "Photo storage isn't set up yet." })
  client ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
  })
  return client
}

export const IMMUTABLE = 'public, max-age=31536000, immutable'

export async function putObject(key: string, body: Buffer, contentType: string) {
  await s3().send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType, CacheControl: IMMUTABLE }))
}

/** The object as a web stream, or null if it doesn't exist. */
export async function getObject(key: string) {
  try {
    const out = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
    if (!out.Body) return null
    return { body: out.Body.transformToWebStream(), contentType: out.ContentType ?? 'application/octet-stream', length: out.ContentLength }
  } catch (e) {
    const name = (e as { name?: string }).name
    if (name === 'NoSuchKey' || name === 'NotFound') return null
    throw e
  }
}

export async function deleteObjects(keys: string[]) {
  if (!keys.length) return
  await s3().send(new DeleteObjectsCommand({ Bucket: env.S3_BUCKET, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }))
}
