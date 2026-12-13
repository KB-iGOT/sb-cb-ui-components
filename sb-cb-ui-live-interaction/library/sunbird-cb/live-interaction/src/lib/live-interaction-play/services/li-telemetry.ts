import { Injectable, Injector } from '@angular/core'
import { EventService, WsEvents } from '@sunbird-cb/utils-v2'
import { LiContext, LiCoordinatorTab } from '../models/li-play.model'

/** the screen an action is on: edata.subType */
export type LiTelemetryScreen = 'lobby' | 'question-deck' | 'stage' | 'leave-dialog' | 'header' | 'reports' | 'learner' | 'pip'

/** pageContext.module of every Live Interaction event */
export const LI_TELEMETRY_MODULE = 'Live Interaction'

/** object.type of every Live Interaction event */
export const LI_TELEMETRY_OBJECT_TYPE = 'LiveInteraction'

/** The interact action ids (edata.id): stable, raised when the user acts, not when a reply arrives */
export const LI_TELEMETRY_ACTIONS = {
  // Lobby
  launch: 'li-launch',
  displayQrStage: 'li-display-qr-stage',
  // Question Deck
  pushQuestion: 'li-push-question',
  stopAnswers: 'li-stop-answers',
  resumeAnswers: 'li-resume-answers',
  next: 'li-next',
  prev: 'li-prev',
  selectQuestion: 'li-select-question',
  revealAnswer: 'li-reveal-answer',
  showResults: 'li-show-results',
  hideResults: 'li-hide-results',
  timerOn: 'li-timer-on',
  timerOff: 'li-timer-off',
  timerChange: 'li-timer-change',
  closeSession: 'li-close-session',
  // Reports (target: the question, 'Q3')
  reportRespondentsOpen: 'li-report-respondents-open',
  reportRespondentsClose: 'li-report-respondents-close',
  /** pageid: the option id */
  reportOption: 'li-report-option',
  /** the report, or one question's respondents (with its target, and pageid: the option id when there is one) */
  reportRetry: 'li-report-retry',
  /** the Download report menu's option; pageid is the report type */
  reportDownload: 'li-report-download',
  // Leave dialog
  leaveStay: 'li-leave-stay',
  leave: 'li-leave',
  leaveEndAll: 'li-leave-end-all',
  // Header
  viewStage: 'li-view-stage',
  viewCoordinator: 'li-view-coordinator',
  tabLobby: 'li-tab-lobby',
  tabDeck: 'li-tab-deck',
  tabReports: 'li-tab-reports',
  // Learner (learner spec §5.4; subType 'learner' or 'pip')
  learnerJoin: 'li-learner-join',
  /** target: the question, 'Q2' */
  learnerSubmit: 'li-learner-submit',
  learnerLeave: 'li-learner-leave',
  learnerStay: 'li-learner-stay',
  learnerRejoin: 'li-learner-rejoin',
  /** leave the joined one to open another */
  learnerSwitch: 'li-learner-switch',
  learnerFullscreen: 'li-learner-fullscreen',
  learnerMinimize: 'li-learner-minimize',
  learnerRestore: 'li-learner-restore',
  learnerBackToProgram: 'li-learner-back-to-program',
  learnerBackToHome: 'li-learner-back-to-home',
  pipExpand: 'li-pip-expand',
  pipClose: 'li-pip-close',
  pipRejoin: 'li-pip-rejoin',
} as const

export type LiTelemetryAction = typeof LI_TELEMETRY_ACTIONS[keyof typeof LI_TELEMETRY_ACTIONS]

const LI_TAB_ACTIONS: Record<LiCoordinatorTab, LiTelemetryAction> = {
  lobby: LI_TELEMETRY_ACTIONS.tabLobby,
  deck: LI_TELEMETRY_ACTIONS.tabDeck,
  reports: LI_TELEMETRY_ACTIONS.tabReports,
}

/** li-tab-lobby | li-tab-deck | li-tab-reports */
export function liTabAction(tab: LiCoordinatorTab): LiTelemetryAction {
  return LI_TAB_ACTIONS[tab]
}

/** edata.target for a question (0-based index): 'Q1', 'Q2', … */
export function liQuestionTarget(index: number): string {
  return `Q${index + 1}`
}

/** what an action adds to edata */
export interface LiTelemetryExtra {
  /** the question acted on, e.g. 'Q3' */
  target?: string
  /** a free string, e.g. the new timer seconds */
  pageid?: string
}

/**
 * Interact telemetry for the run-time screens, through utils-v2's root EventService. Every event has
 * edata { type: 'click', subType: <screen>, id: <action>, target? / pageid? }, object { id: groupId,
 * type: 'LiveInteraction', rollup: { l1: programId, l2: batchId, l3: sessionId } } and pageContext
 * { module: 'Live Interaction' }. Provided by each container, which sets its context.
 * It never throws: a missing or failing EventService is ignored, so telemetry never breaks a feature.
 */
@Injectable()
export class LiTelemetry {
  private context: LiContext | null = null

  constructor(private readonly injector: Injector) { }

  /** which Live Interaction of which batch session the events are about */
  setContext(context: LiContext | null): void {
    this.context = context
  }

  /** raises one interact event */
  interact(screen: LiTelemetryScreen, action: LiTelemetryAction, extra: LiTelemetryExtra = {}): void {
    try {
      const events = this.injector.get(EventService, null)
      if (!events) {
        return
      }
      const edata: WsEvents.ITelemetryEdata = { type: 'click', subType: screen, id: action }
      if (extra.target) {
        edata.target = extra.target
      }
      if (extra.pageid !== undefined && extra.pageid !== null) {
        edata.pageid = extra.pageid
      }
      events.raiseInteractTelemetry(edata, this.object(), { module: LI_TELEMETRY_MODULE })
    } catch {
      // telemetry never breaks a feature
    }
  }

  private object(): { id: string, type: string, rollup: { l1: string, l2: string, l3: string } } {
    const context = this.context
    return {
      id: context ? context.groupId : '',
      type: LI_TELEMETRY_OBJECT_TYPE,
      rollup: {
        l1: context ? context.programId : '',
        l2: context ? context.batchId : '',
        l3: context ? context.sessionId : '',
      },
    }
  }
}
