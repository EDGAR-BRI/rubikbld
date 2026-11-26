// Utilidad de audio offline-first para pares: reproducción de clips propios y síntesis de voz (TTS)

const MAX_AUDIO_BYTES = 1.5 * 1024 * 1024 // 1.5 MB

let currentAudio: HTMLAudioElement | null = null

/**
 * Detiene cualquier audio personalizado o lectura de síntesis de voz en curso.
 */
export function stopPairAudio(): void {
  if (currentAudio) {
    try {
      currentAudio.pause()
      currentAudio.currentTime = 0
    } catch {}
    currentAudio = null
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {}
  }
}

/**
 * Lee un texto en voz alta usando la síntesis de voz del navegador (TTS), priorizando voces locales en español.
 */
export function playTextTTS(text: string): boolean {
  const cleanText = text.trim()
  if (!cleanText) return false
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false

  stopPairAudio()

  try {
    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.lang = 'es-ES'
    utterance.rate = 1.0
    utterance.pitch = 1.0

    const voices = window.speechSynthesis.getVoices()
    if (voices.length > 0) {
      const spanishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('es'))
      const preferredVoice =
        spanishVoices.find((v) => v.localService) || spanishVoices[0]
      if (preferredVoice) {
        utterance.voice = preferredVoice
      }
    }

    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}

/**
 * Reproduce el audio personalizado del par o, si no existe, lee su palabra mnemotécnica con TTS.
 */
export async function playPairAudio(
  pair: { pair?: string; word?: string; audio?: string } | null | undefined,
  options?: { fallbackToPairLetters?: boolean },
): Promise<boolean> {
  if (!pair) return false

  if (pair.audio) {
    stopPairAudio()
    try {
      const audio = new Audio(pair.audio)
      currentAudio = audio
      audio.onended = () => {
        if (currentAudio === audio) {
          currentAudio = null
        }
      }
      audio.onerror = () => {
        if (currentAudio === audio) {
          currentAudio = null
        }
      }
      await audio.play()
      return true
    } catch {
      if (currentAudio) {
        currentAudio = null
      }
      // Si falla la reproducción del clip, respaldar con TTS si hay texto disponible
    }
  }

  const wordText = pair.word?.trim()
  if (wordText) {
    return playTextTTS(wordText)
  }

  if (options?.fallbackToPairLetters && pair.pair?.trim()) {
    return playTextTTS(pair.pair.trim())
  }

  return false
}

/**
 * Valida tamaño y convierte un archivo o grabación de audio en un DataURL Base64 para IndexedDB.
 */
export function processAudioFile(file: Blob | File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_AUDIO_BYTES) {
      reject(new Error('El archivo de audio supera el límite de 1.5 MB. Usa un clip corto.'))
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === 'string' && result.startsWith('data:')) {
        resolve(result)
      } else {
        reject(new Error('No se pudo procesar el archivo de audio'))
      }
    }
    reader.onerror = () => reject(new Error('Error al leer el archivo de audio'))
    reader.readAsDataURL(file)
  })
}
