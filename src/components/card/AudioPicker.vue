<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppButton from '@/components/ui/AppButton.vue'
import {
  playPairAudio,
  playTextTTS,
  processAudioFile,
  stopPairAudio,
} from '@/services/audioService'
import {
  showSuccessToast,
  showErrorToast,
  showInfoToast,
  showConfirm,
} from '@/utils/alerts'

const MAX_RECORDING_SECONDS = 6

const props = defineProps<{
  modelValue?: string
  word?: string
  pair?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | undefined): void
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const isProcessing = ref(false)
const isRecording = ref(false)
const recordingSeconds = ref(0)

let mediaRecorder: MediaRecorder | null = null
let mediaStream: MediaStream | null = null
let audioChunks: BlobPart[] = []
let recordingInterval: number | null = null
let recordingTimeout: number | null = null

function cleanupRecordingResources() {
  if (recordingInterval !== null) {
    clearInterval(recordingInterval)
    recordingInterval = null
  }
  if (recordingTimeout !== null) {
    clearTimeout(recordingTimeout)
    recordingTimeout = null
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop())
    mediaStream = null
  }
  mediaRecorder = null
  isRecording.value = false
  recordingSeconds.value = 0
}

function testTTSVoice() {
  const textToRead = props.word?.trim() || props.pair?.trim() || ''
  if (!textToRead) {
    showInfoToast('Sin texto', 'Escribe primero una palabra mnemotécnica para escucharla')
    return
  }
  const ok = playTextTTS(textToRead)
  if (!ok) {
    showErrorToast('Voz no disponible', 'Tu navegador no soporta síntesis de voz (TTS)')
  }
}

async function playCustomAudio() {
  if (!props.modelValue) return
  const ok = await playPairAudio({
    audio: props.modelValue,
    word: props.word,
    pair: props.pair,
  })
  if (!ok) {
    showErrorToast('Error de audio', 'No se pudo reproducir el audio personalizado')
  }
}

async function onFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  isProcessing.value = true
  try {
    const dataUrl = await processAudioFile(file)
    emit('update:modelValue', dataUrl)
    showSuccessToast('Audio cargado', 'Clip guardado en el par')
  } catch (err: any) {
    showErrorToast('Error con el audio', err?.message || 'No se pudo procesar el archivo')
  } finally {
    isProcessing.value = false
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try {
      mediaRecorder.stop()
    } catch {
      cleanupRecordingResources()
    }
  } else {
    cleanupRecordingResources()
  }
}

async function toggleRecording() {
  if (isRecording.value) {
    stopRecording()
    return
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    showErrorToast('Grabación no soportada', 'Tu navegador no permite grabar audio desde el micrófono')
    return
  }

  stopPairAudio()

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    audioChunks = []

    try {
      mediaRecorder = new MediaRecorder(mediaStream, { audioBitsPerSecond: 32000 })
    } catch {
      mediaRecorder = new MediaRecorder(mediaStream)
    }

    const activeRecorder = mediaRecorder
    activeRecorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        audioChunks.push(ev.data)
      }
    }

    activeRecorder.onstop = async () => {
      const mimeType = activeRecorder.mimeType || 'audio/webm'
      const chunks = [...audioChunks]
      audioChunks = []
      cleanupRecordingResources()

      if (chunks.length === 0) return

      const blob = new Blob(chunks, { type: mimeType })
      isProcessing.value = true
      try {
        const dataUrl = await processAudioFile(blob)
        emit('update:modelValue', dataUrl)
        showSuccessToast('Voz grabada', 'Audio personalizado guardado en el par')
      } catch (err: any) {
        showErrorToast('Error al guardar grabación', err?.message || 'No se pudo procesar el audio')
      } finally {
        isProcessing.value = false
      }
    }

    activeRecorder.onerror = () => {
      cleanupRecordingResources()
      showErrorToast('Error de grabación', 'Ocurrió un problema al grabar con el micrófono')
    }

    activeRecorder.start()
    isRecording.value = true
    recordingSeconds.value = 0

    recordingInterval = window.setInterval(() => {
      recordingSeconds.value += 1
    }, 1000)

    recordingTimeout = window.setTimeout(() => {
      stopRecording()
    }, MAX_RECORDING_SECONDS * 1000)
  } catch (err: any) {
    cleanupRecordingResources()
    showErrorToast('Permiso de micrófono requerido', err?.message || 'No se pudo acceder al micrófono')
  }
}

