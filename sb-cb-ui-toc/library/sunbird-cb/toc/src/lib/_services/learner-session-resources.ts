/*
 * Learner view of an instructor-led (offline) session's resources.
 *
 * One ordered list per session, merged from what the creator and the Program
 * Coordinator stored (LEARNER_OFFLINE_SESSION_SPEC.md §4). Pure: nothing here
 * reads services or writes anything back, so the program page TOC, the viewer
 * side panel and the player stage all resolve the same keys.
 */

export type LearnerSessionResourceKind =
  | 'video'
  | 'audio'
  | 'pdf'
  | 'html'
  | 'youtube'
  | 'link'
  | 'document'
  | 'liveInteraction'
  | 'unknown'

export type LearnerSessionResourceSource = 'creator' | 'coordinator' | 'legacy'

export interface LearnerSessionResource {
  /** stable: identifier || groupId || 'link:' + hash(url) || 'idx:' + position */
  key: string
  kind: LearnerSessionResourceKind
  title: string
  /** '' for Live Interaction */
  url: string
  /** Live Interaction question group */
  groupId?: string
  /** meta line; absent → the type alone */
  durationSec?: number
  source: LearnerSessionResourceSource
}

/** English labels for the meta line; the TOC and the portal translate them first */
export const LEARNER_RESOURCE_KIND_LABELS: Record<LearnerSessionResourceKind, string> = {
  video: 'Video',
  audio: 'Audio',
  pdf: 'PDF',
  document: 'Document',
  html: 'HTML',
  link: 'Link',
  youtube: 'YouTube',
  liveInteraction: 'Live Interaction',
  unknown: 'Resource',
}

/** i18n key suffix per kind, under `apptocsessionscards.` */
export const LEARNER_RESOURCE_KIND_I18N: Record<LearnerSessionResourceKind, string> = {
  video: 'kindVideo',
  audio: 'kindAudio',
  pdf: 'kindPdf',
  document: 'kindDocument',
  html: 'kindHtml',
  link: 'kindLink',
  youtube: 'kindYoutube',
  liveInteraction: 'kindLive',
  unknown: 'kindResource',
}

/** Material icon per kind (design ask D3: only the video icon exists in the Figma) */
export const LEARNER_RESOURCE_KIND_ICONS: Record<LearnerSessionResourceKind, string> = {
  video: 'videocam',
  audio: 'audiotrack',
  pdf: 'picture_as_pdf',
  document: 'description',
  html: 'code',
  link: 'link',
  youtube: 'ondemand_video',
  liveInteraction: 'people',
  unknown: 'insert_drive_file',
}

/** Title used for the creator's legacy single `sessionContent` file (the old TOC showed the same) */
export const LEGACY_SESSION_CONTENT_TITLE = 'Session Content'

interface RawEntry {
  kind: LearnerSessionResourceKind
  title: string
  url: string
  identifier?: string
  groupId?: string
  durationSec?: number
  source: LearnerSessionResourceSource
}

/**
 * Merges a session's resources in the learner order (§4):
 * 1. creator `sessionResources[]` of the Offline Session content, by `order`;
 * 2. the legacy `sessionContent` (batch session first, then content), unless a resource already has that link;
 * 3. the batch session's PC `resources[]`, in array order;
 * 4. legacy PC `sessionHandouts[]`, then `attachLinks[]`.
 *
 * @param session the batch session (`batchAttributes.sessionDetails_v2[i]`), may be missing
 * @param offlineSessionContent the Offline Session content / hierarchy node, may be missing
 */
