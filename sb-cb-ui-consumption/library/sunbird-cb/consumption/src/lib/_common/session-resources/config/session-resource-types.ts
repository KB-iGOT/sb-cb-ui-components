import { SessionResourceTypeConfig, SessionResourceTypeKey } from '../models/session-resource.model'

const GB = 1024 * 1024 * 1024

/** Every resource type the library knows; SESSION_RESOURCE_CONFIG.enabledTypes picks which are offered */
export const SESSION_RESOURCE_TYPES: SessionResourceTypeConfig[] = [
  { key: 'html', label: 'HTML', editor: 'file', extensions: ['.html'], mimeType: 'application/vnd.ekstep.html', maxFileSizeBytes: GB },
  { key: 'liveInteraction', label: 'Live Interaction', editor: 'liveInteraction' },
  { key: 'pdf', label: 'PDF', editor: 'file', extensions: ['.pdf'], mimeType: 'application/pdf', maxFileSizeBytes: GB },
  { key: 'mp3', label: 'MP3', editor: 'file', extensions: ['.mp3'], mimeType: 'audio/mpeg', maxFileSizeBytes: GB },
  { key: 'mp4', label: 'MP4', editor: 'file', extensions: ['.mp4'], mimeType: 'video/mp4', maxFileSizeBytes: GB },
]

export const SESSION_RESOURCE_DEFAULT_MAX = 3
export const SESSION_RESOURCE_DEFAULT_TYPES: SessionResourceTypeKey[] = ['html', 'liveInteraction']
/** same limit and rule as the portal's other resource names */
export const SESSION_RESOURCE_TITLE_MAX_LENGTH = 70

export function sessionResourceType(key: SessionResourceTypeKey): SessionResourceTypeConfig | undefined {
  return SESSION_RESOURCE_TYPES.find(type => type.key === key)
}

/** "1 GB", "250 MB" */
export function formatFileSize(bytes: number): string {
  if (bytes >= GB) {
    return `${+(bytes / GB).toFixed(2)} GB`
  }
  if (bytes >= 1024 * 1024) {
    return `${+(bytes / (1024 * 1024)).toFixed(2)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
