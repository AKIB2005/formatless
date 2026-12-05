import { runLocal } from './localEngine'

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ blob: await runLocal(data.files, data.output, data.settings) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
