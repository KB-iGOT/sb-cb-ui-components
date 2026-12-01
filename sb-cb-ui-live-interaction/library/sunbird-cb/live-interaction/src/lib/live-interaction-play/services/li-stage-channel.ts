import { Injectable, OnDestroy } from '@angular/core'
import { Observable, Subject } from 'rxjs'
import { LiStageMessage } from '../models/li-play.model'

interface BroadcastChannelLike {
  onmessage: ((event: { data: any }) => void) | null
  postMessage(message: any): void
  close(): void
}

/** The channel name for a join code */
export function liStageChannelName(rtsCode: string): string {
  return `li-${rtsCode}`
}

/**
 * BroadcastChannel('li-<rtsCode>') between the coordinator and stage tabs of one browser (screens spec §3.4).
 * View-only commands (SHOW_QR, SHOW_LIVE) that do not belong on the server. Without BroadcastChannel it does
 * nothing, and post() says so.
 */
@Injectable()
export class LiStageChannel implements OnDestroy {
  private channel: BroadcastChannelLike | null = null
  private rtsCode: string | null = null
  private readonly messagesSubject = new Subject<LiStageMessage>()

  /** commands from the other tab */
  readonly messages$: Observable<LiStageMessage> = this.messagesSubject.asObservable()

  get isOpen(): boolean {
    return !!this.channel
  }

  /** true when the browser has BroadcastChannel */
  open(rtsCode: string): boolean {
    if (this.channel && this.rtsCode === rtsCode) {
      return true
    }
    this.close()
    const Channel = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null
    if (!Channel || !rtsCode) {
      return false
    }
    try {
      const channel = new Channel(liStageChannelName(rtsCode)) as any as BroadcastChannelLike
      channel.onmessage = event => {
        const message = event && event.data
        if (message && (message.type === 'SHOW_QR' || message.type === 'SHOW_LIVE')) {
          this.messagesSubject.next(message)
        }
      }
      this.channel = channel
      this.rtsCode = rtsCode
      return true
    } catch {
      return false
    }
  }

  /** false when there is no channel to post on */
  post(type: LiStageMessage['type']): boolean {
    if (!this.channel || !this.rtsCode) {
      return false
    }
    try {
      this.channel.postMessage({ type, rtsCode: this.rtsCode })
      return true
    } catch {
      return false
    }
  }

  close(): void {
    if (this.channel) {
      this.channel.onmessage = null
      try {
        this.channel.close()
      } catch {
        // already closed
      }
    }
    this.channel = null
    this.rtsCode = null
  }

  ngOnDestroy(): void {
    this.close()
    this.messagesSubject.complete()
  }
}
