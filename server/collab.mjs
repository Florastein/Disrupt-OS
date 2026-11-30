import http from 'node:http'
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.COLLAB_PORT || 1234)
const HOST = process.env.COLLAB_HOST || '127.0.0.1'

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
      service: 'disrupt-collab',
      status: 'ok',
      rooms: activeRooms.size,
      clients: wss.clients.size,
      uptime: Math.round(process.uptime()),
    }),
  )
})

const wss = new WebSocketServer({ server })
const activeRooms = new Map()

wss.on('connection', (conn, req) => {
  const roomPath = (req.url || '/').split('?')[0]
  if (!/^\/lumen-[a-zA-Z0-9-]{16,80}$/.test(roomPath)) {
    conn.close(1008, 'Invalid room link')
    return
  }
  const room = roomPath.slice(1)
  activeRooms.set(room, (activeRooms.get(room) || 0) + 1)
  console.log('[collab] client connected to a private room')
  conn.on('close', () => {
    const remaining = (activeRooms.get(room) || 1) - 1
    if (remaining <= 0) activeRooms.delete(room)
    else activeRooms.set(room, remaining)
    console.log('[collab] client disconnected from a private room')
  })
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

server.listen(PORT, HOST, () => {
  console.log(`[collab] Disrupt collaboration server listening on ws://${HOST}:${PORT}`)
  if (HOST === '127.0.0.1' || HOST === 'localhost') {
    console.log('[collab] Set COLLAB_HOST=0.0.0.0 to allow LAN connections.')
  }
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    clearInterval(heartbeat)
    wss.close()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 500)
  })
}
