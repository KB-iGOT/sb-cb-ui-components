import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  SimpleChanges,
  computed,
  signal,
} from '@angular/core'
import { formatDate } from '@angular/common'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Observable, Subscription, of } from 'rxjs'
import { take } from 'rxjs/operators'
import { LiQuestion } from '../../models/li-question.model'
import {
  LiContext,
  LiCoordinatorTab,
  LiOpenStage,
  LiPerson,
  LiPlayQuestion,
  LiPlayView,
  LiPushSummary,
  LiQuestionGroupDetail,
  LiQuestionRunStatus,
  LiReport,
  LiRunStatus,
  RtsCloseInfo,
  RtsFrame,
  RtsJoinResult,
} from '../../models/li-play.model'
import { LiClock, liToMillis } from '../../services/li-clock'
import { liIsSessionDay, liSessionDay } from '../../services/li-session-day'
import { LiCurrentUser, LiPlayUser } from '../../services/li-current-user'
import {
  LiLiveCardOptions,
  liCardMeta,
  liEmptyCardState,
  liLiveCardState,
  liLiveCardValues,
  liTextAnswerItems,
} from '../../services/li-live-card'
import { LiStageChannel } from '../../services/li-stage-channel'
import { LI_RUN_MEMORY, LiRunMemory } from '../../services/li-run-memory'
import {
  liCorrectIds,
  liOptionImageAlt,
  liPlayQuestionFrom,
  liPlayQuestionFromPush,
  liPushQuestionBody,
  liQuestionIndexFromId,
} from '../../services/rts-adapter'
import { RTS_ERROR_TIMEOUT, RtsConnection, RtsRequestError, liSocketConnectionFactory } from '../../services/rts-connection'
import { RtsSessionStore } from '../../services/rts-session.store'
import {
  LiRespondentGroup,
  LiRespondentGroupRow,
  LiRespondentGroupsMode,
} from '../../ui/li-respondent-groups/li-respondent-groups.component'
import {
  LiRespondentsDialogComponent,
  LiRespondentsDialogData,
} from '../../ui/li-respondents-dialog/li-respondents-dialog.component'
import { liValidateErrorMessage } from '../../services/li-validate'
import { liJoinErrorCode } from '../../services/li-learner-screen'
import { LiReportDownloadType, liReportRefusal } from '../../services/li-report-api'
import {
  LI_TELEMETRY_ACTIONS,
  LiTelemetry,
  LiTelemetryAction,
  LiTelemetryScreen,
  liQuestionTarget,
  liTabAction,
} from '../../services/li-telemetry'
import {
  LIVE_INTERACTION_PLAY_CONFIG,
  LI_PLAY_DEFAULT_TIMER,
  LI_PLAY_HOST,
  LI_RTS_CONNECTION_FACTORY,
  LiPlayConfig,
  LiPlayConfigInput,
  LiPlayHost,
  LiRtsConnectionFactory,
  resolveLiPlayConfig,
} from '../../tokens/li-play.tokens'
import { LiBannerTone } from '../../ui/li-banner/li-banner.component'
import {
  LiConfirmDialogComponent,
  LiConfirmDialogData,
  LiConfirmDialogResult,
  LiConfirmDialogType,
} from '../../ui/li-confirm-dialog/li-confirm-dialog.component'
import { LiLiveResultsCardState } from '../../ui/li-live-results-card/li-live-results-card.component'
import { LiReportAction, LiRespondentsLoader } from '../../ui/li-report-question/li-report-question.component'
import { LiStatusPillKind } from '../../ui/li-status-pill/li-status-pill.component'

export interface LiLobbyRow {
  person: LiPerson
  /** "1 min ago"; '' without a join time (B9) */
  time: string
  chip: LiStatusPillKind
  chipLabel: string
}

export interface LiCoordinatorBanner {
  tone: LiBannerTone
  text: string
  /** Retry, when there is something to retry */
  action: string | null
}

/** One respondent in the deck's "Who responded" panel (B8) */
export interface LiRespondentRow {
  person: LiPerson
  /** "00:12 ago"; '' without a time */
  time: string
}

/** What the deck's Start button does now: push the cursor question, or stop / resume the live one's answers */
export interface LiDeckPrimary {
  action: 'start' | 'stop' | 'resume'
  label: string
  disabled: boolean
}

/** true when both name the same Live Interaction of the same batch session */
export function liSameContext(a: LiContext | null | undefined, b: LiContext | null | undefined): boolean {
  if (!a || !b) {
    return a === b
  }
  return a.programId === b.programId && a.batchId === b.batchId && a.sessionId === b.sessionId && a.groupId === b.groupId
}

const LI_COORDINATOR_TABS: LiCoordinatorTab[] = ['lobby', 'deck', 'reports']

/** A, B, … for an option's position */
function optionLetter(index: number): string {
  return String.fromCharCode(65 + index)
}

/** the letters of the given option ids, in option order; an id the question doesn't have is left out */
function optionLetters(question: LiPlayQuestion, ids: string[]): string[] {
  return question.options
    .map((option, index) => ids.indexOf(option.id) >= 0 ? optionLetter(index) : '')
    .filter(letter => !!letter)
}

/** the same set of option ids, in any order */
function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every(id => b.indexOf(id) >= 0)
}

/** a completed question's position: questionIndex (B14), else its questionId looked up in the form's ids */
function summaryIndex(summary: LiPushSummary, formIds: string[]): number | null {
  if (typeof summary.questionIndex === 'number') {
    return summary.questionIndex
  }
  return liQuestionIndexFromId(summary.questionId, formIds)
}

/** a completed question's respondent as the run memory keeps it: only what the "Who responded" cards show */
function rememberedRespondent(person: LiPerson): LiPerson {
  const kept: LiPerson = { userId: person.userId, name: person.name, connected: person.connected }
  if (Array.isArray(person.choice)) {
    kept.choice = person.choice.slice()
  }
  if (typeof person.isCorrect === 'boolean') {
    kept.isCorrect = person.isCorrect
  }
  if (Array.isArray(person.words)) {
    kept.words = person.words.slice()
  }
  return kept
}

/** its Reveal sends REVEAL_ANSWER: an answer key to reveal (graded), or an open-ended question's answers (TEXT) */
function sendsReveal(question: LiPlayQuestion): boolean {
  return !!question.graded || question.type === 'TEXT'
}

/** how often "1 min ago" is refreshed */
const LI_RELATIVE_TIME_TICK_MS = 30000

/** how often the deck's "00:12 ago" times are refreshed while a question runs */
const LI_DECK_TICK_MS = 1000

/** how a server answers an event it does not know */
const UNKNOWN_EVENT_CODES = ['BAD_MESSAGE', 'UNKNOWN_EVENT']

