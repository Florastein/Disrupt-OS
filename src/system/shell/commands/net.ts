import { basename, writeFile } from '../../fs'
import { A, paint } from '../ansi'
import type { Command } from '../types'

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const ping: Command = {
  name: 'ping',
  usage: 'ping [-c count] host',
  description: 'Probe a simulated network host',
  group: 'Network',
  run: async (ctx) => {
    let count = 4
    const args = [...ctx.args]
    const flagIndex = args.indexOf('-c')
    if (flagIndex !== -1) {
      count = Math.min(10, Math.max(1, Number(args[flagIndex + 1]) || 4))
      args.splice(flagIndex, 2)
    }
    const host = args[0]
    if (!host) return { stderr: 'ping: usage: ping [-c count] host\n', code: 1 }
    const known = ['lumen.local', 'localhost', 'host.lumen', 'lumen']
    const address = host === 'localhost' ? '127.0.0.1' : host === 'lumen' || host === 'lumen.local' ? '10.42.0.2' : host.startsWith('10.') ? host : '10.42.0.1'
    const lines = [`PING ${host} (${address}) 56(84) bytes of data.`]
    let received = 0
    for (let i = 0; i < count; i++) {
      await delay(90)
      const ok = known.includes(host) || host.startsWith('10.') || i < count - 1
      if (!ok) continue
      received++
      const time = (0.18 + Math.random() * 0.6).toFixed(2)
      lines.push(`64 bytes from ${address}: icmp_seq=${i + 1} ttl=64 time=${time} ms`)
    }
    lines.push('')
    const loss = Math.round(((count - received) / count) * 100)
    lines.push(`--- ${host} ping statistics ---`)
    lines.push(`${count} packets transmitted, ${received} received, ${loss}% packet loss, time ${count * 90 + 4}ms`)
    if (received) {
      lines.push(`rtt min/avg/max/mdev = 0.180/0.412/0.820/0.132 ms`)
      lines.push('')
      lines.push(paint('note: network is simulated inside the workspace sandbox', A.gray))
    }
    return { stdout: lines.join('\n') + '\n', code: received ? 0 : 1 }
  },
}

const curl: Command = {
  name: 'curl',
  usage: 'curl [-sI] url',
  description: 'Fetch a simulated HTTP resource',
  group: 'Network',
  run: async (ctx) => {
    const head = ctx.args.includes('-I')
    const silent = ctx.args.includes('-s')
    const url = ctx.args.find((a) => !a.startsWith('-'))
    if (!url) return { stderr: 'curl: try \'curl lumen.local\'\n', code: 1 }
    const full = url.startsWith('http') ? url : `https://${url}`
    await delay(70)
    const parsed = (() => {
      try {
        return new URL(full)
      } catch {
        return null
      }
    })()
    if (!parsed) return { stderr: `curl: (3) URL rejected: Malformed input\n`, code: 3 }
    if (parsed.hostname === 'lumen.local' || parsed.hostname === 'lumen') {
      const path = parsed.pathname
      if (path === '/health') {
        return { stdout: `${JSON.stringify({ status: 'ok', runtime: 'lumen-wasm/1.4', workspace: ctx.host.workspace, collab: true })}\n` }
      }
      if (path === '/docs') {
        return { stdout: '# Disrupt local docs\n\n- /health → runtime status\n- /api/workspaces → connected rooms\n- /api/notes → shared document metadata\n' }
      }
      if (path === '/api/workspaces') {
        return { stdout: JSON.stringify({ workspaces: [1, 2, 3], sync: 'yjs-websocket', sandbox: true }) + '\n' }
      }
      return { stdout: '<!doctype html>\n<title>Disrupt local</title>\n<h1>It works.</h1>\n<p>Served from the workspace sandbox at 10.42.0.2.</p>\n' }
    }
    if (head) {
      return {
        stdout: `HTTP/2 200\ncontent-type: text/html; charset=utf-8\nserver: lumen-edge\nx-sandbox: virtual\n\n`,
      }
    }
    if (silent) return { stdout: '' }
    return {
      stdout: paint(`HTTP request simulated: ${full}\n`, A.gray) +
        paint('Network egress is disabled in this workspace. Try curl lumen.local instead.\n', A.gray),
      code: 0,
    }
  },
}

