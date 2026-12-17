/**
 * Host half: remembers the subagent model route chosen for each root Session and
 * applies it to every subagent Agent created below that root.
 *
 * The route is applied by appending a `model/selection` event to the child
 * Session before its first request, which outranks the options inherited from
 * the parent (`Model.current()` prefers a recorded selection).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const inject = ['agents', 'llm', 'subagents', 'webServer']
export const name = '@liuaaaddxiaoer/dsh-subagent-model'

const ROOT = '/api/subagent-model/'
const STATE_FILE = join(homedir(), '.dsh', 'subagent-model', 'routes.json')
const DEBUG_FILE = join(homedir(), '.dsh', 'subagent-model', 'debug.log')
const MARKER = 'x-dsh-subagent-model'
const CLIENT_MARKER = 'x-dsh-subagent-model-client'
const MAX_BODY = 64 * 1024
const PROXY_HEADER = /^(?:forwarded|via|x-real-ip|cf-connecting-ip|true-client-ip|x-forwarded(?:-.*)?)$/i

/** root Session id -> { provider, model, reasoningEffort? } */
const routes = new Map()

function loopback(address) {
  if (typeof address !== 'string') return false
  const ip = address.replace(/^::ffff:/i, '')
  return ip === '::1' || (isIP(ip) === 4 && ip.startsWith('127.'))
}

/** Loopback socket, same-origin, and a marker header this page's own script sets. */
function localRequest(req, origin) {
  const { headers, socket } = req
  if (headers[MARKER] !== '1') return false
  if (Object.keys(headers).some(key => PROXY_HEADER.test(key))) return false
  if (!loopback(socket?.remoteAddress) || !loopback(socket?.localAddress)) return false
  let bound
  try {
    bound = new URL(origin)
  } catch {
    return false
  }
  if (!loopback(bound.hostname.replace(/^\[|\]$/g, ''))) return false
  const host = headers.host
  const port = bound.port ? `:${bound.port}` : ''
  if (headers[CLIENT_MARKER] === 'desktop') {
    return host === bound.host && headers.origin === undefined && headers['sec-fetch-site'] === undefined &&
      typeof headers.cookie === 'string' && headers.cookie.trim() !== ''
  }
  return (host === bound.host || host === `localhost${port}`) &&
    headers.origin === `${bound.protocol}//${host}` && headers['sec-fetch-site'] === 'same-origin'
}

function reply(res, status, body) {
  if (res.destroyed || res.writableEnded) return
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Cache-Control': 'no-store, no-transform',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
  res.end(text)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('body too large')
    chunks.push(chunk)
  }
  if (!size) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid body')
  return parsed
}

function sessionIdOf(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null
}

/** Normalize an untrusted route value, or null when it means "follow the parent". */
function routeOf(value) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid route')
  const provider = value.provider
  const model = value.model
  const effort = value.reasoningEffort
  if (typeof provider !== 'string' || !provider || provider.length > 200) throw new Error('invalid provider')
  if (typeof model !== 'string' || !model || model.length > 200) throw new Error('invalid model')
  if (effort !== undefined && effort !== null && (typeof effort !== 'string' || !effort || effort.length > 200)) {
    throw new Error('invalid reasoning effort')
  }
  return effort ? { provider, model, reasoningEffort: effort } : { provider, model }
}

let loaded = null

function load() {
  loaded ??= readFile(STATE_FILE, 'utf8').then((text) => {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object') return
    for (const [key, value] of Object.entries(parsed)) {
      try {
        const route = routeOf(value)
        if (route) routes.set(key, route)
      } catch { /* Skip entries this version cannot use. */ }
    }
  }).catch(() => {})
  return loaded
}

let writing = Promise.resolve()

/** Append one diagnostic line; the file is truncated rather than growing without bound. */
function note(line) {
  const entry = `${new Date().toISOString()} ${line}\n`
  writing = writing.then(async () => {
    await mkdir(dirname(DEBUG_FILE), { recursive: true })
    const current = await readFile(DEBUG_FILE, 'utf8').catch(() => '')
    const text = current.length > 64 * 1024 ? entry : current + entry
    await writeFile(DEBUG_FILE, text, 'utf8')
  }).catch(() => {})
  return writing
}

function persist() {
  const snapshot = {}
  for (const [key, value] of routes) snapshot[key] = value
  const text = `${JSON.stringify(snapshot, null, 2)}\n`
  writing = writing.then(async () => {
    await mkdir(dirname(STATE_FILE), { recursive: true })
    await writeFile(STATE_FILE, text, 'utf8')
  }).catch(() => {})
  return writing
}

