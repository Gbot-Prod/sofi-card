import type { ReactNode } from 'react'

// A small Markdown renderer for the terms: "## " headings, "- " bullets,
// paragraphs and **bold**. It builds React elements, never raw HTML, so
// stored text can't inject markup.

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={i} className="font-semibold text-plum">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  )
}

export default function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let para: string[] = []

  const flush = () => {
    if (para.length) {
      blocks.push(<p key={blocks.length} className="mt-4 text-muted">{inline(para.join(' '))}</p>)
      para = []
    }
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="mt-3 grid list-disc gap-2 pl-5 text-muted marker:text-rose">
          {list.map((item, i) => <li key={i}>{inline(item)}</li>)}
        </ul>,
      )
      list = []
    }
  }

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flush()
    } else if (line.startsWith('## ')) {
      flush()
      blocks.push(<h2 key={blocks.length} className="mt-10 text-xl font-semibold first:mt-0">{inline(line.slice(3))}</h2>)
    } else if (line.startsWith('- ')) {
      if (para.length) flush()
      list.push(line.slice(2))
    } else {
      if (list.length) flush()
      para.push(line)
    }
  }
  flush()

  return <>{blocks}</>
}
