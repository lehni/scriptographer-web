// What an agent starts to work in an open Scriptographer document: a server
// of the Model Context Protocol that the page connects to, on this machine
// only. The page defines the tools; this passes on their list and their calls,
// so it doesn't change when the app gains a tool.
import { randomInt } from 'node:crypto'
import { Server } from '@modelcontextprotocol/server'
import { WebSocketServer } from 'ws'

export const defaultPort = 5198

// Without the letters and digits that read alike:
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
// How many wrong codes a code survives, against pages that guess:
const maxTries = 10
const wrongCode = 4001

const connection = {
  name: 'get_connection',
  description: (
    'Tells whether a Scriptographer document is connected, and how the ' +
    'person connects the one they have open. Its other tools are listed ' +
    'once it is.'
  ),
  inputSchema: { type: 'object', properties: {} }
}

export function createBridge({ port = defaultPort, version = '0.0.0' } = {}) {
  let code = createCode()
  let tries = 0
  // The page that is connected: its socket, origin and tools.
  let page = null
  let failure = null
  let nextId = 0
  // What the calls that wait for the page resolve with, by their ids:
  const calls = new Map()

  const server = new Server(
    { name: 'scriptographer', version },
    { capabilities: { tools: { listChanged: true } } }
  )

  function describe() {
    if (page) {
      return `Connected to the Scriptographer document open at ${page.origin}.`
    } else if (failure) {
      return `Unable to listen for Scriptographer: ${failure}.`
    } else {
      // A code that was guessed at too often is replaced by asking again:
      if (tries >= maxTries) {
        code = createCode()
        tries = 0
      }
      return (
        'No Scriptographer document is connected. Ask the person to choose ' +
        `"Connect Agent…" in Scriptographer's menu, and to enter the code ${
          code
        } there.`
      )
    }
  }

  function disconnect() {
    page = null
    for (const resolve of calls.values()) {
      resolve(createResult('Scriptographer disconnected.', true))
    }
    calls.clear()
    server.sendToolListChanged()
  }

  server.setRequestHandler('tools/list', () => ({
    tools: [connection, ...(page?.tools ?? [])]
  }))

  server.setRequestHandler('tools/call', ({ params }) => {
    if (params.name === connection.name) {
      return createResult(describe())
    } else if (page) {
      const id = nextId++
      page.socket.send(
        JSON.stringify({
          type: 'call',
          id,
          name: params.name,
          arguments: params.arguments ?? {}
        })
      )
      return new Promise(resolve => calls.set(id, resolve))
    } else {
      return createResult(describe(), true)
    }
  })

  const sockets = new WebSocketServer({ host: '127.0.0.1', port })

  sockets.on('error', error => (failure = error.message))

  sockets.on('connection', (socket, request) => {
    socket.on('message', data => {
      const message = parse(data)
      if (socket === page?.socket) {
        if (message?.type === 'result') {
          calls.get(message.id)?.(message.result)
          calls.delete(message.id)
        }
      } else if (
        message?.type === 'hello' &&
        message.code === code &&
        tries < maxTries
      ) {
        // One page at a time, and each code once:
        page?.socket.close()
        page = {
          socket,
          origin: request.headers.origin ?? 'an unknown address',
          tools: message.tools
        }
        code = createCode()
        tries = 0
        socket.send(JSON.stringify({ type: 'ready' }))
        server.sendToolListChanged()
      } else {
        tries++
        socket.close(wrongCode, 'Wrong code')
      }
    })

    socket.on('close', () => {
      if (socket === page?.socket) {
        disconnect()
      }
    })
  })

  return {
    server,

    close() {
      // First, as there is no agent left to tell that the page is gone:
      page = null
      for (const socket of sockets.clients) {
        socket.terminate()
      }
      sockets.close()
      return server.close()
    }
  }
}

function createCode() {
  return Array.from(
    { length: 6 },
    () => alphabet[randomInt(alphabet.length)]
  ).join('')
}

function createResult(text, isError = false) {
  return { content: [{ type: 'text', text }], isError }
}

// What a socket sent, or null for what isn't a message:
function parse(data) {
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}
