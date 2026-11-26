// Modelo para los pares de letras mnemotécnicos unificados

export type PairUsage = 'both' | 'corner' | 'edge'

export interface PairItem {
  id: string // Identificador único por par, ej: "PJ"
  pair: string // Letras del par, ej: "PJ"
  usage: PairUsage // 'both' (ambas), 'corner' (solo esquinas), 'edge' (solo aristas)
  firstLetter: string
  secondLetter: string
  word: string // Palabra mnemotécnica propia del usuario (ej: "Pijama")
  image?: string // Base64 DataURL comprimido o URL de imagen
  audio?: string // Base64 DataURL de audio personalizado (opcional; si no existe se usa síntesis de voz TTS)
  notes?: string // Descripción mnemotécnica o historia
  isArchived?: boolean // Si está archivado, se excluye de la lista activa y sesiones SRS
  createdAt: number
  updatedAt: number
}

export interface PairStats {
  total: number
  completed: number
  withImage: number
  withAudio: number
  percentage: number
  bothCount: number
  cornerOnlyCount: number
  edgeOnlyCount: number
  archivedCount: number
  outsideSchemeCount: number
}