async function removeAudio() {
  const res = await showConfirm(
    '¿Quitar audio personalizado?',
    'El par volverá a usar la voz generada por computadora para leer la palabra.',
    'Sí, quitar',
  )
  if (res.isConfirmed) {
    stopPairAudio()
    emit('update:modelValue', undefined)
    showSuccessToast('Audio eliminado', 'Se usará la voz generada por computadora')
  }
}

onUnmounted(() => {
  if (isRecording.value && mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.onstop = null
    try {
      mediaRecorder.stop()
    } catch {}
  }
  cleanupRecordingResources()
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <label class="text-xs font-semibold text-slate-400 uppercase tracking-wider">
      Audio / Pronunciación
    </label>

    <!-- Modo con audio propio cargado -->
    <div
      v-if="modelValue"
      class="p-3 rounded-2xl bg-dark-900/90 border border-emerald-500/35 flex flex-col gap-2.5"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <AppIcon name="lucide:volume-2" :size="16" />
          </div>
          <div class="min-w-0">
            <p class="text-xs font-bold text-emerald-300 truncate">
              Audio propio configurado
            </p>
            <p class="text-[10px] text-slate-400 truncate">
              Se reproducirá este clip en lugar de la voz automática
            </p>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <AppButton
          size="sm"
          variant="success"
          icon="lucide:volume-2"
          class="flex-1 text-xs"
          @click="playCustomAudio"
        >
          Escuchar audio propio
        </AppButton>

        <AppButton
          size="sm"
          variant="secondary"
          icon="lucide:sparkles"
          class="text-xs"
          title="Escuchar voz generada por computadora"
          @click="testTTSVoice"
        >
          Probar voz generada
        </AppButton>

        <AppButton
          size="sm"
          variant="secondary"
          icon="lucide:upload"
          class="text-xs"
          :loading="isProcessing"
          title="Reemplazar por otro archivo"
          @click="fileInputRef?.click()"
        >
          Reemplazar
        </AppButton>

        <AppButton
          size="sm"
          variant="danger"
          icon="lucide:trash-2"
          class="text-xs"
          title="Quitar audio propio"
          @click="removeAudio"
        >
          Quitar
        </AppButton>
      </div>
    </div>

    <!-- Modo por defecto (voz generada por computadora) -->
    <div
      v-else
      class="p-3 rounded-2xl bg-dark-900/70 border border-dark-700/80 flex flex-col gap-2.5"
    >
      <div class="flex items-center gap-2.5">
        <div class="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
          <AppIcon name="lucide:sparkles" :size="16" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-semibold text-slate-200 truncate">
            Voz por computadora activa (lee la palabra escrita)
          </p>
          <p class="text-[10px] text-slate-400 truncate">
            {{ word?.trim() ? `Leerá: "${word.trim()}"` : 'Escribe una palabra arriba o carga tu propio clip (máx. 1.5 MB)' }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <AppButton
          size="sm"
          variant="secondary"
          icon="lucide:volume-2"
          class="flex-1 text-xs"
          :disabled="isRecording || isProcessing"
          @click="testTTSVoice"
        >
          Probar voz
        </AppButton>

        <AppButton
          size="sm"
          variant="secondary"
          icon="lucide:upload"
          class="flex-1 text-xs"
          :loading="isProcessing"
          :disabled="isRecording"
          @click="fileInputRef?.click()"
        >
          Subir audio
        </AppButton>

        <AppButton
          size="sm"
          :variant="isRecording ? 'danger' : 'secondary'"
          :icon="isRecording ? 'lucide:square' : 'lucide:mic'"
          class="flex-1 text-xs"
          :disabled="isProcessing"
          @click="toggleRecording"
        >
          {{ isRecording ? `Detener (${recordingSeconds}s/${MAX_RECORDING_SECONDS}s)` : 'Grabar voz' }}
        </AppButton>
      </div>
    </div>

    <!-- Input file oculto para subir archivo de audio -->
    <input
      ref="fileInputRef"
      type="file"
      accept="audio/*"
      class="hidden"
      @change="onFileSelected"
    />
  </div>
</template>