const wget: Command = {
  name: 'wget',
  usage: 'wget url [-O file]',
  description: 'Download a simulated resource into the workspace',
  group: 'Network',
  run: async (ctx) => {
    const url = ctx.args.find((a) => !a.startsWith('-') && a !== 'url')
    if (!url) return { stderr: 'wget: missing URL\n', code: 1 }
    const outputIndex = ctx.args.indexOf('-O')
    const targetName = outputIndex !== -1 ? ctx.args[outputIndex + 1] : basename(url.split('?')[0]) || 'index.html'
    const target = ctx.resolve(targetName)
    await delay(120)
    const content = `<!-- downloaded by wget from ${url} inside Disrupt sandbox -->\n<!doctype html>\n<title>Saved page</title>\n<h1>Snapshot of ${url}</h1>\n<p>Network access is simulated; this file lives only in workspace ${ctx.host.workspace}.</p>\n`
    ctx.updateFs((root) => writeFile(root, target, content, 'text/html'))
    return {
      stdout: `--  ${new Date().toISOString()}--  ${url}\nResolving host… 10.42.0.1\nConnecting to host|10.42.0.1|:443… connected.\nHTTP request sent, awaiting response… 200 OK\nLength: ${content.length} [text/html]\nSaving to: '${targetName}'\n\n'${targetName}' saved [${content.length}/${content.length}]\n`,
    }
  },
}

const ssh: Command = {
  name: 'ssh',
  usage: 'ssh [user@]host',
  description: 'Attempt a simulated SSH connection',
  group: 'Network',
  run: async (ctx) => {
    const target = ctx.args[0]
    if (!target) return { stderr: 'usage: ssh [user@]host\n', code: 1 }
    await delay(160)
    return {
      stdout: paint(`ssh: connect to host ${target.split('@').pop()} port 22: Connection refused\n`, A.red) +
        paint('Sandbox egress is disabled. Use the in-browser Terminal instead.\n', A.gray),
      code: 255,
    }
  },
}

const ip: Command = {
  name: 'ip',
  usage: 'ip [addr|route]',
  description: 'Show simulated network interfaces',
  group: 'Network',
  run: (ctx) => {
    const sub = ctx.args[0] ?? 'addr'
    if (sub === 'route') {
      return {
        stdout: [
          'default via 10.42.0.1 dev eth0 proto dhcp metric 100',
          '10.42.0.0/24 dev eth0 proto kernel scope link src 10.42.0.2',
          '',
        ].join('\n'),
      }
    }
    return {
      stdout: [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000',
        '    inet 127.0.0.1/8 scope host lo',
        '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000',
        '    link/ether 02:42:0a:2a:00:02 brd ff:ff:ff:ff:ff:ff',
        '    inet 10.42.0.2/24 brd 10.42.0.255 scope global dynamic eth0',
        '',
        paint('All interfaces are virtual and scoped to this container.', A.gray),
        '',
      ].join('\n'),
    }
  },
}

const ss: Command = {
  name: 'ss',
  usage: 'ss [-tulpn]',
  description: 'List simulated listening sockets',
  group: 'Network',
  run: () => ({
    stdout: [
      paint('Netid State  Local Address:Port   Peer Address:Port  Process', A.bold),
      'tcp   LISTEN 0.0.0.0:3000        0.0.0.0:*          users:(("lumen-compositor",pid=401))',
      'tcp   LISTEN 0.0.0.0:1234        0.0.0.0:*          users:(("collab-transport",pid=512))',
      'tcp   LISTEN 127.0.0.1:5432      0.0.0.0:*          users:(("postgres",pid=0))',
      'udp   UNCONN 0.0.0.0:68          0.0.0.0:*          users:(("dhclient",pid=188))',
      '',
    ].join('\n'),
  }),
}

const dns: Command = {
  name: 'nslookup',
  usage: 'nslookup domain',
  description: 'Resolve a simulated DNS name',
  group: 'Network',
  run: (ctx) => {
    const domain = ctx.args[0] ?? 'lumen.local'
    const address = domain === 'lumen.local' || domain === 'lumen' ? '10.42.0.2' : '10.42.0.1'
    return {
      stdout: [
        `Server:\t\t10.42.0.1`,
        `Address:\t10.42.0.1#53`,
        '',
        `Name:\t${domain}`,
        `Address: ${address}`,
        '',
      ].join('\n'),
    }
  },
}

const traceroute: Command = {
  name: 'traceroute',
  usage: 'traceroute host',
  description: 'Trace a simulated network path',
  group: 'Network',
  run: () => ({
    stdout: [
      'traceroute to host.lumen (10.42.0.1), 30 hops max, 60 byte packets',
      ' 1  gateway.lumen (10.42.0.1)  0.214 ms  0.188 ms  0.171 ms',
      ' 2  edge.sandbox (10.42.0.254)  0.402 ms  0.388 ms  0.361 ms',
      '',
      paint('2 hops · sandbox network only', A.gray),
      '',
    ].join('\n'),
  }),
}

export const netCommands: Command[] = [ping, curl, wget, ssh, ip, ss, dns, traceroute]