/**
 * The Program Coordinator's run-time page (screens spec §2, §3.4): header with the Coordinator | Stage View
 * switch, the View Lobby | Question Deck | Reports tabs, the View Lobby (QR panel, launch, people joining) and the
 * Question Deck (control bar, show results, live results, the question list and the participants panel), and
 * Reports (sb-uic-li-reports), whose report this container loads through LI_PLAY_HOST.getReport whenever the tab
 * opens outside a live run (the server answers "not ended yet" until it has one), with the Download report menu
 * (sb-uic-li-report-download) beside the tabs.
 * The deck keeps a cursor, separate from the live question: Prev / Next / a list row move it, Start pushes it.
 * It owns its connection and store. Nothing connects on init: Launch validates (LAUNCH, DECK) through the host, opens
 * the socket with that pass, then sends START_SESSION if the room is still WAITING. On destroy it sends LEAVE and
 * closes.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
@Component({
  selector: 'sb-uic-li-coordinator',
  templateUrl: './li-coordinator.component.html',
  styleUrls: ['./li-coordinator.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser],
  standalone: false,
})
export class LiCoordinatorComponent implements OnInit, OnChanges, OnDestroy {
  /** which Live Interaction of which batch session */
  @Input() context: LiContext | null = null
  /** the open tab, e.g. from ?tab=; anything else opens the lobby */
  @Input() set tab(value: LiCoordinatorTab | string | null) {
    const given = LI_COORDINATOR_TABS.indexOf(value as LiCoordinatorTab) >= 0
    this.tabGiven = given
    this.activeTab.set(given ? value as LiCoordinatorTab : 'lobby')
    this.syncReport()
  }

  /** a tab was picked; the host may sync ?tab= */
  @Output() tabChange = new EventEmitter<LiCoordinatorTab>()
  /** back was confirmed (or nothing was running); the host navigates away */
  @Output() back = new EventEmitter<void>()
  /** open or focus the stage tab: the header switch, or Display QR in Stage View */
  @Output() openStage = new EventEmitter<LiOpenStage>()

  readonly config: LiPlayConfig
  readonly labels: LiPlayConfig['labels']
  readonly connection: RtsConnection

  readonly activeTab = signal<LiCoordinatorTab>('lobby')
  readonly group = signal<LiQuestionGroupDetail | null>(null)
  /** the host has answered with the form (or that it has none); until then, whether Launch applies is not known */
  readonly groupSettled = signal(false)
  /** the read says this form's run in this batch session has ended */
  readonly groupEnded = computed(() => {
    const group = this.group()
    return !!group && String(group.liveStatus || '').toUpperCase() === 'ENDED'
  })
  /** the connect key (getRtsCode): the socket's and the stage channel's; not shown */
  readonly rtsCode = signal<string | null>(null)
  /** the batch session's 6-digit join code from validate, shown under the QR */
  readonly joinCode = signal<string | null>(null)
  readonly qrUrl = signal<string | null>(null)
  /** Launch in flight: validate, the socket, then START_SESSION, until its reply */
  readonly launching = signal(false)
  /** a refresh found this tab's launched run and is rejoining it (no Launch, no START_SESSION) */
  readonly rejoining = signal(false)
  /** what this tab remembers of the run across a refresh */
  private readonly runMemory: LiRunMemory
  /** the join code could not be read */
  readonly setupFailed = signal(false)
  private readonly tick = signal(0)
  private readonly deckTick = signal(0)

  readonly tabs: { key: LiCoordinatorTab, label: string }[]

  // Question Deck
  /** the selected question (0-based): "Question n of N", the filled badge */
  readonly cursor = signal(0)
  /** off when the deck opens (no time limit); turning it on starts at the config's defaultSec (120 s unless the host sets one) */
  readonly timerOn = signal(false)
  readonly timerSec = signal(LI_PLAY_DEFAULT_TIMER.defaultSec)
  /** the deck request in flight (its button stays disabled until the reply) */
  readonly pending = signal<string | null>(null)

  // Reports
  /** getReport is in flight */
  readonly reportLoading = signal(false)
  /** the last getReport failed */
  readonly reportError = signal(false)
  /** the ended run's report, once loaded */
  readonly report = signal<LiReport | null>(null)
  /** the last getReport's refusal in words (too many requests); null: "Couldn't load the report" */
  readonly reportErrorText = signal<string | null>(null)
  /** the last getReport was refused because the run has not ended: Reports shows its empty state */
  readonly reportNotEnded = signal(false)
  /** the host has a report API (getReport); without it, ENDED shows "Reports aren't available yet" */
  readonly reportsAvailable: boolean
  /** the host can download the CSV reports (downloadReport): the tab row shows Download report on Reports */
  readonly downloadAvailable: boolean
  /** the CSV report being downloaded */
  readonly reportDownloading = signal<LiReportDownloadType | null>(null)
  /** why the last download failed */
  readonly reportDownloadError = signal<string | null>(null)
  /** who responded, through the host (getRespondents); null hides Who responded */
  readonly respondentsLoader: LiRespondentsLoader | null

  /** the form's questions as the deck shows them */
  readonly questions = computed<LiPlayQuestion[]>(() => {
    const group = this.group()
    return (group && Array.isArray(group.questions) ? group.questions : []).map((question, index) => liPlayQuestionFrom(question, index))
  })

  /** the run is (or was) on this socket: the deck's controls, results and respondents show */
  readonly launched = computed(() => this.store.status() === 'LIVE' || this.store.status() === 'PAUSED' || this.store.status() === 'ENDED')
  /**
   * "Live interaction is yet to be launched": before Launch (no socket yet) and while the room is WAITING; not for a
   * run the read says has ended
   */
  readonly deckNotLaunched = computed(() => !this.launched() && !this.ended())

  /** the not-launched hint around its View Lobby link */
  readonly lobbyHint = computed(() => {
    const parts = this.labels.deckNotLaunchedHint.split('{lobby}')
    return { before: parts[0] || '', after: parts.slice(1).join('') }
  })

  /** by question index: Currently Showing (the live one), Completed, or nothing */
  readonly statuses = computed<LiQuestionRunStatus[]>(() => {
    const live = this.store.isRunning() ? this.store.pushIndex() : null
    const completed = this.store.completedIndexes()
    return this.questions().map(question => question.index === live ? 'showing'
      : completed.indexOf(question.index) >= 0 ? 'completed' : null)
  })

  /** the cursor is on the live (or, once ended, the last) question */
  readonly cursorIsLive = computed(() => !!this.store.push() && this.store.pushIndex() === this.cursor())

  /** what this page saw of the cursor question when it ran before (B14 / client memory) */
  readonly cursorSummary = computed<LiPushSummary | null>(() => {
    const cursor = this.cursor()
    const matches = this.store.pushes().filter(summary => summaryIndex(summary, this.store.formQuestionIds()) === cursor)
    return matches.length ? matches[matches.length - 1] : null
  })

  readonly cursorQuestion = computed<LiPlayQuestion | null>(() => {
    const question = this.questions()[this.cursor()]
    if (question) {
      return question
    }
    const push = this.store.push()
    return push && this.cursorIsLive() ? liPlayQuestionFromPush(push) : null
  })

  readonly questionOfText = computed(() => {
    const total = this.questions().length
    return this.labels.questionOf
      .replace('{n}', String(total ? Math.min(this.cursor() + 1, total) : 0))
      .replace('{total}', String(total))
  })

  readonly canPrev = computed(() => this.cursor() > 0)
  readonly canNext = computed(() => this.cursor() < this.questions().length - 1)

  readonly primary = computed<LiDeckPrimary>(() => {
    const busy = !!this.pending()
    if (this.cursorIsLive() && this.store.isRunning()) {
      return this.store.answersOpen()
        ? { action: 'stop', label: this.labels.stop, disabled: busy }
        : { action: 'resume', label: this.labels.resume, disabled: busy }
    }
    const completed = this.statuses()[this.cursor()] === 'completed'
    return {
      action: 'start',
      label: this.labels.start,
      disabled: busy || this.store.status() !== 'LIVE' || !this.questions()[this.cursor()] || completed,
    }
  })

  /**
   * No Resume once the live question's Reveal Answer is done: learners have the answer, so answers stay closed. A poll
   * or word cloud has no key, so its Reveal is the final results; on the others those alone are not a reveal
   */
  readonly showPrimary = computed(() => {
    const question = this.cursorQuestion()
    if (this.primary().action !== 'resume' || !question) {
      return true
    }
    return sendsReveal(question) ? !this.store.revealed() : !this.store.resultsFinal()
  })

  /**
   * any question type (R9), live, not yet revealed, and no longer taking answers: the coordinator stopped them or the
   * time ran out (closeOnTimer stops them at 0), so the answer never shows while learners can still answer.
   * An open-ended question reveals like one with an answer key: REVEAL_ANSWER sends learners its answers.
   * A poll or word cloud has no REVEAL_ANSWER (the server answers NOT_GRADED): its Reveal shows the results to
   * learners, so it needs Show live results on and reveals once
   */
  readonly canReveal = computed(() => {
    const question = this.cursorQuestion()
    if (!this.store.isRunning() || !this.cursorIsLive() || !question || this.store.answersOpen() || this.pending()) {
      return false
    }
    if (sendsReveal(question)) {
      return !this.store.revealed()
    }
    return this.showResults() && this.store.resultsShown() && !this.store.resultsFinal()
  })

  /** Close Session shows on the last question (R14, frame 9) */
  readonly showCloseSession = computed(() => this.launched() && this.cursor() >= this.questions().length - 1)

  /** what the coordinator last set Show live results to; it carries over to the next questions. null: never set here */
  private readonly resultsChoice = signal<boolean | null>(null)

  /** Show live results is on: the coordinator's choice, or what the room says until there is one */
  readonly showResults = computed(() => {
    const choice = this.resultsChoice()
    return choice === null ? this.store.resultsShown() : choice
  })

  /** the live question's Reveal Answer is done, so Show live results no longer changes anything for it */
  private readonly resultsSettled = computed(() => this.store.revealed() || this.store.resultsFinal())

  /**
   * Show live results stays usable until Reveal Answer. After it, it is usable again once the coordinator moves to
   * another question: the change is then for the next one
   */
  readonly resultsToggleDisabled = computed(() => {
    if (!this.store.isRunning() || !this.store.push() || !!this.pending()) {
      return true
    }
    return this.resultsSettled() && this.cursorIsLive()
  })

  /** switched off, but the server still shows this question's results to learners: it does not know HIDE_RESULTS (B12) */
  readonly resultsOneWay = computed(() => !this.showResults() && this.store.resultsShown() && this.cursorIsLive())

  /** the respondents of the cursor question, newest first, with "just now", "1 min ago" (B8), redone every 30 s */
  readonly respondentRows = computed<LiRespondentRow[]>(() => {
    this.tick()
    const now = this.clock.now()
    let people: LiPerson[] = []
    if (this.cursorIsLive()) {
      people = this.store.respondents()
    } else if (this.cursorSummary()) {
      people = (this.cursorSummary() as LiPushSummary).respondents || []
    }
    return people.map(person => ({ person, time: this.clock.relative(person.joinedAt, this.labels, now) }))
  })

  /** the "Who responded" layout: option cards for a choice question, "Name: words" lines for a word cloud, else names */
  readonly respondentsLayout = computed<'groups' | 'words' | 'list'>(() => {
    const type = this.cursorQuestion() ? (this.cursorQuestion() as LiPlayQuestion).type : null
    return type === 'SINGLE' || type === 'MULTI' ? 'groups' : type === 'WORD_CLOUD' ? 'words' : 'list'
  })

  /**
   * the cursor question's answer key (option ids) for the "Who responded" cards: the form's key, else the live push's
   * (ANSWER_REVEALED / SESSION_STATE), else the completed question's summary. A poll has none, so never shows green
   */
  readonly respondentAnswerKey = computed<string[]>(() => {
    const question = this.cursorQuestion()
    if (!question || question.mode === 'POLL' || (question.type !== 'SINGLE' && question.type !== 'MULTI')) {
      return []
    }
    if (question.correctIds.length) {
      return question.correctIds
    }
    if (this.cursorIsLive()) {
      return liCorrectIds(question.options, this.store.correct())
    }
    const summary = this.cursorSummary()
    return summary ? liCorrectIds(question.options, summary.correct || null) : []
  })

  /** the answer key as letters, for the verdict view's "Correct answer: A + B" line */
  readonly respondentAnswerKeyLetters = computed<string[]>(() => {
    const question = this.cursorQuestion()
    const key = this.respondentAnswerKey()
    return question ? optionLetters(question, key) : []
  })

  /**
   * graded multiple choice with an answer key: always the ✓ Correct / ✕ Incorrect groups, live from the first answer
   * (no reveal needed, the coordinator knows the key) and on a completed question; single choice and polls: one card
   * per option
   */
  readonly respondentsMode = computed<LiRespondentGroupsMode>(() => {
    const question = this.cursorQuestion()
    const verdict = !!question && question.type === 'MULTI' && question.mode !== 'POLL'
      && this.respondentAnswerKey().length > 0
    return verdict ? 'verdict' : 'options'
  })

  /**
   * the "Who responded" cards of a choice question, from the same people as respondentRows (live: the store; completed:
   * the summary). Options mode: one card per option, empty ones included; a person shows under every option they
   * chose and an unknown option id is ignored here (still counted above). Verdict mode: the Correct and Incorrect
   * groups; isCorrect comes from the server, or, when null, from comparing the choice with the key
   */
  readonly respondentGroups = computed<LiRespondentGroup[]>(() => {
    const question = this.cursorQuestion()
    if (!question || (question.type !== 'SINGLE' && question.type !== 'MULTI')) {
      return []
    }
    const rows = this.respondentRows()
    const key = this.respondentAnswerKey()
    if (this.respondentsMode() === 'verdict') {
      // as in options mode, a row with no choice and no server verdict shows on no card (still counted above)
      const judged = rows.filter(row => (row.person.choice || []).length > 0 || typeof row.person.isCorrect === 'boolean')
      const verdictRows: LiRespondentGroupRow[] = judged.map(row => {
        const choice = row.person.choice || []
        const verdict = typeof row.person.isCorrect === 'boolean' ? row.person.isCorrect : sameIds(choice, key)
        return { ...row, letters: optionLetters(question, choice).join(', '), verdict }
      })
      const right = verdictRows.filter(row => row.verdict)
      const wrong = verdictRows.filter(row => !row.verdict)
      return [
        { id: 'correct', kind: 'correct', text: this.labels.respondentsCorrect, correct: true, count: right.length, rows: right },
        { id: 'incorrect', kind: 'incorrect', text: this.labels.respondentsIncorrect, correct: false, count: wrong.length,
          rows: wrong },
      ]
    }
    return question.options.map((option, index) => {
      const chosen = rows.filter(row => (row.person.choice || []).indexOf(option.id) >= 0)
      return {
        id: option.id,
        kind: 'option' as const,
        letter: optionLetter(index),
        text: liOptionImageAlt(option.text, index, this.labels.optionImageAlt),
        correct: key.indexOf(option.id) >= 0,
        count: chosen.length,
        rows: chosen,
      }
    })
  })

  /** "{n} people responded": the header of the panel, above the respondents when B8 lists them */
  readonly respondedCountText = computed(() => {
    const listed = this.config.features.respondents ? this.respondentRows().length : 0
    const count = Math.max(this.cardCounts().responded, listed)
    return count === 1 ? this.labels.respondedCountOne : this.labels.respondedCount.replace('{n}', String(count))
  })

  private readonly cardCounts = computed(() => {
    if (this.cursorIsLive()) {
      return { responded: this.store.responded() }
    }
    const summary = this.cursorSummary()
    return { responded: summary && typeof summary.total === 'number' ? summary.total : 0 }
  })

  /** the live results card for the cursor question: live, completed (read-only) or not run yet (empty bars) */
  readonly card = computed<LiLiveResultsCardState>(() => {
    this.deckTick()
    const question = this.cursorQuestion()
    const options: LiLiveCardOptions = {
      labels: this.labels,
      endingSoonSec: this.config.endingSoonSec,
      clockOffset: this.clock.offsetMs,
      now: this.clock.now(),
      showNames: true,
    }
    if (this.cursorIsLive()) {
      return liLiveCardState(question, liLiveCardValues(this.store), options)
    }
    const base = liEmptyCardState(question, this.store.connected(), options)
    let timerSec: number | null | undefined
    if (this.cursorSummary()) {
      const summary = this.cursorSummary()!
      const correct = liCorrectIds(question ? question.options : [], summary.correct || null)
      Object.assign(base, {
        responded: typeof summary.total === 'number' ? summary.total : 0,
        status: { kind: 'completed', label: this.labels.completed },
        results: summary.results || null,
        revealed: !!summary.revealed,
        correctIds: correct.length ? correct : base.correctIds,
        textItems: liTextAnswerItems(summary.textAnswers || [], options.now, this.labels),
        resultsClosed: true,
      })
      timerSec = undefined
    } else {
      timerSec = this.timerOn() ? this.timerSec() : null
      if (question && this.store.isRunning()) {
        base.status = { kind: 'waiting', label: this.labels.preview }
      }
    }
    base.meta = liCardMeta(question, base.responded, timerSec, this.labels)
    return base
  })

  /**
   * When the selected question is not the one learners see: "Learners still see Q1. Press Start to show Q2." for a
   * question not run yet, "Q1 is completed. Learners still see Q3." for a completed one; null otherwise
   */
  readonly cursorHint = computed<string | null>(() => {
    if (!this.store.isRunning() || !this.store.push() || this.cursorIsLive()) {
      return null
    }
    const live = this.store.pushIndex()
    if (live === null) {
      return null
    }
    const template = this.statuses()[this.cursor()] === 'completed' ? this.labels.completedHint : this.labels.previewHint
    return template.replace(/\{live\}/g, String(live + 1)).replace(/\{n\}/g, String(this.cursor() + 1))
  })

  readonly questionCount = computed(() => {
    const group = this.group()
    if (!group) {
      return null
    }
    if (typeof group.questionCount === 'number') {
      return group.questionCount
    }
    return group.questions ? group.questions.length : null
  })

  /** the QR is sharp only while the run is LIVE or PAUSED */
  readonly qrBlurred = computed(() => !this.store.isRunning())
  /**
   * The run has ended: SESSION_ENDED on the socket, or the question group read says ENDED (a run that ended before
   * this page opened, which LAUNCH would only be refused for), unless this socket has it running
   */
  readonly ended = computed(() => {
    const status = this.store.status()
    return status === 'ENDED' || (this.groupEnded() && status !== 'LIVE' && status !== 'PAUSED')
  })
  /**
   * Launch is offered before any socket (it validates, then connects) and on an open room still WAITING (a START_SESSION
   * that failed); not while connecting, once running, or after the socket gave up (the banner's Retry reconnects)
   */
  /**
   * Over the blurred QR, in place of Launch, on any day but the session's (the date only, never the time): "can be
   * launched only on the session day (Dec 22, 2026)". null on the session day, without a session date, once the run
   * has ended, and while it runs (a run started before midnight keeps going).
   */
  readonly notSessionDayMessage = computed(() => {
    const sessionDate = (this.group() || {} as LiQuestionGroupDetail).sessionDate
    if (this.ended() || this.store.isRunning() || liIsSessionDay(sessionDate, this.clock.now())) {
      return null
    }
    const day = liSessionDay(sessionDate)
    return day ? this.labels.notSessionDay.replace('{date}', formatDate(day, 'MMM dd, yyyy', 'en-US')) : null
  })

  /**
   * The batch has no learners, so nobody could join: Launch and Stage View are not shown. false when the host
   * gives no count, once the run has ended, and while it runs.
   */
  readonly noBatchLearners = computed(() =>
    (this.group() || {} as LiQuestionGroupDetail).batchLearnerCount === 0 && !this.ended() && !this.store.isRunning())

  /**
   * Launch and Stage View (the header's switch, Display QR in Stage View) are of use: the run can be launched, or is
   * running. Not while the form loads: its session day and learner count decide.
   */
  readonly stageOffered = computed(() => (this.groupSettled() || this.store.isRunning())
    && !this.notSessionDayMessage() && !this.noBatchLearners())

  readonly canLaunch = computed(() => {
    if (!this.rtsCode() || this.launching() || this.ended() || !this.stageOffered()) {
      return false
    }
    const connection = this.store.connection()
    if (connection === 'open') {
      return this.store.status() === 'WAITING'
    }
    return connection === 'idle'
  })

  readonly statusPill = computed<{ kind: LiStatusPillKind, label: string } | null>(() => {
    if (this.ended()) {
      return { kind: 'ended', label: this.labels.ended }
    }
    switch (this.store.status()) {
      case 'WAITING': return { kind: 'waiting', label: this.labels.waiting }
      case 'LIVE': return { kind: 'live', label: this.labels.live }
      case 'PAUSED': return { kind: 'paused', label: this.labels.paused }
      case 'ENDED': return { kind: 'ended', label: this.labels.ended }
      // no socket yet (before Launch): not started
      default: return this.store.connection() === 'idle' ? { kind: 'waiting', label: this.labels.waiting } : null
    }
  })

  readonly banner = computed<LiCoordinatorBanner | null>(() => {
    if (this.setupFailed() || this.store.connectionProblem() === 'UNREACHABLE') {
      return { tone: 'error', text: this.labels.unreachable, action: this.labels.retry }
    }
    if (this.store.connectionProblem() === 'FULL') {
      return { tone: 'error', text: this.labels.sessionFull, action: null }
    }
    if (this.store.connection() === 'reconnecting') {
      return { tone: 'warn', text: this.labels.reconnecting, action: null }
    }
    if (this.store.connection() === 'connecting') {
      return { tone: 'info', text: this.labels.connecting, action: null }
    }
    return null
  })

  readonly rows = computed<LiLobbyRow[]>(() => {
    this.tick()
    const now = this.clock.now()
    return this.store.participants().map(person => ({
      person,
      time: this.clock.relative(person.joinedAt, this.labels, now),
      chip: person.connected ? 'joined' : 'left',
      chipLabel: person.connected ? this.labels.joined : this.labels.left,
    }))
  })

  private started = false
  /** a tab was asked for (?tab=) or picked: a run that has ended then does not switch to Reports by itself */
  private tabGiven = false
  private destroyed = false
  /** the open "+N more" dialog, closed with the coordinator */
  private respondentsDialog: MatDialogRef<LiRespondentsDialogComponent> | null = null
  /** the read's LIVE was acted on once for this run (rejoin), so a failed rejoin leaves Launch in place */
  private liveRejoinTried = false
  private readonly subs = new Subscription()
  /** the work for the current context; dropped when the context changes */
  private runSubs = new Subscription()
  /** bumped when the context changes, so replies for the old room are ignored */
  private run = 0
  /** Launch opened the socket: on its SESSION_STATE, START_SESSION if the room is WAITING */
  private startOnOpen = false
  /** the coordinator agreed to leave (or ended the run): later asks, e.g. the host's route guard, say yes at once */
  private leaveApproved = false
  private tickTimer: any = null

  private lastPushId: string | null = null
  private deckTimer: any = null
  /** the push and deadline this page last closed with reason TIMER */
  private timerStoppedKey: string | null = null
  /**
   * The deadline this page last asked for on the open push (a timer change while answers are open), so quick +10s add
   * up before the server's new endsAt comes back. Dropped on a new push, a resume, a stop or a failed change.
   */
  private extendedEnd: { pushId: string, endMs: number, totalSec: number } | null = null
  /** Reports is open outside a live run: the report loads when this turns true */
  private reportWanted = false
  /** the run status syncReport last saw, to load again when the run ends with Reports open */
  private reportStatus: LiRunStatus | null = null
  private reportSub: Subscription | null = null
  private downloadSub: Subscription | null = null

  constructor(
    readonly store: RtsSessionStore,
    private readonly clock: LiClock,
    private readonly stageChannel: LiStageChannel,
    private readonly dialog: MatDialog,
    private readonly snackBar: MatSnackBar,
    private readonly zone: NgZone,
    private readonly telemetry: LiTelemetry,
    private readonly user: LiCurrentUser,
    @Inject(LI_PLAY_HOST) private readonly host: LiPlayHost,
    @Optional() @Inject(LIVE_INTERACTION_PLAY_CONFIG) configInput: LiPlayConfigInput | null,
    @Optional() @Inject(LI_RTS_CONNECTION_FACTORY) connectionFactory: LiRtsConnectionFactory | null,
    @Optional() @Inject(LI_RUN_MEMORY) runMemory: LiRunMemory | null,
  ) {
    this.runMemory = runMemory || new LiRunMemory()
    this.config = resolveLiPlayConfig(configInput)
    this.labels = this.config.labels
    this.tabs = [
      { key: 'lobby', label: this.labels.tabLobby },
      { key: 'deck', label: this.labels.tabDeck },
      { key: 'reports', label: this.labels.tabReports },
    ]
    this.timerSec.set(this.config.timer.defaultSec)
    // the server names questions by their stored id: the form says where each one is
    this.store.bindQuestionIds(() => this.questions().map(question => question.questionId))
    this.reportsAvailable = !!host && typeof host.getReport === 'function'
    this.downloadAvailable = this.reportsAvailable && !!host && typeof host.downloadReport === 'function'
    this.respondentsLoader = host && typeof host.getRespondents === 'function'
      ? (questionIndex: number, optionId?: string) => this.loadRespondents(questionIndex, optionId)
      : null
    // the deck's socket: COORDINATOR, as the signed-in user (query mode puts both in the URL)
    this.connection = (connectionFactory || liSocketConnectionFactory)({
      host, config: this.config, role: 'COORDINATOR', view: 'DECK', user: () => this.user.get(),
    })
    this.store.attach(this.connection)
    this.subs.add(this.store.errors$.subscribe(error => this.toast(error.message || error.code)))
    // after the store's own subscription, so the state already has the frame
    this.subs.add(this.connection.events$.subscribe(frame => {
      this.followLivePush(frame)
      this.syncReport()
      if (frame.event === 'SESSION_STATE') {
        this.onLaunchConnected()
      }
      this.rememberRun()
    }))
    this.subs.add(this.connection.closed$.subscribe(info => this.onLaunchClosed(info)))
  }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['context']
    if (!change) {
      return
    }
    if (this.started && !change.firstChange && !liSameContext(change.previousValue, change.currentValue)) {
      this.resetRun()
    }
    this.start()
  }

  ngOnInit(): void {
    this.start()
    // outside Angular, so the page counts as stable (tests, whenStable) between ticks
    this.zone.runOutsideAngular(() => {
      this.tickTimer = setInterval(() => this.zone.run(() => this.tick.update(value => value + 1)), LI_RELATIVE_TIME_TICK_MS)
      this.deckTimer = setInterval(() => {
        if (this.activeTab() === 'deck' && this.store.push() && this.store.isRunning()) {
          this.zone.run(() => this.deckTick.update(value => value + 1))
        }
        this.closeOnTimer()
      }, LI_DECK_TICK_MS)
    })
  }

  ngOnDestroy(): void {
    this.destroyed = true
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    if (this.deckTimer) {
      clearInterval(this.deckTimer)
      this.deckTimer = null
    }
    this.subs.unsubscribe()
    this.runSubs.unsubscribe()
    this.dropReportLoad()
    this.dropDownload()
    if (this.respondentsDialog) {
      this.respondentsDialog.close()
      this.respondentsDialog = null
    }
    // leaving the page (not a refresh, which never gets here): nothing to rejoin
    this.runMemory.clear(this.rtsCode())
    this.connection.leave()
    this.store.detach()
    this.stageChannel.close()
  }

  /** a tab was picked: the header's tabs, or a link to one from the lobby or the deck (`from`, for telemetry) */
  /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
  currentUser(): LiPlayUser | null {
    return this.user.get()
  }

  selectTab(tab: LiCoordinatorTab, from: LiTelemetryScreen = 'header'): void {
    if (tab !== this.activeTab()) {
      this.telemetry.interact(from, liTabAction(tab))
      this.tabGiven = true
      this.activeTab.set(tab)
      this.tabChange.emit(tab)
      this.syncReport()
    }
  }

  onViewChange(view: LiPlayView): void {
    if (view === 'stage') {
      this.telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewStage)
      this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'switch' })
    }
  }

  /** Display QR in Stage View: the host opens or focuses the stage tab, which is told to show the QR */
  displayQrInStage(): void {
    this.telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.displayQrStage)
    this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'qr' })
    this.stageChannel.post('SHOW_QR')
  }

  /** Back asks first while the run is live (R12); leaving sends LEAVE when the page is destroyed */
  onBack(): void {
    this.confirmLeave().subscribe(leave => {
      if (leave) {
        this.back.emit()
      }
    })
  }

  /**
   * Whether leaving now would drop a live run (LIVE, PAUSED, or a launch in flight) that the coordinator has not
   * agreed to leave. A host reads it for the browser's own refresh / close prompt (beforeunload).
   */
  get leaveNeedsConfirm(): boolean {
    return !this.leaveApproved && (this.store.isRunning() || this.launching())
  }

  /**
   * Asks before leaving a live run (R12), for Back and for a host's route guard (browser back, other navigation):
   * Stay; Leave (the run carries on while another coordinator is in it, otherwise it ends); or End for everyone
   * (END_SESSION). Emits true when the page may go. Without a live run, or once agreed, it says yes at once.
   */
  confirmLeave(): Observable<boolean> {
    if (!this.leaveNeedsConfirm) {
      return of(true)
    }
    const run = this.run
    return new Observable<boolean>(subscriber => {
      const done = (leave: boolean) => {
        if (leave) {
          this.leaveApproved = true
        }
        subscriber.next(leave)
        subscriber.complete()
      }
      const sub = this.openDialog({
        iconName: 'warning',
        type: 'warning',
        description: this.labels.leaveConfirm,
        confirmLabel: this.labels.leaveConfirmYes,
        cancelLabel: this.labels.leaveStay,
        extraLabel: this.labels.leaveEndForAll,
      }).subscribe(result => {
        // Escape or a backdrop click stays, as Stay does
        this.telemetry.interact('leave-dialog', result === true ? LI_TELEMETRY_ACTIONS.leave
          : result === 'extra' ? LI_TELEMETRY_ACTIONS.leaveEndAll : LI_TELEMETRY_ACTIONS.leaveStay)
        if (result !== 'extra') {
          done(result === true)
          return
        }
        this.connection.request('END_SESSION', {}).then(
          () => done(true),
          (error: RtsRequestError) => {
            if (run === this.run && !this.destroyed) {
              this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed)
            }
            done(false)
          },
        )
      })
      return () => sub.unsubscribe()
    })
  }

  /**
   * Launch Live Interaction: confirm, then validate (LAUNCH, DECK), open the socket with its pass and START_SESSION;
   * the button spins until the reply. On an open room still WAITING, only START_SESSION is sent again.
   */
  launch(): void {
    if (!this.canLaunch()) {
      return
    }
    this.confirm(this.labels.launchConfirm, this.labels.launchConfirmYes, 'primary', 'play_circle').subscribe(confirmed => {
      if (confirmed && this.canLaunch()) {
        this.telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)
        if (this.store.connection() === 'open') {
          this.startSession()
        } else {
          this.validateAndConnect()
        }
      }
    })
  }

  viewReport(): void {
    this.selectTab('reports', 'lobby')
  }

  /** Download report waits while the run is live: the server refuses then */
  downloadDisabled(): boolean {
    const status = this.store ? this.store.status() : null
    return status === 'LIVE' || status === 'PAUSED'
  }

  /** Retry after "Couldn't load the report" */
  retryReport(): void {
    this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRetry)
    this.loadReport()
  }

  /** a Download report option: the host fetches the CSV and the browser saves it; one download at a time */
  downloadReport(type: LiReportDownloadType): void {
    const context = this.context
    const host = this.host
    if (this.destroyed || !context || !host || typeof host.downloadReport !== 'function' || this.reportDownloading()
      || this.downloadDisabled()) {
      return
    }
    this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportDownload, { pageid: type })
    const run = this.run
    this.reportDownloading.set(type)
    this.reportDownloadError.set(null)
    const done = (error: any, failed: boolean) => {
      if (run !== this.run || this.destroyed || this.reportDownloading() !== type) {
        return
      }
      this.downloadSub = null
      this.reportDownloading.set(null)
      this.reportDownloadError.set(failed ? this.reportRefusalText(error) || this.labels.downloadFailed : null)
    }
    try {
      this.downloadSub = host.downloadReport(context, type).pipe(take(1)).subscribe({
        error: error => done(error, true),
        complete: () => done(null, false),
      })
    } catch (error) {
      done(error, true)
    }
  }

  /** a report card's Who responded drill-down: telemetry only, the card loads its own respondents */
  onReportAction(event: LiReportAction): void {
    if (!event || typeof event.questionIndex !== 'number') {
      return
    }
    const target = liQuestionTarget(event.questionIndex)
    switch (event.action) {
      case 'open':
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRespondentsOpen, { target })
        break
      case 'close':
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRespondentsClose, { target })
        break
      case 'option':
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportOption, { target, pageid: event.optionId })
        break
      case 'retry':
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRetry, { target, pageid: event.optionId })
        break
    }
  }

  /** Retry after "Can't reach live service" */
  retry(): void {
    if (this.setupFailed() || !this.rtsCode()) {
      this.setupFailed.set(false)
      this.started = false
      this.start()
      return
    }
    this.connection.retry()
  }

  // Question Deck

  prev(): void {
    this.moveCursor(this.cursor() - 1, LI_TELEMETRY_ACTIONS.prev)
  }

  next(): void {
    this.moveCursor(this.cursor() + 1, LI_TELEMETRY_ACTIONS.next)
  }

  /** moves the cursor only; nothing is sent */
  selectQuestion(index: number): void {
    this.moveCursor(index, LI_TELEMETRY_ACTIONS.selectQuestion)
  }

  /** Start pushes the cursor question; on the live question the same button stops and resumes its answers */
  onPrimary(): void {
    const primary = this.primary()
    if (primary.disabled) {
      return
    }
    if (primary.action === 'start') {
      this.startQuestion()
      return
    }
    const push = this.store.push()
    if (!push) {
      return
    }
    this.telemetry.interact('question-deck', primary.action === 'stop' ? LI_TELEMETRY_ACTIONS.stopAnswers
      : LI_TELEMETRY_ACTIONS.resumeAnswers, { target: liQuestionTarget(this.cursor()) })
    if (primary.action === 'stop') {
      this.extendedEnd = null
      this.deckRequest('STOP_ANSWERS', { pushId: push.pushId, reason: 'BY_COORDINATOR' })
    } else {
      const data: any = { pushId: push.pushId }
      if (this.timerOn()) {
        data.timerSec = this.timerSec()
      }
      this.extendedEnd = null
      this.deckRequest('RESUME_ANSWERS', data, () => {
        this.store.setPushTimer(push.pushId, data.timerSec !== undefined ? data.timerSec : null)
      })
    }
  }

  /**
   * Reveal Answer: the correct option turns green on the coordinator's screens; learners see the reveal only while
   * Show live results on learners' device is on (R8, R9). An open-ended question's Reveal sends learners its answers
   * (ANSWER_REVEALED.answers). A poll or word cloud has nothing to reveal: showing the results again after answers
   * closed is its Reveal, and learners see the results only then
   */
  reveal(): void {
    const push = this.store.push()
    const question = this.cursorQuestion()
    if (this.canReveal() && push && question) {
      this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.revealAnswer)
      const pushId = push.pushId
      if (!sendsReveal(question)) {
        this.deckRequest('SHOW_RESULTS', { pushId })
      } else if (this.showResults()) {
        // learners hold the counts of the moment Show results went on (often before anyone answered); answers are
        // closed now, so showing them again sends every learner the final counts just before the answer
        this.deckRequest('SHOW_RESULTS', { pushId }, () => {
          const live = this.store.push()
          if (live && live.pushId === pushId && !this.store.revealed()) {
            this.deckRequest('REVEAL_ANSWER', { pushId })
          }
        })
      } else {
        this.deckRequest('REVEAL_ANSWER', { pushId })
      }
    }
  }

  /**
   * Show live results on learners' device: on → SHOW_RESULTS; off → HIDE_RESULTS, so learners stop waiting for the
   * reveal at once. A server without B12 refuses HIDE_RESULTS as unknown: the switch still goes off, for the next
   * questions. The choice carries over to those; once the live question is revealed, only those change
   */
  toggleResults(): void {
    const push = this.store.push()
    if (this.resultsToggleDisabled() || !push) {
      return
    }
    const on = !this.showResults()
    this.telemetry.interact('question-deck', on ? LI_TELEMETRY_ACTIONS.showResults : LI_TELEMETRY_ACTIONS.hideResults)
    const shown = this.store.resultsShown()
    const settled = this.resultsSettled()
    if (on && !shown && !settled) {
      // on only once the server took it: a failed request leaves the switch off
      this.deckRequest('SHOW_RESULTS', { pushId: push.pushId }, () => this.chooseResults(true))
    } else if (!on && shown && !settled) {
      this.deckRequest('HIDE_RESULTS', { pushId: push.pushId }, () => this.chooseResults(false), error => {
        const unknown = !!error && UNKNOWN_EVENT_CODES.indexOf(error.code) >= 0
        if (unknown) {
          this.chooseResults(false)
        }
        return unknown
      })
    } else {
      this.chooseResults(on)
    }
  }

  private chooseResults(on: boolean): void {
    this.resultsChoice.set(on)
    this.rememberRun()
  }

  onTimerEnabled(enabled: boolean): void {
    if (enabled !== this.timerOn()) {
      this.telemetry.interact('question-deck', enabled ? LI_TELEMETRY_ACTIONS.timerOn : LI_TELEMETRY_ACTIONS.timerOff)
    }
    const wasOn = this.timerOn()
    this.timerOn.set(enabled)
    if (enabled !== wasOn) {
      this.timerChanged(enabled ? null : 0)
    }
  }

  onTimerSeconds(seconds: number): void {
    const { minSec, maxSec } = this.config.timer
    const value = Math.min(maxSec, Math.max(minSec, seconds))
    if (value !== this.timerSec()) {
      this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.timerChange, { pageid: String(value) })
    }
    const previous = this.timerSec()
    this.timerSec.set(value)
    if (value !== previous && this.timerOn()) {
      this.timerChanged(value - previous)
    }
  }

  /** Close Session: confirm, then END_SESSION for everyone */
  closeSession(): void {
    if (!this.launched() || this.ended() || this.pending()) {
      return
    }
    const run = this.run
    this.confirm(this.labels.closeSessionConfirm, this.labels.closeSessionConfirmYes, 'warning', 'stop_circle')
      .subscribe(confirmed => {
        // the room may have changed while the dialog was open
        if (confirmed && run === this.run && !this.ended()) {
          this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.closeSession)
          this.deckRequest('END_SESSION', {})
        }
      })
  }

  trackByRespondent(_index: number, row: LiRespondentRow): string {
    return row.person.userId
  }

  /** "+N more" on a "Who responded" card: everyone in that group, as a snapshot of when it opened */
  openRespondents(group: LiRespondentGroup): void {
    this.respondentsDialog = this.dialog.open<LiRespondentsDialogComponent, LiRespondentsDialogData>(
      LiRespondentsDialogComponent, {
        width: '420px',
        autoFocus: false,
        ariaLabelledBy: 'li-rd-title',
        data: { group, labels: this.labels },
      })
  }

  trackByTab(_index: number, tab: { key: LiCoordinatorTab }): string {
    return tab.key
  }

  trackByUser(_index: number, row: LiLobbyRow): string {
    return row.person.userId
  }

  private start(): void {
    const context = this.context
    if (this.started || this.destroyed || !context) {
      return
    }
    this.started = true
    this.telemetry.setContext(context)
    if (this.group()) {
      this.groupSettled.set(true)
    } else {
      this.runSubs.add(this.host.getQuestionGroup(context.programId, context.groupId).pipe(take(1)).subscribe({
        next: group => this.onGroup(group || null),
        error: () => this.onGroup(null),
        // completed without a form
        complete: () => this.groupSettled.set(true),
      }))
    }
    this.runSubs.add(this.host.getRtsCode(context).pipe(take(1)).subscribe({
      next: code => code ? this.onRtsCode(code) : this.setupFailed.set(true),
      error: () => this.setupFailed.set(true),
    }))
  }

  /** the form from the read; a run it says has ended opens on Reports, unless a tab was asked for */
  private onGroup(group: LiQuestionGroupDetail | null): void {
    this.group.set(group)
    this.groupSettled.set(true)
    if (this.groupEnded() && this.ended() && !this.tabGiven && this.activeTab() === 'lobby') {
      this.activeTab.set('reports')
      this.tabChange.emit('reports')
      this.syncReport()
    }
    this.rejoinLiveRun()
  }

  private onRtsCode(code: string): void {
    if (this.destroyed) {
      return
    }
    // the key only: the socket waits for Launch (validate first), and the QR comes with validate
    this.rtsCode.set(code)
    this.stageChannel.open(code)
    this.resumeFromMemory(code)
    this.rejoinLiveRun()
  }

  /**
   * The read says the run is already live (launched from another tab or device, or this tab's memory is gone): the
   * coordinator rejoins at once, as after a refresh, instead of showing Launch. Waits for both the read and the key.
   */
  private rejoinLiveRun(): void {
    const status = String((this.group() || {} as LiQuestionGroupDetail).liveStatus || '').toUpperCase()
    if (this.liveRejoinTried || (status !== 'LIVE' && status !== 'PAUSED') || !this.rtsCode()) {
      return
    }
    this.liveRejoinTried = true
    if (this.store.connection() !== 'open' && !this.launching() && !this.rejoining()) {
      this.rejoining.set(true)
      this.validateAndConnect()
    }
  }

  /**
   * After a refresh: the completed questions this tab saw come back (SESSION_STATE carries only the current one), and
   * a run this tab launched is rejoined at once, as the server waits for its coordinator (PAUSED) and resumes the
   * room when the deck reconnects. The room's state then comes from SESSION_STATE: LIVE / PAUSED carry on, ENDED
   * shows the end.
   */
  private resumeFromMemory(code: string): void {
    const memory = this.runMemory.read(code)
    if (!memory) {
      return
    }
    this.store.restorePushes(memory.roomId, memory.pushes)
    this.resultsChoice.set(memory.showResults)
    if (memory.launched && this.store.connection() !== 'open' && !this.launching()) {
      this.rejoining.set(true)
      this.validateAndConnect()
    }
  }

  /**
   * Keeps the tab's memory of the run in step: launched while it is LIVE or PAUSED, with the completed questions;
   * forgotten once it has ended
   */
  private rememberRun(): void {
    const code = this.rtsCode()
    const status = this.store.status()
    if (status === 'ENDED') {
      this.runMemory.clear(code)
      return
    }
    if (status === 'LIVE' || status === 'PAUSED') {
      // what the deck shows read-only. SESSION_STATE.questions carries no names (protocol §6.1), so the completed
      // questions' "Who responded" cards survive a refresh only from here: just what the cards show is kept
      const pushes = this.store.pushes().map(summary => {
        const kept = { ...summary }
        if (Array.isArray(summary.respondents)) {
          kept.respondents = summary.respondents.map(rememberedRespondent)
        }
        return kept
      })
      this.runMemory.write(code, {
        roomId: this.store.state().roomId, launched: true, pushes, showResults: this.resultsChoice(),
      })
    }
  }

  /** Launch's validate (LAUNCH, DECK); on success the join code and QR, then the socket with that pass */
  private validateAndConnect(): void {
    const code = this.rtsCode()
    if (!code) {
      return
    }
    const run = this.run
    this.launching.set(true)
    this.runSubs.add(this.host.join(code, { role: 'COORDINATOR', view: 'DECK' }).pipe(take(1)).subscribe({
      next: (join: RtsJoinResult) => {
        if (run !== this.run || this.destroyed) {
          return
        }
        if (!join || !join.pass) {
          this.launchFailed('')
          return
        }
        this.joinCode.set(join.rtsCode || null)
        if (join.qrImage) {
          this.qrUrl.set(join.qrImage)
        } else {
          this.runSubs.add(this.host.getQrImageUrl(join.rtsCode || code).pipe(take(1)).subscribe({
            next: url => this.qrUrl.set(url || null),
            error: () => this.qrUrl.set(null),
          }))
        }
        this.startOnOpen = true
        this.connection.connect(code, join)
      },
      error: (error: any) => {
        if (run === this.run && !this.destroyed) {
          const message = liValidateErrorMessage(error)
          if (liJoinErrorCode(error).replace(/^RTS_/, '') === 'RUN_ENDED') {
            // connect says this run is over (RTS_RUN_ENDED, as an error or a 200 liveStatus): the ended view, with
            // connect's message; no socket. A closed batch keeps the lobby and its message, as before
            this.markGroupEnded()
          }
          if (this.rejoining()) {
            // the remembered run could not be rejoined (ended, or no longer ours): the lobby, with Launch, and
            // connect's message when it gave one
            this.rejoining.set(false)
            this.runMemory.clear(code)
            this.startOnOpen = false
            this.launching.set(false)
            this.toast(message)
            return
          }
          this.launchFailed(message)
        }
      },
    }))
  }

  /** the socket Launch opened is in: start the room if it is still WAITING (another coordinator may have) */
  private onLaunchConnected(): void {
    if (!this.startOnOpen) {
      return
    }
    this.startOnOpen = false
    this.rejoining.set(false)
    if (this.store.status() === 'WAITING') {
      this.startSession()
    } else {
      this.launching.set(false)
    }
  }

  /** the socket Launch opened could not get in (gave up, or a stop code): Launch is offered again */
  private onLaunchClosed(info: RtsCloseInfo): void {
    if (this.startOnOpen && info && !info.willRetry) {
      this.startOnOpen = false
      this.launching.set(false)
      if (this.rejoining()) {
        this.rejoining.set(false)
        this.runMemory.clear(this.rtsCode())
      }
    }
  }

  /** the read's status as ENDED (connect said the run is over), so the screen shows the end */
  private markGroupEnded(): void {
    const group = this.group()
    if (group && String(group.liveStatus || '').toUpperCase() !== 'ENDED') {
      this.group.set({ ...group, liveStatus: 'ENDED' })
    }
  }

  private launchFailed(message: string): void {
    this.startOnOpen = false
    this.launching.set(false)
    this.toast(message || this.labels.launchFailed)
  }

  /** another room: leave this one, clear what belongs to it, and start again */
  private resetRun(): void {
    this.run += 1
    this.runSubs.unsubscribe()
    this.runSubs = new Subscription()
    this.connection.leave()
    this.stageChannel.close()
    this.group.set(null)
    this.groupSettled.set(false)
    this.rtsCode.set(null)
    this.joinCode.set(null)
    this.qrUrl.set(null)
    this.setupFailed.set(false)
    this.launching.set(false)
    this.startOnOpen = false
    this.store.reset()
    this.telemetry.setContext(null)
    this.started = false
    this.liveRejoinTried = false
    this.cursor.set(0)
    this.pending.set(null)
    this.resultsChoice.set(null)
    this.extendedEnd = null
    this.lastPushId = null
    this.leaveApproved = false
    this.dropReportLoad()
    this.dropDownload()
    this.reportWanted = false
    this.reportStatus = null
    this.report.set(null)
    this.reportError.set(false)
    this.reportErrorText.set(null)
    this.reportNotEnded.set(false)
    this.reportLoading.set(false)
    this.reportDownloading.set(null)
    this.reportDownloadError.set(null)
  }

  /**
   * The report loads each time Reports opens, unless the run is LIVE or PAUSED (the server always refuses then).
   * The store's status is not trusted beyond that: on a fresh page nothing has connected, so the run may well have
   * ended; the server answers, and "not ended yet" shows the empty state. With the tab open, the report loads again
   * when the run turns ENDED and none is shown yet.
   */
  private syncReport(): void {
    if (!this.store) {
      return
    }
    const status = this.store.status()
    const wanted = this.activeTab() === 'reports' && status !== 'LIVE' && status !== 'PAUSED'
    const turnedOn = wanted && !this.reportWanted
    const ended = wanted && !turnedOn && status === 'ENDED' && this.reportStatus !== 'ENDED' && !this.report()
    this.reportWanted = wanted
    this.reportStatus = status
    if (turnedOn || ended) {
      this.loadReport()
    }
  }

  /** getReport for this run; a newer load replaces one in flight */
  private loadReport(): void {
    const context = this.context
    const host = this.host
    if (this.destroyed || !context || !host || typeof host.getReport !== 'function') {
      return
    }
    this.dropReportLoad()
    const run = this.run
    this.report.set(null)
    this.reportError.set(false)
    this.reportErrorText.set(null)
    this.reportNotEnded.set(false)
    this.reportDownloadError.set(null)
    this.reportLoading.set(true)
    const done = (report: LiReport | null, failed: boolean, error?: any) => {
      if (run !== this.run || this.destroyed || !this.reportLoading()) {
        return
      }
      this.reportLoading.set(false)
      this.reportError.set(failed)
      this.reportNotEnded.set(failed && liReportRefusal(error) === 'NOT_ENDED')
      this.reportErrorText.set(failed ? this.reportRefusalText(error) : null)
      this.report.set(failed ? null : report || { questions: [] })
    }
    try {
      const roomId = this.store.state().roomId
      const source = roomId ? host.getReport(context, roomId) : host.getReport(context)
      this.reportSub = source.pipe(take(1)).subscribe({
        next: report => done(report && Array.isArray(report.questions) ? report : { ...(report || {}), questions: [] }, false),
        error: error => done(null, true, error),
        // completed without a report: an empty one
        complete: () => done({ questions: [] }, false),
      })
    } catch (error) {
      done(null, true, error)
    }
  }

  /** a Reports call's refusal in the screen's words: not ended yet, or too many requests; null for any other error */
  private reportRefusalText(error: any): string | null {
    const refusal = liReportRefusal(error)
    if (refusal === 'NOT_ENDED') {
      return this.labels.reportNotEnded
    }
    return refusal === 'TOO_MANY' ? this.labels.reportTooManyRequests : null
  }

  private dropDownload(): void {
    if (this.downloadSub) {
      this.downloadSub.unsubscribe()
      this.downloadSub = null
    }
  }

  private dropReportLoad(): void {
    if (this.reportSub) {
      this.reportSub.unsubscribe()
      this.reportSub = null
    }
  }

  /** the host's respondents for this run's context */
  private loadRespondents(questionIndex: number, optionId?: string): Observable<LiPerson[]> {
    const context = this.context
    const host = this.host
    if (!context || !host || typeof host.getRespondents !== 'function') {
      return of([])
    }
    return optionId === undefined ? host.getRespondents(context, questionIndex) : host.getRespondents(context, questionIndex, optionId)
  }

  /** PUSH_QUESTION for the cursor question, with the timer when it is on */
  private startQuestion(): void {
    const index = this.cursor()
    const group = this.group()
    const question: LiQuestion | undefined = group && group.questions ? group.questions[index] : undefined
    if (!question) {
      return
    }
    this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.pushQuestion, { target: liQuestionTarget(index) })
    const view = this.questions()[index]
    const timerSec = this.timerOn() ? this.timerSec() : null
    const body = liPushQuestionBody(question, index, timerSec, this.questions().length)
    // the push clears the room's results state: keep what the switch says now
    const showResults = this.showResults()
    if (showResults) {
      this.resultsChoice.set(true)
    }
    this.deckRequest('PUSH_QUESTION', body, reply => {
      const pushId = reply && reply.data && reply.data.pushId
      this.extendedEnd = null
      if (pushId !== undefined && pushId !== null) {
        // the reply may carry only pushId and endsAt: this page knows what it pushed
        this.store.annotatePush(String(pushId), {
          questionId: body.questionId,
          questionIndex: index,
          type: view.type,
          mode: view.mode,
          text: view.text,
          options: view.options,
          maxChars: view.maxChars,
          maxWords: view.maxWords,
          timerSec,
        })
        this.lastPushId = String(pushId)
        this.cursor.set(index)
        if (showResults) {
          this.deckRequest('SHOW_RESULTS', { pushId: String(pushId) })
        }
      }
    })
  }

  /** Prev / Next / a list row: the cursor moves (nothing is sent), and the move is raised with its new question */
  private moveCursor(index: number, action: LiTelemetryAction): void {
    const total = this.questions().length
    if (total && index >= 0 && index < total) {
      if (index !== this.cursor()) {
        this.telemetry.interact('question-deck', action, { target: liQuestionTarget(index) })
      }
      this.cursor.set(index)
    }
  }

  /**
   * A timer change while answers are open applies to the live question at once, on every screen: +10 with 5 s left
   * leaves 15 s. deltaSec is the change in seconds; null when the timer was turned on (the full time from now), 0 when
   * it was turned off (no limit). The server has no UPDATE_TIMER (protocol §8), so it is RESUME_ANSWERS on the open
   * push, which sets endsAt and keeps the answers (ANSWERS_RESUMED to all); UPDATE_TIMER only with B7.
   */
  private timerChanged(deltaSec: number | null): void {
    const push = this.store.push()
    if (!push || !this.store.answersOpen() || this.store.status() !== 'LIVE') {
      return
    }
    const now = this.clock.now()
    let timerSec: number | null = null
    let total: number | null = null
    if (this.timerOn()) {
      const pending = this.extendedEnd && this.extendedEnd.pushId === push.pushId ? this.extendedEnd : null
      const end = pending ? pending.endMs : liToMillis(push.endsAt)
      if (deltaSec === null || end === null) {
        timerSec = this.timerSec()
        total = timerSec
      } else {
        timerSec = Math.max(1, Math.ceil((end + deltaSec * 1000 - now) / 1000))
        const before = pending ? pending.totalSec : push.timerSec || this.timerSec() - deltaSec
        total = Math.max(timerSec, before + deltaSec)
      }
      this.extendedEnd = { pushId: push.pushId, endMs: now + timerSec * 1000, totalSec: total }
    } else {
      this.extendedEnd = null
    }
    const event = this.config.features.updateTimer ? 'UPDATE_TIMER' : 'RESUME_ANSWERS'
    const data: any = { pushId: push.pushId }
    if (timerSec !== null || event === 'UPDATE_TIMER') {
      data.timerSec = timerSec
    }
    const run = this.run
    this.connection.request(event, data)
      .then(() => {
        if (run === this.run) {
          this.store.setPushTimer(push.pushId, total)
        }
      })
      .catch((error: RtsRequestError) => {
        if (run === this.run && !this.destroyed) {
          this.extendedEnd = null
          this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed)
        }
      })
  }

  /** one deck request at a time: its button is disabled until the reply; a failure toasts and enables it again */
  /**
   * The server keeps no question timer (cb-ext-rts-service protocol §8): when the countdown reaches 0 the coordinator
   * closes answers with STOP_ANSWERS reason TIMER, once per push and deadline (a resume with a new timer closes again).
   * Any tab; another coordinator's stop first is fine (the first close wins).
   */
  closeOnTimer(): void {
    const push = this.store.push()
    if (!push || !push.answersOpen || this.store.status() !== 'LIVE' || this.connection.role === 'PARTICIPANT') {
      return
    }
    const left = this.clock.remaining(push.endsAt)
    const key = `${push.pushId}|${push.endsAt}`
    if (left === null || left > 0 || this.timerStoppedKey === key) {
      return
    }
    this.timerStoppedKey = key
    this.connection.request('STOP_ANSWERS', { pushId: push.pushId, reason: 'TIMER' }).catch(() => undefined)
  }

  /** onError: true when it dealt with the failure, so no toast */
  private deckRequest(
    event: string, data: any, onOk?: (reply: RtsFrame) => void, onError?: (error: RtsRequestError) => boolean,
  ): void {
    const run = this.run
    this.pending.set(event)
    this.connection.request(event, data).then(
      reply => {
        if (run !== this.run) {
          return
        }
        this.pending.set(null)
        if (onOk) {
          onOk(reply)
        }
      },
      (error: RtsRequestError) => {
        if (run !== this.run) {
          return
        }
        this.pending.set(null)
        const handled = !!onError && onError(error)
        if (!handled && !this.destroyed) {
          this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed)
        }
      },
    )
  }

  /**
   * The cursor follows a new live question (another coordinator's push), and jumps to the live one whenever
   * SESSION_STATE rebuilds the page (a reconnect or a refresh)
   */
  private followLivePush(frame: RtsFrame): void {
    const push = this.store.push()
    if (frame.event === 'SESSION_STATE') {
      this.lastPushId = null
      // a refresh or rejoin mid-push: the toggle follows the open push (currentPush carries endsAt, §6.1)
      if (push && push.answersOpen) {
        this.timerOn.set(!!push.endsAt)
        if (push.timerSec && push.timerSec > 0) {
          const { minSec, maxSec } = this.config.timer
          this.timerSec.set(Math.min(maxSec, Math.max(minSec, push.timerSec)))
        }
      }
    }
    if (!push || push.pushId === this.lastPushId) {
      return
    }
    const index = this.store.pushIndex()
    if (index === null) {
      return
    }
    this.lastPushId = push.pushId
    this.cursor.set(index)
  }

  private startSession(): void {
    const run = this.run
    this.launching.set(true)
    this.connection.request('START_SESSION', {}).then(
      () => {
        if (run === this.run) {
          this.launching.set(false)
        }
      },
      (error: RtsRequestError) => {
        if (run !== this.run) {
          return
        }
        this.launching.set(false)
        if (!this.destroyed) {
          this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.launchFailed)
        }
      },
    )
  }

  private confirm(description: string, yes: string, type: LiConfirmDialogType, iconName: string): Observable<boolean> {
    return new Observable<boolean>(subscriber => {
      const sub = this.openDialog({ iconName, type, description, confirmLabel: yes, cancelLabel: this.labels.cancel })
        .subscribe(result => {
          subscriber.next(result === true)
          subscriber.complete()
        })
      return () => sub.unsubscribe()
    })
  }

  /** the confirmation dialog; Escape or a backdrop click closes it with undefined */
  private openDialog(data: LiConfirmDialogData): Observable<LiConfirmDialogResult | undefined> {
    return new Observable<LiConfirmDialogResult | undefined>(subscriber => {
      const ref = this.dialog.open<LiConfirmDialogComponent, LiConfirmDialogData, LiConfirmDialogResult>(
        LiConfirmDialogComponent, { width: '420px', autoFocus: false, data },
      )
      const sub = ref.afterClosed().pipe(take(1)).subscribe(result => {
        subscriber.next(result)
        subscriber.complete()
      })
      this.subs.add(sub)
      return () => sub.unsubscribe()
    })
  }

  private toast(message: string): void {
    if (message) {
      this.snackBar.open(message, undefined, { duration: 4000 })
    }
  }
}
