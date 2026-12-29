import { OpenAPIHono } from '@hono/zod-openapi'
import { apiReference } from '@scalar/hono-api-reference'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { prettyJSON } from 'hono/pretty-json'
import { Home } from './pages/home'
import type { Routes } from '#common/types'
import type { HTTPException } from 'hono/http-exception'

export class App {
  private app: OpenAPIHono

  constructor(routes: Routes[]) {
    this.app = new OpenAPIHono()

    this.initializeGlobalMiddlewares()
    this.initializeRoutes(routes)
    this.initializeSwaggerUI()
    this.initializeRouteFallback()
    this.initializeErrorHandler()
  }

  private initializeRoutes(routes: Routes[]) {
    routes.forEach((route) => {
      route.initRoutes()
      this.app.route('/api', route.controller)
    })

    this.app.route('/', Home)
  }

  private initializeGlobalMiddlewares() {
    this.app.use(logger())
    this.app.use(prettyJSON())
    this.app.use(cors())
  }

  private initializeSwaggerUI() {
    this.app.doc31('/swagger', (c) => {
      const { protocol: urlProtocol, hostname, port } = new URL(c.req.url)
      const protocol = c.req.header('x-forwarded-proto') ? `${c.req.header('x-forwarded-proto')}:` : urlProtocol

      return {
        openapi: '3.1.0',

        info: {
          version: '1.0.0',
          title: 'JioSaavn API',
          description: `# Introduction 
        \nJioSaavn API, accessible at [saavn.dev](https://saavn.dev), is an unofficial API that allows users to download high-quality songs from [JioSaavn](https://jiosaavn.com). 
        It offers a fast, reliable, and easy-to-use API for developers. \n`
        },
        servers: [{ url: `${protocol}//${hostname}${port ? `:${port}` : ''}`, description: 'Current environment' }]
      }
    })

    this.app.get(
      '/docs',
      apiReference({
        pageTitle: 'JioSaavn API Documentation',
        theme: 'deepSpace',
        isEditable: false,
        layout: 'modern',
        darkMode: true,
        metaData: {
          applicationName: 'JioSaavn API',
          author: 'Sumit Kolhe',
          creator: 'Sumit Kolhe',
          publisher: 'Sumit Kolhe',
          robots: 'index, follow',
          description:
            'JioSaavn API is an unofficial wrapper written in TypeScript for jiosaavn.com providing programmatic access to a vast library of songs, albums, artists, playlists, and more.'
        },
        url: '/swagger'
      })
    )
  }

  private initializeRouteFallback() {
    this.app.notFound((ctx) => {
      return ctx.json({ success: false, message: 'route not found, check docs at https://saavn.dev/docs' }, 404)
    })
  }

  private initializeErrorHandler() {
    this.app.onError((err, ctx) => {
      const error = err as HTTPException
      return ctx.json({ success: false, message: error.message }, error.status || 500)
    })
  }

  public getApp() {
    // AUXIO_ADDON_ROUTES
    this.app.get("/manifest.json", (c: any) => {
  const origin = new URL(c.req.url).origin
  return c.json({
    id: "personal-saavn-addon",
    name: "Personal Saavn Addon",
    version: "1.0.0",
    searchUrl: `${origin}/search`,
    resolveUrl: `${origin}/resolve`,
    supportedSources: ["ytm", "spotify", "beatport", "amazon", "saavn"],
  })
})

    this.app.get("/search", async (c: any) => {
  const origin = new URL(c.req.url).origin
  const q = c.req.query("q") || ""
  const isrc = c.req.query("isrc") || ""
  const res = await this.app.request(`/api/search/songs?query=${encodeURIComponent(q)}&page=0&limit=15`)
  const raw: any = await res.json()
  const results = raw?.data?.results ?? []
  const items = results.map((song: any) => ({
    id: String(song.id ?? ""),
    title: String(song.name ?? ""),
    artist: (song.artists?.primary ?? []).map((a: any) => a.name).filter(Boolean).join(", "),
    album: String(song.album?.name ?? ""),
    durationMs: Number(song.duration) > 0 ? Number(song.duration) * 1000 : 200000,
    isrc,
    source: "saavn",
  }))
  return c.json({ items })
})

    this.app.get("/resolve", async (c: any) => {
      const id = (c.req.query("id") || c.req.query("remoteId") || "").trim()
      const q = (c.req.query("q") || c.req.query("title") || "").trim()
      const artist = (c.req.query("artist") || "").trim()
      let song: any = null
      if (id) {
        const res = await this.app.request(`/api/songs/${encodeURIComponent(id)}`)
        const raw: any = await res.json().catch(() => ({}))
        const d = raw?.data
        song = Array.isArray(d) ? d[0] : (d && typeof d === "object" && d.id ? d : null)
      }
      if (!song) {
        const query = `${q} ${artist}`.trim() || id
        const sres = await this.app.request(`/api/search/songs?query=${encodeURIComponent(query)}&page=0&limit=10`)
        const sraw: any = await sres.json().catch(() => ({}))
        const list: any[] = sraw?.data?.results ?? []
        song = (id ? list.find((x) => String(x?.id) === id) : null) ?? list[0] ?? null
      }
      const dl: any[] = song?.downloadUrl ?? []
      const picked =
        ["320kbps", "160kbps", "96kbps", "48kbps"]
          .map((qual) => dl.find((d) => String(d?.quality ?? "").toLowerCase().includes(qual) && (d?.url || d?.link)))
          .find(Boolean) ?? dl[dl.length - 1]
      const streamUrl = String(picked?.url ?? picked?.link ?? "")
      return c.json({
        id: String(song?.id ?? id),
        title: String(song?.name ?? q),
        artist: (song?.artists?.primary ?? []).map((a: any) => a.name).filter(Boolean).join(", ") || artist,
        album: String(song?.album?.name ?? ""),
        durationMs: Number(song?.duration) > 0 ? Number(song.duration) * 1000 : 200000,
        isrc: c.req.query("isrc") || "",
        source: "saavn",
        url: streamUrl,
        streamUrl,
      })
    })
    return this.app
  }
}