export function learnerSessionResources(session: any, offlineSessionContent: any): LearnerSessionResource[] {
  const entries: RawEntry[] = []

  // 1. creator resources, in their `order` (array order for equal or missing orders)
  const creator = asArray(offlineSessionContent && offlineSessionContent.sessionResources)
    .map((r: any, i: number) => ({ r, i, order: orderOf(r) }))
    .sort((a, b) => (a.order === b.order ? a.i - b.i : a.order - b.order))
  for (const { r } of creator) {
    if (r && typeof r === 'object') {
      entries.push(creatorEntry(r))
    }
  }

  // 2. legacy single HTML file, de-duplicated by link
  const legacyLinks = [session && session.sessionContent, offlineSessionContent && offlineSessionContent.sessionContent]
  for (const link of legacyLinks) {
    const url = str(link)
    if (url && !entries.some(e => sameLink(e.url, url))) {
      entries.push({ kind: 'html', title: LEGACY_SESSION_CONTENT_TITLE, url, source: 'legacy' })
    }
  }

  // 3. PC resources
  for (const r of asArray(session && session.resources)) {
    if (r && typeof r === 'object') {
      entries.push(coordinatorEntry(r))
    }
  }

  // 4. legacy PC items
  for (const h of asArray(session && session.sessionHandouts)) {
    if (h && typeof h === 'object') {
      const url = str(h.url)
      entries.push({ kind: fileKind(url), title: str(h.title), url, durationSec: duration(h), source: 'legacy' })
    }
  }
  for (const l of asArray(session && session.attachLinks)) {
    if (l && typeof l === 'object') {
      const url = str(l.url)
      entries.push({ kind: urlKind(url), title: str(l.title), url, source: 'legacy' })
    }
  }

  const used = new Set<string>()
  return entries.map((e, position) => {
    const base = e.identifier || e.groupId || (e.url ? `link:${hashString(e.url)}` : `idx:${position}`)
    let key = base
    let n = 2
    while (used.has(key)) {
      key = `${base}~${n}`
      n += 1
    }
    used.add(key)
    const resource: LearnerSessionResource = { key, kind: e.kind, title: e.title, url: e.url, source: e.source }
    if (e.groupId) {
      resource.groupId = e.groupId
    }
    if (e.durationSec) {
      resource.durationSec = e.durationSec
    }
    return resource
  })
}

/** The resource with this key, or null */
export function findLearnerSessionResource(
  resources: LearnerSessionResource[] | null | undefined,
  key: string | null | undefined,
): LearnerSessionResource | null {
  if (!key || !resources) {
    return null
  }
  return resources.find(r => r.key === key) || null
}

/** "12 min", "1 hr 5 min", "45 sec"; '' when unknown */
export function formatResourceDuration(durationSec?: number | null): string {
  if (!durationSec || !(durationSec > 0)) {
    return ''
  }
  const total = Math.round(durationSec)
  if (total < 60) {
    return `${total} sec`
  }
  const minutes = Math.round(total / 60)
  if (minutes < 60) {
    return `${minutes} min`
  }
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} hr ${m} min` : `${h} hr`
}

/**
 * True when a session stored as 'YYYY-MM-DD…' falls on the local calendar day of
 * `nowMs` (pass the server clock when there is one). '' or a malformed date → false.
 */
export function isSessionOnDay(startDate: string | null | undefined, nowMs: number): boolean {
  const day = str(startDate).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(nowMs)) {
    return false
  }
  const now = new Date(nowMs)
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)
  return day === `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** '14:30' or '2:30 PM' → '2:30 PM'; anything else is returned as given */
