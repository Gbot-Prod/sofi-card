// Portfolio photos are picked up automatically from
// src/assets/portfolio/<category>/<file>. The folder name becomes the filter
// label, e.g. src/assets/portfolio/portraits/anna-01.jpg -> "Portraits".
const files = import.meta.glob<string>(
  '../assets/portfolio/*/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}',
  { eager: true, import: 'default' },
)

export type Photo = { src: string; category: string; alt: string }

const titleCase = (s: string) =>
  s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const photos: Photo[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, src]) => {
    const [folder, file] = path.split('/').slice(-2)
    const category = titleCase(folder)
    const name = file.replace(/\.[^.]+$/, '').replace(/[-_ ]?\d+$/, '')
    return { src, category, alt: `${category} photo${name ? `: ${titleCase(name)}` : ''} by Sophenema` }
  })

export const categories = [...new Set(photos.map((p) => p.category))]
