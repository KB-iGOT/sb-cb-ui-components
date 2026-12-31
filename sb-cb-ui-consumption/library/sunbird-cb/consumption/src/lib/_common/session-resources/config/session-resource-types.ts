import { SessionResourceTypeConfig, SessionResourceTypeKey } from '../models/session-resource.model'

const GB = 1024 * 1024 * 1024

/** Every resource type the library knows; SESSION_RESOURCE_CONFIG.enabledTypes picks which are offered */
export const SESSION_RESOURCE_TYPES: SessionResourceTypeConfig[] = [
  { key: 'html', label: 'HTML', editor: 'file', extensions: ['.html'], mimeType: 'application/vnd.ekstep.html', maxFileSizeBytes: GB },
  { key: 'liveInteraction', label: 'Live Interaction', editor: 'liveInteraction' },
  { key: 'pdf', label: 'PDF', editor: 'file', extensions: ['.pdf'], mimeType: 'application/pdf', maxFileSizeBytes: GB },
  { key: 'mp3', label: 'MP3', editor: 'file', extensions: ['.mp3'], mimeType: 'audio/mpeg', maxFileSizeBytes: GB },
  { key: 'mp4', label: 'MP4', editor: 'file', extensions: ['.mp4'], mimeType: 'video/mp4', maxFileSizeBytes: GB },
  {
    key: 'attachment', label: 'Attachment', editor: 'file', extensions: ['.pdf', '.doc', '.docx'], mimeType: 'application/pdf',
    maxFileSizeBytes: GB,
  },
  { key: 'url', label: 'URL', editor: 'link' },
]

export const SESSION_RESOURCE_DEFAULT_MAX = 3
export const SESSION_RESOURCE_DEFAULT_TYPES: SessionResourceTypeKey[] = ['html', 'liveInteraction']
/** same limit and rule as the portal's other resource names */
export const SESSION_RESOURCE_TITLE_MAX_LENGTH = 70
export const SESSION_RESOURCE_TITLE_MIN_LENGTH = 5
/** what a url resource's link must look like */
export const SESSION_RESOURCE_LINK_PATTERN = /^https?:\/\/.+/
/** shown when a title does not match the host's titlePattern and the host gives no message of its own */
export const SESSION_RESOURCE_TITLE_PATTERN_ERROR = 'Only ( a-z/A-Z , 0-9 . - _ $ / : [ ] \' \' ! ) characters are supported'

export function sessionResourceType(key: SessionResourceTypeKey): SessionResourceTypeConfig | undefined {
  return SESSION_RESOURCE_TYPES.find(type => type.key === key)
}

/**
 * The dropdown's types: the enabled keys in the order given, each with the host's label when it has one.
 * Unknown keys are skipped.
 */
export function enabledSessionResourceTypes(
  enabled: SessionResourceTypeKey[],
  labels?: Partial<Record<SessionResourceTypeKey, string>> | null,
): SessionResourceTypeConfig[] {
  const types: SessionResourceTypeConfig[] = []
  enabled.forEach(key => {
    const type = sessionResourceType(key)
    if (type && !types.some(item => item.key === key)) {
      types.push(labels && labels[key] ? { ...type, label: labels[key] as string } : type)
    }
  })
  return types
}

/** The resource's title rules: 5 to 70 characters by default; the Program Coordinator also allows no HTML/JS */
export function resourceTitleError(
  title: string,
  rules: { minLength: number, maxLength: number, pattern?: RegExp | string | null, patternError?: string | null },
): string {
  const value = (title || '').trim()
  if (!value) {
    return 'Resource title is mandatory'
  }
  if (value.length < rules.minLength) {
    return `Use at least ${rules.minLength} characters`
  }
  if (value.length > rules.maxLength) {
    return `Use at most ${rules.maxLength} characters`
  }
  if (rules.pattern && !new RegExp(rules.pattern).test(value)) {
    return rules.patternError || SESSION_RESOURCE_TITLE_PATTERN_ERROR
  }
  return ''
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
