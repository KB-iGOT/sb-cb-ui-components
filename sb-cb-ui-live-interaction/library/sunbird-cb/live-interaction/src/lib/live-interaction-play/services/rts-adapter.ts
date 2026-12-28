// RtsAdapter (screens spec §4.1): every conversion between the client's shapes and the RTS frames lives here, so the
// backend's coming changes (B4: push by groupId + questionIndex; B21: the unified answer and result format) touch
// only this file.
import { LiOption, LiQuestion, LiQuestionType } from '../models/li-question.model'
import { LiPlayQuestion, LiPush, LiResults, LiTextAnswer } from '../models/li-play.model'
// the question-group API's limits, the one copy shared with authoring (TEXT 300, WORD_CLOUD 20 per word; a word-cloud
// answer is one word, within the server's MAX_WORDS of 3)
import { LI_MAX_CHARS_LIMIT, LI_MAX_WORDS } from '../../live-interaction-authoring/constants/live-interaction.constants'

const QUESTION_TYPES: LiQuestionType[] = ['SINGLE', 'MULTI', 'TEXT', 'WORD_CLOUD']
/** maxChars per free-text type, also the push's default when a question has none; undefined for the choice types */
const MAX_CHARS_BY_TYPE: Partial<Record<LiQuestionType, number>> = LI_MAX_CHARS_LIMIT

/**
 * The body of PUSH_QUESTION (cb-ext-rts-service docs/RTS-WebSocket-Protocol.md §5.2): the question snapshot with
 * option objects and the answer key as option ids. The server derives GRADED / POLL from correctOptionIds and rejects
 * a mode that disagrees, so mode is sent to match.
 */
export interface RtsPushQuestionBody {
  /** the question's stored id (a UUID), else 'Q<n>' (n its 1-based position); also in question.questionId */
  questionId: string
  /** absent: no time limit (the server keeps no timer: the coordinator sends STOP_ANSWERS TIMER at 0) */
  timerSec?: number
  /** the form's number of questions, so learners can tell the last one (passed on once the server supports it) */
  questionCount?: number
  question: {
    questionId: string
    type: LiQuestionType
    /** choice questions only */
    mode?: 'GRADED' | 'POLL'
    text: string
    /** SINGLE / MULTI only: 2 to 20, unique non-blank ids, each with text or an imageUrl */
    options?: { id: string, text: string, imageUrl?: string }[]
    /** a graded choice question only; SINGLE has exactly one */
    correctOptionIds?: string[]
    /** TEXT: 1–300; WORD_CLOUD: 1–20 per word */
    maxChars?: number
    /** WORD_CLOUD: words per answer; the learner form takes one word */
    maxWords?: number
  }
}

