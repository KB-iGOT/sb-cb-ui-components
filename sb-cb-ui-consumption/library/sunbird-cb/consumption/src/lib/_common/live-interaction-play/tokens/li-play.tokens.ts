import { InjectionToken } from '@angular/core'
import { Observable } from 'rxjs'
import { LI_DEFAULT_API_BASE } from '../../live-interaction/constants/live-interaction.constants'
import { LiContext, LiQuestionGroupDetail, RtsJoinResult } from '../models/li-play.model'
import type { RtsConnection } from '../services/rts-connection'

/** Every display string of the play screens, so a host can localize them */
export interface LiPlayLabels {
  back: string
  coordinatorView: string
  stageView: string
  /** "14 Questions" */
  questions: string
  /** "1 Question" */
  question: string
  createdOn: string
  tabLobby: string
  tabDeck: string
  tabReports: string
  comingSoon: string
  launch: string
  launching: string
  launchConfirm: string
  launchConfirmYes: string
  cancel: string
  launchFailed: string
  requestTimeout: string
  displayQr: string
  joinCode: string
  qrAlt: string
  usersJoined: string
  noneJoined: string
  joined: string
  left: string
  live: string
  paused: string
  ended: string
  waiting: string
  sessionEnded: string
  viewReport: string
  connecting: string
  reconnecting: string
  unreachable: string
  sessionFull: string
  retry: string
  leaveConfirm: string
  leaveConfirmYes: string
  justNow: string
  /** {n} is replaced by the number */
  minutesAgo: string
  hoursAgo: string
  daysAgo: string
}

export interface LiPlayReconnectConfig {
  /** wait before each attempt; the last value repeats if there are more attempts than delays */
  delaysMs: number[]
  attempts: number
}

export interface LiPlayConfig {
  /**
   * The RTS socket, e.g. wss://portal.<env>/rts/ws. Empty: the page's own host, wss://<location.host>/rts/ws.
   * A join result's socketUrl wins over both.
   */
  socketUrl: string
  /** the join API, for the host's LI_PLAY_HOST.join; relative like the library's other portal APIs */
  joinPath: string
  reconnect: LiPlayReconnectConfig
  /** a request with no _RESULT by then fails with TIMEOUT */
  requestTimeoutMs: number
  labels: LiPlayLabels
}

/** What a host may provide; anything left out takes the default */
export interface LiPlayConfigInput {
  socketUrl?: string
  joinPath?: string
  reconnect?: Partial<LiPlayReconnectConfig>
  requestTimeoutMs?: number
  labels?: Partial<LiPlayLabels>
}

export const LI_PLAY_DEFAULT_LABELS: LiPlayLabels = {
  back: 'Back',
  coordinatorView: 'Coordinator',
  stageView: 'Stage View',
  questions: 'Questions',
  question: 'Question',
  createdOn: 'Created On',
  tabLobby: 'View Lobby',
  tabDeck: 'Question Deck',
  tabReports: 'Reports',
  comingSoon: 'Coming soon',
  launch: 'Launch Live Interaction',
  launching: 'Launching…',
  launchConfirm: 'Launch this Live Interaction? Learners can join and the QR code becomes visible.',
  launchConfirmYes: 'Launch',
  cancel: 'Cancel',
  launchFailed: 'Could not launch the Live Interaction. Please try again.',
  requestTimeout: 'The live service did not respond. Please try again.',
  displayQr: 'Display QR in Stage View',
  joinCode: 'Join code',
  qrAlt: 'QR code to join the Live Interaction',
  usersJoined: 'Number of Users Joined',
  noneJoined: 'No one has joined yet',
  joined: 'Joined',
  left: 'Left',
  live: 'Live',
  paused: 'Paused',
  ended: 'Ended',
  waiting: 'Not started',
  sessionEnded: 'Session ended',
  viewReport: 'View report',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  unreachable: 'Can\'t reach live service',
  sessionFull: 'This session is full',
  retry: 'Retry',
  leaveConfirm: 'The Live Interaction is running. Leave this page?',
  leaveConfirmYes: 'Leave',
  justNow: 'just now',
  minutesAgo: '{n} min ago',
  hoursAgo: '{n} hr ago',
  daysAgo: '{n} d ago',
}

/** RTS doc §11 / runtime spec §6.3: 1, 2, 4, 8, 16, 30 s, 6 attempts */
export const LI_PLAY_DEFAULT_RECONNECT: LiPlayReconnectConfig = {
  delaysMs: [1000, 2000, 4000, 8000, 16000, 30000],
  attempts: 6,
}

export const LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS = 10000

export const LI_PLAY_DEFAULT_CONFIG: LiPlayConfig = {
  socketUrl: '',
  joinPath: `${LI_DEFAULT_API_BASE}/join`,
  reconnect: LI_PLAY_DEFAULT_RECONNECT,
  requestTimeoutMs: LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS,
  labels: LI_PLAY_DEFAULT_LABELS,
}

/** The defaults with the host's values on top */
export function resolveLiPlayConfig(input?: LiPlayConfigInput | null): LiPlayConfig {
  const given = input || {}
  return {
    socketUrl: given.socketUrl !== undefined ? given.socketUrl : LI_PLAY_DEFAULT_CONFIG.socketUrl,
    joinPath: given.joinPath || LI_PLAY_DEFAULT_CONFIG.joinPath,
    reconnect: { ...LI_PLAY_DEFAULT_RECONNECT, ...(given.reconnect || {}) },
    requestTimeoutMs: given.requestTimeoutMs && given.requestTimeoutMs > 0
      ? given.requestTimeoutMs : LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS,
    labels: { ...LI_PLAY_DEFAULT_LABELS, ...(given.labels || {}) },
  }
}

/** Optional. A host provides it to point the socket elsewhere, change the retry policy or localize labels. */
export const LIVE_INTERACTION_PLAY_CONFIG = new InjectionToken<LiPlayConfigInput>('LIVE_INTERACTION_PLAY_CONFIG')

/**
 * The host's data source (screens spec §4.2). Each portal provides one, so the library makes no portal calls.
 * Reports, respondents and the status lookup are added with the screens that need them.
 */
export interface LiPlayHost {
  /** the form with its questions; the coordinator needs it before launch */
  getQuestionGroup(programId: string, groupId: string): Observable<LiQuestionGroupDetail>
  /** the join code for this batch session's form (B1) */
  getRtsCode(ctx: LiContext): Observable<string>
  /** a single-use pass through the portal proxy (B2); called before every connect and reconnect */
  join(rtsCode: string): Observable<RtsJoinResult>
  /** the QR image for the code (B23) */
  getQrImageUrl(rtsCode: string): Observable<string>
}

export const LI_PLAY_HOST = new InjectionToken<LiPlayHost>('LI_PLAY_HOST')

export interface LiRtsConnectionDeps {
  host: LiPlayHost
  config: LiPlayConfig
}

/** Makes the connection a container owns. One call per container instance. */
export type LiRtsConnectionFactory = (deps: LiRtsConnectionDeps) => RtsConnection

/**
 * Optional. Swaps the real socket (the default, RtsSocketConnection) for another connection, e.g.
 * `{ provide: LI_RTS_CONNECTION_FACTORY, useValue: () => new FakeRtsConnection({ autoJoin: {} }) }`.
 */
export const LI_RTS_CONNECTION_FACTORY = new InjectionToken<LiRtsConnectionFactory>('LI_RTS_CONNECTION_FACTORY')
