import { ref } from 'vue'
import type { Tool } from './tools.ts'

// The first of the ports where bridges listen, and the letters of their
// codes, see bridge/bridge.js:
export const agentPort = 5198
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// The app's end of the bridge that an agent started on this machine: once
// connected with the code that the agent told, it runs the tools the agent
// calls. The code starts with the letter of the port of that agent's bridge,
// as each agent has its own.
export function useAgent(tools: Tool[], port = agentPort) {
  const isConnected = ref(false)
  let socket: WebSocket | null = null

  async function call(name: string, input: Record<string, any>) {
    try {
      const tool = tools.find(tool => tool.name === name)
      if (tool) {
        return { content: await tool.run(input) }
      } else {
        throw new Error(`Unknown tool: '${name}'.`)
      }
    } catch (error) {
      return {
        content: [
          { type: 'text', text: (error as Error).message ?? `${error}` }
        ],
        isError: true
      }
    }
  }

  return {
    isConnected,

    // Resolves once the bridge took the code, and rejects if it doesn't.
    connect(code: string) {
      socket?.close()
      code = code.trim().toUpperCase()
      // A letter that stands for no port leads to none that listens:
      const opened = new WebSocket(
        `ws://127.0.0.1:${port + alphabet.indexOf(code[0])}`
      )
      socket = opened
      return new Promise<void>((resolve, reject) => {
        opened.onopen = () => {
          opened.send(
            JSON.stringify({
              type: 'hello',
              code,
              tools: tools.map(({ name, description, inputSchema }) => ({
                name,
                description,
                inputSchema
              }))
            })
          )
        }
        opened.onmessage = async ({ data }) => {
          const message = JSON.parse(data)
          if (message.type === 'ready') {
            isConnected.value = true
            resolve()
          } else if (message.type === 'call') {
            const result = await call(message.name, message.arguments)
            opened.send(
              JSON.stringify({ type: 'result', id: message.id, result })
            )
          }
        }
        opened.onclose = () => {
          if (socket === opened) {
            socket = null
            isConnected.value = false
          }
          // Without effect once it was connected:
          reject(
            new Error(
              'Unable to connect: no agent listens, or the code is wrong.'
            )
          )
        }
      })
    },

    disconnect() {
      socket?.close()
    }
  }
}
