import http from 'node:http'
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.COLLAB_PORT || 1234)

let setupWSConnection = null
const candidates = [
  'y-websocket/bin/utils.js',
  'y-websocket/bin/utils.cjs',
  'y-websocket/bin/utils',
]
for (const specifier of candidates) {
  try {
    const mod = await import(specifier)
    setupWSConnection = mod.setupWSConnection ?? mod.default?.setupWSConnection ?? null
    if (setupWSConnection) break
  } catch {
    /* try next */
  }
}

if (!setupWSConnection) {
  console.error('[collab] Could not locate y-websocket server utilities. Is y-websocket installed?')
  process.exit(1)
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
  res.end(
    JSON.stringify({
      service: 'lumen-collab',
      status: 'ok',
      rooms: wss.clients.size,
      uptime: Math.round(process.uptime()),
    }),
  )
})

const wss = new WebSocketServer({ server })

wss.on('connection', (conn, req) => {
  const room = (req.url || '/').split('?')[0]
  console.log(`[collab] client connected ${room}`)
  conn.on('close', () => console.log(`[collab] client disconnected ${room}`))
  setupWSConnection(conn, req, { gc: true })
})

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    try {
      ws.ping()
    } catch {
      /* noop */
    }
  }
}, 30000)

wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.on('pong', () => {
    ws.isAlive = true
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[collab] Lumen collaboration server listening on ws://0.0.0.0:${PORT}`)
  console.log(`[collab] Share this workspace on your LAN — clients auto-detect the host.`)
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    clearInterval(heartbeat)
    wss.close()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 500)
  })
}