/** a question's words per answer: its maxWords within 1 – LI_MAX_WORDS, else LI_MAX_WORDS */
export function liMaxWords(question: { maxWords?: number | null } | null | undefined): number {
  const words = question ? Number(question.maxWords) : NaN
  return isFinite(words) && words >= 1 ? Math.min(Math.floor(words), LI_MAX_WORDS) : LI_MAX_WORDS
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

/** 'Q3' for the third question (index 2): the id of a question that has no stored id */
export function liQuestionId(index: number): string {
  return `Q${index + 1}`
}

/** the question's id on the socket (protocol §5.2): its stored id (a UUID), else 'Q<n>' */
export function liFormQuestionId(question: LiQuestion | null | undefined, index: number): string {
  const id = question && typeof question.questionId === 'string' ? question.questionId.trim() : ''
  return id || liQuestionId(index)
}

/**
 * The 0-based position of a question id: its place in the form's ids, when given, else from 'Q<n>' (2 for 'Q3');
 * null when unknown
 */
export function liQuestionIndexFromId(questionId: string | null | undefined, formIds?: string[] | null): number | null {
  const id = String(questionId || '').trim()
  if (id && formIds && formIds.length) {
    const found = formIds.indexOf(id)
    if (found >= 0) {
      return found
    }
  }
  const match = /^Q(\d+)$/i.exec(id)
  if (!match) {
    return null
  }
  const position = Number(match[1])
  return position >= 1 ? position - 1 : null
}

/**
 * The push's 0-based position in the form: questionIndex (B14), else its questionId looked up in the form's ids
 * (or read from 'Q<n>'); null when unknown
 */
export function liPushIndex(push: LiPush | null | undefined, formIds?: string[] | null): number | null {
  if (!push) {
    return null
  }
  if (isCount(push.questionIndex)) {
    return Math.floor(push.questionIndex)
  }
  return liQuestionIndexFromId(push.questionId, formIds)
}

/** a timer in whole seconds, or undefined for no limit */
function timerSeconds(timerSec: number | null | undefined): number | undefined {
  return isFiniteNumber(timerSec) && timerSec > 0 ? Math.round(timerSec) : undefined
}

/**
 * LiQuestion → PUSH_QUESTION (§5.2): option objects with the form's ids, the answer key as ids, questionId the
 * question's stored id (or 'Q<n>' when it has none)
 */
export function liPushQuestionBody(question: LiQuestion, index: number, timerSec?: number | null,
                                   questionCount?: number | null): RtsPushQuestionBody {
  const questionId = liFormQuestionId(question, index)
  const body: RtsPushQuestionBody = {
    questionId,
    question: { questionId, type: question.type, text: question.text || '' },
  }
  if (isCount(questionCount) && questionCount > 0) {
    body.questionCount = questionCount
  }
  const seconds = timerSeconds(timerSec)
  if (seconds !== undefined) {
    body.timerSec = seconds
  }
  if (isChoice(question.type)) {
    const options = liOptionsFrom(question.options)
    body.question.options = options.map(option => option.imageUrl
      ? { id: option.id, text: option.text, imageUrl: option.imageUrl }
      : { id: option.id, text: option.text })
    const correct = question.mode === 'POLL' ? [] : liCorrectIds(options, question.correctOptionIds || [])
    if (correct.length) {
      body.question.correctOptionIds = correct
      body.question.mode = 'GRADED'
    } else {
      body.question.mode = 'POLL'
    }
  } else {
    // the creator's limit, within the type's; without one, the type's (the server's own default is higher)
    const limit = MAX_CHARS_BY_TYPE[question.type]
    const given = isCount(question.maxChars) && question.maxChars > 0 ? Math.round(question.maxChars) : null
    const maxChars = limit ? Math.min(limit, given || limit) : given
    if (maxChars) {
      body.question.maxChars = maxChars
    }
    if (question.type === 'WORD_CLOUD' && isCount(question.maxWords) && question.maxWords > 0) {
      body.question.maxWords = liMaxWords(question)
    }
  }
  return body
}

/** an option image's URL when it is http(s) or a same-site path; null otherwise (javascript:, data:, …) */
export function liSafeImageUrl(url: any): string | null {
  const value = typeof url === 'string' ? url.trim() : ''
  return /^https?:\/\//i.test(value) || /^\/(?!\/)/.test(value) ? value : null
}

/** rich text as plain text, e.g. for an image's alt */
export function liPlainText(html: string | null | undefined): string {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/** an option image's alt: the option's text, or "Option {n}" for an image-only option (index 0-based) */
export function liOptionImageAlt(text: string | null | undefined, index: number, label = 'Option {n}'): string {
  return liPlainText(text) || label.replace('{n}', String(index + 1))
}

/** options as {id, text, imageUrl?}: the form's own, or the position as the id for plain texts */
export function liOptionsFrom(options: (LiOption | string)[] | null | undefined): LiOption[] {
  return (Array.isArray(options) ? options : []).map((option, index) => {
    if (option && typeof option === 'object') {
      const view: LiOption = { id: String(option.id !== undefined && option.id !== null ? option.id : index), text: option.text || '' }
      const imageUrl = liSafeImageUrl(option.imageUrl)
      if (imageUrl) {
        view.imageUrl = imageUrl
      }
      return view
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
    questionId: liFormQuestionId(question, index),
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
  if (isCount(question.maxWords) && question.maxWords > 0) {
    view.maxWords = liMaxWords(question)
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
  // the protocol's correctOptionIds (§6.1, after the reveal or for a coordinator); correct from older shapes
  const key = Array.isArray(push.correctOptionIds) ? push.correctOptionIds : Array.isArray(push.correct) ? push.correct : []
  const correctIds = liCorrectIds(options, key)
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
  if (isCount(push.maxWords) && push.maxWords > 0) {
    view.maxWords = liMaxWords(push)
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

/**
 * {word: count} or a list of entries. A word shows as the learners wrote it: spellings that differ only in case
 * ("Delhi", "delhi") are one word, counted together, shown as the first one given (the server lists most given first)
 */
function wordsFrom(raw: any): [string, number][] | null {
  let entries: [string, number][]
  if (Array.isArray(raw)) {
    entries = raw.map(wordEntry).filter((entry): entry is [string, number] => !!entry && !!entry[0])
  } else if (raw && typeof raw === 'object') {
    entries = Object.keys(raw).filter(word => isCount(Number(raw[word]))).map(word => [word, Number(raw[word])] as [string, number])
  } else {
    return null
  }
  const merged = new Map<string, [string, number]>()
  entries.forEach(([word, count]) => {
    const key = word.toLocaleLowerCase()
    const seen = merged.get(key)
    if (seen) {
      seen[1] += count
    } else {
      merged.set(key, [word, count])
    }
  })
  return Array.from(merged.values())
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
