import { Hono } from 'hono'
import { z } from 'zod'
import { isVariant, variantKey } from '../lib/images.ts'
import { getObject, IMMUTABLE } from '../lib/storage.ts'

// Streams photo variants out of the private bucket. Keys never change for a
// given photo id, so browsers and the edge can cache them for a year.
export const imgRoutes = new Hono().get('/:id/:variant', async (c) => {
  const { id, variant } = c.req.param()
  if (!z.uuid().safeParse(id).success || !isVariant(variant)) return c.text('Not found', 404)
  const obj = await getObject(variantKey(id, variant))
  if (!obj) return c.text('Not found', 404)
  c.header('Content-Type', obj.contentType)
  c.header('Cache-Control', IMMUTABLE)
  if (obj.length) c.header('Content-Length', String(obj.length))
  return c.body(obj.body)
})
