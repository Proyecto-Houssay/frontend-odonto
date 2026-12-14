import { env, pipeline } from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm!.numThreads = 1

self.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
  try {
    const transcribe = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: progress => {
        if (progress.status === 'progress' && progress.file.endsWith('.onnx')) {
          self.postMessage({ status: 'Descargando modelo de voz · ' + Math.round(progress.progress) + '% del archivo' })
        }
      },
    })
    self.postMessage({ status: 'Transcribiendo en este dispositivo…' })
    const result = await transcribe(data, { language: 'spanish', task: 'transcribe', chunk_length_s: 25, stride_length_s: 3 })
    self.postMessage({ text: (Array.isArray(result) ? result[0] : result).text.trim() })
  } catch {
    self.postMessage({ error: true })
  }
}
