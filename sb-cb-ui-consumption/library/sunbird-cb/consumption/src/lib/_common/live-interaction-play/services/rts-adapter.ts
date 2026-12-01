// RtsAdapter (screens spec §4.1): every conversion between the client's shapes and the RTS frames lives here, so the
// backend's coming changes (B4: push by groupId + questionIndex; B21: the unified answer and result format) touch
// only this file.
import { LiOption, LiQuestion, LiQuestionType } from '../../live-interaction/models/live-interaction.model'
import { LiPlayQuestion, LiPush, LiResults, LiTextAnswer } from '../models/li-play.model'

const QUESTION_TYPES: LiQuestionType[] = ['SINGLE', 'MULTI', 'TEXT', 'WORD_CLOUD']

/** The body of PUSH_QUESTION as the RTS doc has it today (RTS §6.2) */
export interface RtsPushQuestionBody {
  /** 'Q<n>', n the 1-based position in the form */
  questionId: string
  /** absent: no time limit */
  timerSec?: number
  question: {
    type: LiQuestionType
    text: string
    options: string[]
    /** indexes into options; present only for a graded choice question */
    correct?: number[]
    maxChars?: number
  }
}

function isFiniteNumber(value: any): value is number {
  return typeof value === 'number' && isFinite(value)
}

function isCount(value: any): value is number {
  return isFiniteNumber(value) && value >= 0
}

function isChoice(type: LiQuestionType | undefined): boolean {
  return type === 'SINGLE' || type === 'MULTI'
}

/** 'Q3' for the third question (index 2) */
export function liQuestionId(index: number): string {
  return `Q${index + 1}`
}

/** 2 for 'Q3'; null for anything else */
export function liQuestionIndexFromId(questionId: string | null | undefined): number | null {
  const match = /^Q(\d+)$/i.exec(String(questionId || '').trim())
  if (!match) {
    return null
  }
  const position = Number(match[1])
  return position >= 1 ? position - 1 : null
}

/** the push's 0-based position in the form: questionIndex (B14), else from questionId; null when unknown */
export function liPushIndex(push: LiPush | null | undefined): number | null {
  if (!push) {
    return null
  }
  if (isCount(push.questionIndex)) {
    return Math.floor(push.questionIndex)
  }
  return liQuestionIndexFromId(push.questionId)
}

/** a timer in whole seconds, or undefined for no limit */
function timerSeconds(timerSec: number | null | undefined): number | undefined {
  return isFiniteNumber(timerSec) && timerSec > 0 ? Math.round(timerSec) : undefined
}

/** LiQuestion → PUSH_QUESTION (options as texts, the answer key as indexes, questionId 'Q<n>') */
export function liPushQuestionBody(question: LiQuestion, index: number, timerSec?: number | null): RtsPushQuestionBody {
  const options = isChoice(question.type) ? (question.options || []) : []
  const body: RtsPushQuestionBody = {
    questionId: liQuestionId(index),
    question: {
      type: question.type,
      text: question.text || '',
      options: options.map(option => option.text || ''),
    },
  }
  const seconds = timerSeconds(timerSec)
  if (seconds !== undefined) {
    body.timerSec = seconds
  }
  if (isChoice(question.type) && question.mode !== 'POLL') {
    const ids = question.correctOptionIds || []
    const correct = options.map((option, at) => ids.indexOf(option.id) >= 0 ? at : -1).filter(at => at >= 0)
    if (correct.length) {
      body.question.correct = correct
    }
  }
  if (!isChoice(question.type) && isCount(question.maxChars) && question.maxChars > 0) {
    body.question.maxChars = question.maxChars
  }
  return body
}

/** options as {id, text}: the form's own, or the position as the id for plain texts */
export function liOptionsFrom(options: (LiOption | string)[] | null | undefined): LiOption[] {
  return (Array.isArray(options) ? options : []).map((option, index) => {
    if (option && typeof option === 'object') {
      return { id: String(option.id !== undefined && option.id !== null ? option.id : index), text: option.text || '' }
    }
    return { id: String(index), text: option === undefined || option === null ? '' : String(option) }
  })
}

/** the answer key as option ids; numbers (and numeric strings that are not ids) are positions in options */
export function liCorrectIds(options: LiOption[], correct: (number | string)[] | null | undefined): string[] {
  if (!Array.isArray(correct)) {
    return []
  }
  const ids: string[] = []
  correct.forEach(value => {
    const text = String(value)
    let id: string | null = null
    if (options.some(option => option.id === text)) {
      id = text
    } else if (/^\d+$/.test(text) && Number(text) < options.length) {
      id = options[Number(text)].id
    } else if (!options.length) {
      id = text
    }
    if (id !== null && ids.indexOf(id) < 0) {
      ids.push(id)
    }
  })
  return ids
}

/** a question of the form, as the play screens show it */
export function liPlayQuestionFrom(question: LiQuestion, index: number): LiPlayQuestion {
  const options = isChoice(question.type) ? liOptionsFrom(question.options) : []
  const correctIds = question.mode === 'POLL' ? [] : liCorrectIds(options, question.correctOptionIds || [])
  const view: LiPlayQuestion = {
    index,
    questionId: liQuestionId(index),
    type: question.type,
    text: question.text || '',
    options,
    correctIds,
    graded: isChoice(question.type) && question.mode !== 'POLL' && correctIds.length > 0,
  }
  if (question.mode) {
    view.mode = question.mode
  }
  if (isCount(question.maxChars)) {
    view.maxChars = question.maxChars
  }
  return view
}

