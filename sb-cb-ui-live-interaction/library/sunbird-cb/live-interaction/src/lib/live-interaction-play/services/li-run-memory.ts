import { InjectionToken } from '@angular/core'
import { LiPushSummary } from '../models/li-play.model'

/**
 * What the coordinator's tab remembers of a run across a page refresh. The server's SESSION_STATE is a snapshot of
 * the current question only (protocol §6.1), so without this a refresh forgets the completed questions and that the
 * run was launched.
 */
export interface LiRunMemoryEntry {
  /** SESSION_STATE's roomId, so the pushes are kept only for the same room */
  roomId: string | null
  /** this tab launched (or rejoined) the run and has not left it: a refresh rejoins at once */
  launched: boolean
  /** the completed questions this tab saw */
  pushes: LiPushSummary[]
  /** the coordinator's Show live results choice; null when they never set it */
  showResults: boolean | null
}

export interface LiRunMemoryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const PREFIX = 'li-run:'

function defaultStorage(): LiRunMemoryStorage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    // storage blocked (privacy settings, sandboxed frames)
    return null
  }
}

/**
 * The run memory in the tab's sessionStorage, by connect key: it outlives a refresh, not the tab. A storage that is
 * missing, full or blocked just remembers nothing.
 */
export class LiRunMemory {
  private readonly storage: LiRunMemoryStorage | null

  constructor(storage?: LiRunMemoryStorage | null) {
    this.storage = storage !== undefined ? storage : defaultStorage()
  }

  read(key: string | null): LiRunMemoryEntry | null {
    if (!key || !this.storage) {
      return null
    }
    try {
      const raw = this.storage.getItem(PREFIX + key)
      const entry = raw ? JSON.parse(raw) : null
      if (!entry || typeof entry !== 'object') {
        return null
      }
      return {
        roomId: typeof entry.roomId === 'string' ? entry.roomId : null,
        launched: entry.launched === true,
        pushes: Array.isArray(entry.pushes) ? entry.pushes.filter((push: any) => push && push.pushId) : [],
        showResults: typeof entry.showResults === 'boolean' ? entry.showResults : null,
      }
    } catch {
      return null
    }
  }

  write(key: string | null, entry: LiRunMemoryEntry): void {
    if (!key || !this.storage) {
      return
    }
    try {
      this.storage.setItem(PREFIX + key, JSON.stringify(entry))
    } catch {
      // full or blocked: nothing is remembered
    }
  }

  clear(key: string | null): void {
    if (!key || !this.storage) {
      return
    }
    try {
      this.storage.removeItem(PREFIX + key)
    } catch {
      // nothing to clear
    }
  }
}

/** Optional: the coordinator's run memory; without it, the tab's sessionStorage */
export const LI_RUN_MEMORY = new InjectionToken<LiRunMemory>('LI_RUN_MEMORY')