export function apply(ctx) {
  void load()

  /** The root of a child's subagent tree, or undefined when it cannot be resolved. */
  function rootIdOf(agent) {
    try {
      const root = ctx.subagents.rootOf(agent)
      if (root?.id) return String(root.id)
    } catch (error) {
      note(`rootOf failed for ${agent?.id}: ${String(error?.message ?? error)}`)
    }
    try {
      let session = agent?.session
      let last = null
      for (let hop = 0; hop < 8 && session?.header; hop += 1) {
        const parent = session.header.parentSession
        if (!parent) break
        const live = ctx.agents.get(parent)
        if (!live) break
        last = live
        session = live.session
      }
      return last?.id ? String(last.id) : null
    } catch (error) {
      note(`walk failed for ${agent?.id}: ${String(error?.message ?? error)}`)
      return null
    }
  }

  /** Whether the live LLM registry can still route this exact provider and model. */
  async function routable(route) {
    try {
      if (!ctx.llm.listProviders().some(provider => provider.id === route.provider)) return false
      const models = await ctx.llm.listModels(route.provider)
      return models.some(model => model.id === route.model)
    } catch (error) {
      note(`routable check failed for ${route.provider}/${route.model}: ${String(error?.message ?? error)}`)
      return false
    }
  }

  ctx.on('agent/created', async ({ agent }) => {
    try {
      if (agent?.session?.header?.origin !== 'subagent') return
      if (!agent.model || typeof agent.model.select !== 'function') return
      await load()
      const rootId = rootIdOf(agent)
      if (!rootId) { note(`no root for ${agent.id}`); return }
      const route = routes.get(rootId)
      if (!route) { note(`no route for root ${rootId}`); return }
      if (!await routable(route)) {
        note(`route not routable: ${route.provider}/${route.model} for ${agent.id}; following the parent instead`)
        return
      }
      agent.model.select(route)
      note(`applied ${route.provider}/${route.model}${route.reasoningEffort ? ` · ${route.reasoningEffort}` : ''} to ${agent.id}`)
    } catch (error) {
      note(`skipped: ${String(error?.message ?? error)}`)
      ctx.logger?.warn?.(`subagent model route was not applied: ${String(error?.message ?? error)}`)
    }
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROOT}state`,
    async handler(req, res, peer) {
      if (req.method !== 'POST') return reply(res, 405, { code: 'method', message: 'POST required' })
      if (!localRequest(req, ctx.webServer.getOrigin())) {
        note(`state rejected: headers=${JSON.stringify(Object.keys(req.headers))} host=${req.headers.host} origin=${req.headers.origin} site=${req.headers['sec-fetch-site']} marker=${req.headers[CLIENT_MARKER]}`)
        return reply(res, 403, { code: 'forbidden', message: 'Local same-origin request required' })
      }
      if (!peer) {
        note('refused: the web server admitted no Peer')
        return reply(res, 401, { code: 'unauthorized', message: 'Owner session required' })
      }
      let body
      try {
        body = await readBody(req)
      } catch {
        return reply(res, 400, { code: 'body', message: 'Invalid request body' })
      }
      const sessionId = sessionIdOf(body.sessionId)
      if (!sessionId) return reply(res, 400, { code: 'session', message: 'sessionId required' })
      await load()
      reply(res, 200, { route: routes.get(sessionId) ?? null })
    },
  }), 'subagent-model: state route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROOT}log`,
    async handler(req, res, peer) {
      if (req.method !== 'POST') return reply(res, 405, { code: 'method', message: 'POST required' })
      if (!localRequest(req, ctx.webServer.getOrigin())) {
        return reply(res, 403, { code: 'forbidden', message: 'Local same-origin request required' })
      }
      if (!peer) {
        note('refused: the web server admitted no Peer')
        return reply(res, 401, { code: 'unauthorized', message: 'Owner session required' })
      }
      let body
      try {
        body = await readBody(req)
      } catch {
        return reply(res, 400, { code: 'body', message: 'Invalid request body' })
      }
      const line = typeof body.line === 'string' ? body.line.slice(0, 2000) : ''
      if (line) note(`client: ${line}`)
      reply(res, 200, { ok: true })
    },
  }), 'subagent-model: client log')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROOT}route`,
    async handler(req, res, peer) {
      if (req.method !== 'POST') return reply(res, 405, { code: 'method', message: 'POST required' })
      if (!localRequest(req, ctx.webServer.getOrigin())) {
        note(`route rejected: headers=${JSON.stringify(Object.keys(req.headers))} host=${req.headers.host} origin=${req.headers.origin} site=${req.headers['sec-fetch-site']} marker=${req.headers[CLIENT_MARKER]}`)
        return reply(res, 403, { code: 'forbidden', message: 'Local same-origin request required' })
      }
      if (!peer) {
        note('refused: the web server admitted no Peer')
        return reply(res, 401, { code: 'unauthorized', message: 'Owner session required' })
      }
      let body
      try {
        body = await readBody(req)
      } catch {
        return reply(res, 400, { code: 'body', message: 'Invalid request body' })
      }
      const sessionId = sessionIdOf(body.sessionId)
      if (!sessionId) return reply(res, 400, { code: 'session', message: 'sessionId required' })
      let route
      try {
        route = routeOf(body.route)
      } catch (error) {
        return reply(res, 400, { code: 'route', message: String(error?.message ?? 'invalid route') })
      }
      await load()
      if (route) routes.set(sessionId, route)
      else routes.delete(sessionId)
      await persist()
      reply(res, 200, { route: route ?? null })
    },
  }), 'subagent-model: set route')
}
