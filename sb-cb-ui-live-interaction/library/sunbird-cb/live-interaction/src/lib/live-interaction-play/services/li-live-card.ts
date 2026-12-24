// The live results card's state, built the same way for the coordinator's deck and the stage (screens spec §2.3,
// §2.4): pure functions of the store's values, the question, the labels and the clock.
import { LiPlayQuestion, LiPush, LiResults, LiTextAnswer, LiTextAnswerItem } from '../models/li-play.model'
import { LiPlayLabels } from '../tokens/li-play.tokens'
import { LiLiveResultsCardState } from '../ui/li-live-results-card/li-live-results-card.component'
import { liQuestionTypeLabel } from '../ui/li-question-list/li-question-list.component'
import { liToMillis } from './li-clock'
import { liCorrectIds, liFormatElapsed } from './rts-adapter'
import type { RtsSessionStore } from './rts-session.store'

/** What the card reads from the store for the live question */
export interface LiLiveCardValues {
  /** the live (or last) push; null before the first one */
  push: LiPush | null
  /** LIVE or PAUSED */
  running: boolean
  answersOpen: boolean
  responded: number
  /** learners connected */
  connected: number
  results: LiResults | null
  revealed: boolean
  correct: string[] | null
  /** newest first */
  textAnswers: LiTextAnswer[]
}

/** Everything else the card needs */
export interface LiLiveCardOptions {
  labels: LiPlayLabels
  endingSoonSec: number
  /** the server clock's offset (LiClock.offsetMs) */
  clockOffset: number
  /** the server's time now (LiClock.now()), for "00:12 ago" */
  now: number
  /** false on the stage (R3): open-ended answers carry no names */
  showNames: boolean
}

/** the store's values for the card; read inside a computed, so the card follows them */
export function liLiveCardValues(store: RtsSessionStore): LiLiveCardValues {
  return {
    push: store.push(),
    running: store.isRunning(),
    answersOpen: store.answersOpen(),
    responded: store.responded(),
    connected: store.connected(),
    results: store.results(),
    revealed: store.revealed(),
    correct: store.correct(),
    textAnswers: store.textAnswers(),
  }
}

/** "00:12 ago"; '' without a time */
export function liElapsedAgo(time: number | string | null | undefined, now: number,
                             labels: Pick<LiPlayLabels, 'elapsedAgo'>): string {
  const at = liToMillis(time)
  return at === null ? '' : labels.elapsedAgo.replace('{t}', liFormatElapsed(now - at))
}

/** open-ended answers as cards: text, name (only with showNames), "00:12 ago" */
export function liTextAnswerItems(answers: LiTextAnswer[], now: number, labels: Pick<LiPlayLabels, 'elapsedAgo'>,
                                  showNames = true): LiTextAnswerItem[] {
  return answers.map(answer => ({
    text: answer.text,
    name: showNames ? answer.name || null : null,
    at: liElapsedAgo(answer.answeredAt, now, labels) || null,
  }))
}

/** "Single choice · graded · 34 answered · 120s timer"; timerSec undefined leaves the timer out */
export function liCardMeta(question: LiPlayQuestion | null, responded: number, timerSec: number | null | undefined,
                           labels: LiPlayLabels): string {
  if (!question) {
    return ''
  }
  const parts = [liQuestionTypeLabel(question, labels)]
  if (question.type === 'SINGLE' || question.type === 'MULTI') {
    parts[0] = `${parts[0]} · ${question.graded ? labels.graded : labels.poll}`
  }
  parts.push(`${responded} ${labels.answered}`)
  if (timerSec !== undefined) {
    parts.push(timerSec ? labels.timerMeta.replace('{n}', String(timerSec)) : labels.noTimeLimit)
  }
  return parts.filter(Boolean).join(' · ')
}

/** the card with nothing run yet: empty bars, no status, no countdown; meta left empty */
export function liEmptyCardState(question: LiPlayQuestion | null, joined: number,
                                 options: LiLiveCardOptions): LiLiveResultsCardState {
  return {
    question,
    responded: 0,
    status: null,
    meta: '',
    showCountdown: false,
    endsAt: null,
    clockOffset: options.clockOffset,
    closed: true,
    endingSoonSec: options.endingSoonSec,
    results: null,
    revealed: false,
    correctIds: question ? question.correctIds : [],
    textItems: [],
    showNames: options.showNames,
    joined,
    resultsClosed: false,
  }
}

/**
 * The card for the live question: Live / Closed / Completed (after the end), the countdown, the results, the answer
 * key once revealed, the open-ended answers, and the meta line. Without a push, the empty card.
 */
export function liLiveCardState(question: LiPlayQuestion | null, values: LiLiveCardValues,
                                options: LiLiveCardOptions): LiLiveResultsCardState {
  const labels = options.labels
  const state = liEmptyCardState(question, values.connected, options)
  if (!values.push) {
    return state
  }
  const push: LiPush = values.push
  const open = values.answersOpen
  const correct = liCorrectIds(question ? question.options : [], values.correct)
  Object.assign(state, {
    responded: values.responded,
    status: !values.running ? { kind: 'completed', label: labels.completed }
      : open ? { kind: 'live', label: labels.live }
        : { kind: 'ended', label: labels.answersClosed },
    showCountdown: true,
    endsAt: push.endsAt === undefined ? null : push.endsAt,
    closed: !open,
    results: values.results,
    revealed: values.revealed,
    correctIds: correct.length ? correct : state.correctIds,
    textItems: liTextAnswerItems(values.textAnswers, options.now, labels, options.showNames),
    resultsClosed: !open,
  })
  state.meta = liCardMeta(question, state.responded, push.timerSec, labels)
  return state
}