/**
 * A push as a question, for when the form does not have it (the learner, or a form that changed). Graded when the
 * push carries an answer key or says so.
 */
export function liPlayQuestionFromPush(push: LiPush): LiPlayQuestion | null {
  const type = QUESTION_TYPES.indexOf(push.type as LiQuestionType) >= 0 ? push.type as LiQuestionType : null
  if (!type) {
    return null
  }
  const index = liPushIndex(push)
  const options = isChoice(type) ? liOptionsFrom(push.options) : []
  const correctIds = liCorrectIds(options, Array.isArray(push.correct) ? push.correct : [])
  const graded = isChoice(type) && push.mode !== 'POLL' && (push.graded === true || correctIds.length > 0)
  const view: LiPlayQuestion = {
    index: index === null ? -1 : index,
    questionId: push.questionId || (index === null ? '' : liQuestionId(index)),
    type,
    text: push.text || '',
    options,
    correctIds,
    graded,
  }
  if (push.mode) {
    view.mode = push.mode
  }
  if (isCount(push.maxChars)) {
    view.maxChars = push.maxChars
  }
  return view
}

/** a word-cloud entry from [word, count], {word, count} or {text, count} */
function wordEntry(raw: any): [string, number] | null {
  if (Array.isArray(raw) && raw.length >= 2 && isCount(Number(raw[1]))) {
    return [String(raw[0]), Number(raw[1])]
  }
  if (raw && typeof raw === 'object') {
    const word = raw.word !== undefined ? raw.word : raw.text
    const count = Number(raw.count !== undefined ? raw.count : raw.value)
    if (word !== undefined && word !== null && isCount(count)) {
      return [String(word), count]
    }
  }
  return null
}

/** {word: count} or a list of entries */
function wordsFrom(raw: any): [string, number][] | null {
  if (Array.isArray(raw)) {
    return raw.map(wordEntry).filter((entry): entry is [string, number] => !!entry && !!entry[0])
  }
  if (raw && typeof raw === 'object') {
    return Object.keys(raw).filter(word => isCount(Number(raw[word]))).map(word => [word, Number(raw[word])] as [string, number])
  }
  return null
}

/** LIVE_RESULTS / RESULTS_SHOWN / currentPush.results → LiResults: counts per option, or the top words */
export function liResultsFrom(raw: any): LiResults | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const source = raw.results && typeof raw.results === 'object' && !Array.isArray(raw.results) ? raw.results : raw
  const results: LiResults = {}
  if (isCount(source.total)) {
    results.total = source.total
  }
  if (Array.isArray(source.counts)) {
    results.counts = source.counts.map((count: any) => isCount(Number(count)) ? Number(count) : 0)
  } else if (source.counts && typeof source.counts === 'object') {
    const counts: Record<string, number> = {}
    Object.keys(source.counts).forEach(key => {
      counts[key] = isCount(Number(source.counts[key])) ? Number(source.counts[key]) : 0
    })
    results.counts = counts
  }
  const words = wordsFrom(source.top !== undefined ? source.top : source.words)
  if (words) {
    results.words = words
  }
  return results.total === undefined && results.counts === undefined && results.words === undefined ? null : results
}

/** the counts lined up with the options: an array by position, or a map by option id or position */
export function liOptionCounts(options: LiOption[], counts: LiResults['counts'] | null | undefined): number[] {
  if (Array.isArray(counts)) {
    return options.map((_option, index) => isCount(counts[index]) ? counts[index] : 0)
  }
  if (counts && typeof counts === 'object') {
    return options.map((option, index) => {
      const value = counts[option.id] !== undefined ? counts[option.id] : counts[String(index)]
      return isCount(value) ? value : 0
    })
  }
  return options.map(() => 0)
}

/** LIVE_TEXT_ANSWERS.items[] / currentPush.textAnswers[] → LiTextAnswer, in the order given; null without text */
export function liTextAnswerFrom(raw: any): LiTextAnswer | null {
  if (!raw || typeof raw !== 'object' || raw.text === undefined || raw.text === null) {
    return null
  }
  const answer: LiTextAnswer = { text: String(raw.text) }
  if (raw.userId !== undefined && raw.userId !== null) {
    answer.userId = String(raw.userId)
  }
  if (typeof raw.name === 'string' && raw.name) {
    answer.name = raw.name
  }
  if (raw.answeredAt !== undefined && raw.answeredAt !== null && raw.answeredAt !== '') {
    answer.answeredAt = raw.answeredAt
  }
  return answer
}

/** a push frame's data → LiPush; null without a pushId */
export function liPushFrom(raw: any): LiPush | null {
  if (!raw || typeof raw !== 'object' || raw.pushId === undefined || raw.pushId === null) {
    return null
  }
  const question = raw.question && typeof raw.question === 'object' ? raw.question : {}
  const push: LiPush = {
    ...question,
    ...raw,
    pushId: String(raw.pushId),
    answersOpen: raw.answersOpen !== false,
  }
  delete push.question
  if (!isCount(push.questionIndex)) {
    const index = liQuestionIndexFromId(push.questionId)
    if (index !== null) {
      push.questionIndex = index
    } else {
      delete push.questionIndex
    }
  }
  return push
}

/** "00:12": elapsed time as mm:ss (hours roll into minutes) */
export function liFormatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes < 10 ? '0' : ''}${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
}

/** "0:30": a countdown as m:ss, rounded up so it reads 0:00 only at the end */
export function liFormatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
}
