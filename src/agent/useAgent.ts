import { ref } from 'vue'
import type { Tool } from './tools.ts'

// Where the bridge listens, see bridge/bridge.js:
export const agentPort = 5198

// The app's end of the bridge that an agent started on this machine: once
// connected with the code that the agent told, it runs the tools the agent
// calls.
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
      const opened = new WebSocket(`ws://127.0.0.1:${port}`)
      socket = opened
      return new Promise<void>((resolve, reject) => {
        opened.onopen = () => {
          opened.send(
            JSON.stringify({
              type: 'hello',
              code: code.trim().toUpperCase(),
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
