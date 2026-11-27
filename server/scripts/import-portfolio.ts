// Imports photos from src/assets/portfolio/<category>/* into the bucket and
// database. Creates missing categories from the folder names, and skips files
// already imported (same SHA-256). Run with `npm run photos:import`.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { eq, max } from 'drizzle-orm'
import { db, sqlClient } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { storePhoto } from '../routes/admin/photos.ts'

const ROOT = 'src/assets/portfolio'
const IMAGE = /\.(jpe?g|png|webp|heic|heif)$/i
const titleCase = (s: string) => s.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

let added = 0
let skipped = 0

for (const dir of await readdir(ROOT, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue
  const slug = slugify(dir.name)
  let [cat] = await db.select().from(t.photoCategories).where(eq(t.photoCategories.slug, slug))
  if (!cat) {
    const [{ last }] = await db.select({ last: max(t.photoCategories.sort) }).from(t.photoCategories)
    ;[cat] = await db.insert(t.photoCategories).values({ slug, name: titleCase(dir.name), sort: (last ?? -1) + 1 }).returning()
    console.log(`+ category ${cat.name}`)
  }

  const files = (await readdir(join(ROOT, dir.name))).filter((f) => IMAGE.test(f)).sort()
  for (const file of files) {
    const name = file.replace(/\.[^.]+$/, '').replace(/[-_ ]?\d+$/, '')
    const alt = `${cat.name} photo${name ? `: ${titleCase(name)}` : ''} by Sophenema`
    try {
      const r = await storePhoto(await readFile(join(ROOT, dir.name, file)), cat.id, alt)
      if (r.duplicate) skipped++
      else {
        added++
        console.log(`  ${dir.name}/${file}`)
      }
    } catch (e) {
      console.error(`! ${dir.name}/${file}: ${e instanceof Error ? e.message : e}`)
    }
  }
}

console.log(`Imported ${added}, skipped ${skipped} already in the gallery.`)
await sqlClient.end()
