import { z } from 'zod'
import { buildTool } from '../builder'

const webSearchSchema = z.object({
  query: z.string().min(1).describe('Search query'),
  maxResults: z.number().int().min(1).max(10).optional().describe('Max results, default 5'),
})

function parseDuckDuckGoLite(html: string, max: number) {
  const results: Array<{ title: string; snippet: string; url: string }> = []

  // DuckDuckGo Lite uses simple HTML table rows:
  // <a href="URL" class="result-link">TITLE</a>
  // <span class="result-snippet">SNIPPET</span>

  const linkRegex = /<a[^>]*href="([^"]*)"[^>]*class="[^"]*result-link[^"]*"[^>]*>([^<]*)<\/a>/gi
  const snippetRegex = /<span[^>]*class="[^"]*result-snippet[^"]*"[^>]*>([^<]*)<\/span>/gi

  let linkMatch: RegExpExecArray | null
  const links: Array<{ title: string; url: string }> = []
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const url = linkMatch[1]!
    const title = linkMatch[2]!.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    // Skip duckduckgo internal redirect links — extract real URL from /l/?uddg=...
    if (url.startsWith('/l/') || url.startsWith('//duckduckgo.com/l/')) {
      const realUrl = new URLSearchParams(url.includes('?') ? url.split('?')[1]! : '').get('uddg')
      links.push({ title, url: realUrl || url })
    } else if (url.startsWith('http')) {
      links.push({ title, url })
    }
    if (links.length >= max) break
  }

  let snippetMatch: RegExpExecArray | null
  const snippets: string[] = []
  while ((snippetMatch = snippetRegex.exec(html)) !== null) {
    snippets.push(snippetMatch[1]!.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'))
    if (snippets.length >= max) break
  }

  for (let i = 0; i < Math.min(links.length, snippets.length); i++) {
    results.push({ title: links[i]!.title, snippet: snippets[i]!, url: links[i]!.url })
  }

  return results
}

export const WebSearchTool = buildTool({
  name: 'WebSearch',
  description: 'Search the web using DuckDuckGo. Returns titles, snippets, and URLs for the given query.',
  parameters: {
    query: { type: 'string', description: 'Search query' },
    maxResults: { type: 'number', description: 'Max results (1-10), default 5' },
  },
  required: ['query'],
  inputSchema: webSearchSchema,
  readonly: true,
  allowedInPlanMode: true,

  async handler(input) {
    const q = encodeURIComponent(input.query)
    const max = input.maxResults ?? 5

    try {
      const resp = await fetch(`https://lite.duckduckgo.com/lite?q=${q}`, {
        headers: { 'User-Agent': 'TuDi/1.0' },
        signal: AbortSignal.timeout(15_000),
      })
      if (!resp.ok) return `Search failed: HTTP ${resp.status}`
      const html = await resp.text()
      const results = parseDuckDuckGoLite(html, max)
      if (results.length === 0) return 'No results found.'
      return results
        .map((r, i) => `${i + 1}. ${r.title}\n   ${r.snippet}\n   ${r.url}`)
        .join('\n\n')
    } catch (err: any) {
      return `Search error: ${err.message ?? String(err)}`
    }
  },
})