export function formatSessionClock(value?: string | null): string {
  const raw = str(value)
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/.exec(raw)
  if (!match) {
    return raw
  }
  let hours = Number(match[1])
  const minutes = match[2]
  const meridian = match[3] ? match[3].toUpperCase() : ''
  if (meridian) {
    return hours >= 1 && hours <= 12 ? `${hours}:${minutes} ${meridian}` : raw
  }
  if (hours > 23) {
    return raw
  }
  const suffix = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${hours}:${minutes} ${suffix}`
}

/** youtube.com / youtu.be URL → `https://www.youtube.com/embed/<id>`; '' when no id is found */
export function youtubeEmbedUrl(url: string): string {
  const raw = str(url)
  const match = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?(?:[^#]*&)?v=))([A-Za-z0-9_-]{6,})/.exec(raw)
  return match ? `https://www.youtube.com/embed/${match[1]}` : ''
}

/** True for youtube.com (any subdomain) and youtu.be links */
export function isYoutubeUrl(url: string): boolean {
  const host = hostOf(url)
  return host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')
    || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')
}

/** Lower-case host name without the port, '' when the URL has none */
export function hostOf(url: string): string {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i.exec(str(url))
  if (!match) {
    return ''
  }
  return match[1].replace(/^[^@]*@/, '').replace(/:\d+$/, '').toLowerCase()
}

/** File extension of the URL path, lower case, without the dot ('' when none) */
export function fileExtensionOf(url: string): string {
  const path = str(url).split(/[?#]/)[0]
  const last = path.substring(path.lastIndexOf('/') + 1)
  const dot = last.lastIndexOf('.')
  return dot > 0 ? last.substring(dot + 1).toLowerCase() : ''
}

function creatorEntry(r: any): RawEntry {
  const type = str(r.type).toLowerCase()
  const url = str(r.artifactUrl || r.url || r.link || r.resourceLink)
  const title = str(r.name || r.title || r.resourceTitle)
  const identifier = str(r.identifier) || undefined
  const durationSec = duration(r)
  switch (type) {
    case 'mp4':
      return { kind: 'video', title, url, identifier, durationSec, source: 'creator' }
    case 'mp3':
      return { kind: 'audio', title, url, identifier, durationSec, source: 'creator' }
    case 'pdf':
      return { kind: 'pdf', title, url, identifier, durationSec, source: 'creator' }
    case 'attachment':
      return { kind: fileKind(url), title, url, identifier, durationSec, source: 'creator' }
    case 'html':
      return { kind: 'html', title, url, identifier, durationSec, source: 'creator' }
    case 'url':
      return { kind: urlKind(url), title, url, identifier, durationSec, source: 'creator' }
    case 'liveinteraction':
      return liveEntry(r, title, identifier, durationSec, 'creator')
    default:
      return { kind: 'unknown', title, url, identifier, durationSec, source: 'creator' }
  }
}

function coordinatorEntry(r: any): RawEntry {
  const type = str(r.resourceType)
  const url = str(r.resourceLink)
  const title = str(r.resourceTitle)
  const identifier = str(r.identifier) || undefined
  const durationSec = duration(r)
  switch (type) {
    case 'Resource Video(MP4)':
      return { kind: 'video', title, url, identifier, durationSec, source: 'coordinator' }
    case 'Resource Audio(MP3)':
      return { kind: 'audio', title, url, identifier, durationSec, source: 'coordinator' }
    case 'Attachment(PDF,DOC)':
      return { kind: fileKind(url), title, url, identifier, durationSec, source: 'coordinator' }
    case 'Resource HTML':
      return { kind: 'html', title, url, identifier, durationSec, source: 'coordinator' }
    case 'URL':
      return { kind: urlKind(url), title, url, identifier, durationSec, source: 'coordinator' }
    case 'Live Interaction':
      return liveEntry(r, title, identifier, durationSec, 'coordinator')
    default:
      return { kind: 'unknown', title, url, identifier, durationSec, source: 'coordinator' }
  }
}

function liveEntry(
  r: any, title: string, identifier: string | undefined, durationSec: number | undefined, source: LearnerSessionResourceSource,
): RawEntry {
  // rtsQuestionGroupId; rows saved before have groupId, or (creator) only the identifier
  const groupId = str(r.rtsQuestionGroupId) || str(r.groupId) || (source === 'creator' ? identifier : undefined) || undefined
  if (!groupId) {
    // bad data: without a question group the learner can't join anything
    return { kind: 'unknown', title, url: '', identifier, durationSec, source }
  }
  return { kind: 'liveInteraction', title, url: '', identifier, groupId, durationSec, source }
}

const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'ogv']
const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'oga', 'ogg']

/** an uploaded file by its extension: pdf, playable video / audio, else a document to download */
function fileKind(url: string): LearnerSessionResourceKind {
  const ext = fileExtensionOf(url)
  if (ext === 'pdf') {
    return 'pdf'
  }
  if (VIDEO_EXTENSIONS.includes(ext)) {
    return 'video'
  }
  if (AUDIO_EXTENSIONS.includes(ext)) {
    return 'audio'
  }
  return 'document'
}

function urlKind(url: string): LearnerSessionResourceKind {
  return isYoutubeUrl(url) ? 'youtube' : 'link'
}

/** a resource without a usable `order` goes after the ordered ones */
function orderOf(r: any): number {
  const order = r && r.order !== null && r.order !== '' ? Number(r.order) : NaN
  return isFinite(order) ? order : Number.MAX_SAFE_INTEGER
}

function duration(r: any): number | undefined {
  for (const value of [r && r.durationSec, r && r.duration]) {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    if (typeof n === 'number' && isFinite(n) && n > 0) {
      return n
    }
  }
  return undefined
}

function sameLink(a: string, b: string): boolean {
  return !!a && !!b && a.trim() === b.trim()
}

function asArray(value: any): any[] {
  return Array.isArray(value) ? value : []
}

function str(value: any): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** FNV-1a 32-bit, base 36: short, stable and safe in a query parameter */
function hashString(value: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}
