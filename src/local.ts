/** Run a single offline conversion. Aborting discards the worker and its WASM heap. */
export async function convertLocal(files: File[], output: string, settings: Record<string,any>, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./local.worker.ts', import.meta.url), { type: 'module' })
  return new Promise<Blob>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      worker.terminate()
    }
    const fail = (reason: unknown) => { cleanup(); reject(reason) }
    const abort = () => fail(signal.reason)
    const timer = setTimeout(() => fail(new Error('Local conversion exceeded two minutes')), 120_000)
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }) => {
      if (!(data.blob instanceof Blob)) return fail(new Error(data.error || 'Invalid conversion result'))
      cleanup()
      resolve(data.blob)
    }
    worker.onerror = event => fail(new Error(event.message || 'Conversion worker failed'))
    worker.onmessageerror = () => fail(new Error('Could not read conversion result'))
    try { worker.postMessage({ files, output, settings }) } catch (error) { fail(error) }
  })
}
