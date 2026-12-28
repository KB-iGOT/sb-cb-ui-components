// The form builder's working copy of a question, and the rules for it (spec §3.5).
// Kept free of Angular so the rules are tested on their own.

import {
  LI_MAX_OPTIONS,
  LI_MAX_WORDS,
  LI_MIN_OPTIONS,
  LI_MIN_WORDS,
  LI_WORDS_RANGE,
  liMaxCharsLimit,
} from '../constants/live-interaction.constants'
import { LiOption, LiQuestion, LiQuestionMode, LiQuestionType } from '../../live-interaction-play/models/li-question.model'

/**
 * A question while it is being edited. Every field is always present, so switching the type back and
 * forth keeps what was typed; toApiQuestion sends only the fields of the chosen type.
 */
export interface LiQuestionDraft {
  /** for trackBy only; never sent */
  key: number
  type: LiQuestionType
  mode: LiQuestionMode
  /** rich text (HTML) */
  text: string
  /** kept from the API as it is: the editor puts images in the rich text instead */
  questionImageUrl: string | null
  /** each text is rich text (HTML); an option's imageUrl from the API is kept as it is */
  options: LiOption[]
  correctOptionIds: string[]
  /** null while the field is empty */
  maxChars: number | null
  /** Word Cloud's words per answer, LI_MIN_WORDS to LI_MAX_WORDS (1); null while the field is empty */
  maxWords: number | null
  /** set once the user has worked on the question, so its problems are shown from then on */
  touched: boolean
}

export type LiQuestionIssue = 'text' | 'optionCount' | 'optionText' | 'optionDuplicate' | 'correctSingle' | 'correctMulti'
  | 'maxChars' | 'maxWords'

export const LI_QUESTION_ISSUE_MESSAGES: Record<LiQuestionIssue, string> = {
  text: 'Enter the question',
  optionCount: `Add ${LI_MIN_OPTIONS} to ${LI_MAX_OPTIONS} options`,
  optionText: 'Every option needs text or an image',
  optionDuplicate: 'Each option must be different',
  correctSingle: 'Mark the correct option',
  correctMulti: 'Mark at least one correct option',
  maxChars: 'Enter a character limit within the allowed range',
  maxWords: `Enter ${LI_WORDS_RANGE} word${LI_MAX_WORDS === 1 ? '' : 's'}`,
}

/** an issue's message for this question: MAX Character names its type's range */
export function questionIssueMessage(issue: LiQuestionIssue, draft: Pick<LiQuestionDraft, 'type'>): string {
  if (issue === 'maxChars' && liMaxCharsLimit(draft.type)) {
    return `Enter a character limit from 1 to ${liMaxCharsLimit(draft.type)}`
  }
  return LI_QUESTION_ISSUE_MESSAGES[issue]
}

let nextKey = 1

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\'', '&nbsp;': ' ', '&#160;': ' ' }

export function isChoiceType(type: LiQuestionType): boolean {
  return type === 'SINGLE' || type === 'MULTI'
}

/** True when rich text has something in it: visible text or an image */
export function hasRichContent(html: string | null | undefined): boolean {
  if (!html) {
    return false
  }
  if (/<img\b/i.test(html)) {
    return true
  }
  const text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ' ')
  return text.trim().length > 0
}

/**
 * What makes two options the same: the visible text (case, spaces and markup ignored) and the images. '' for an empty
 * option, which optionText reports instead.
 */
export function optionSameKey(html: string | null | undefined): string {
  if (!hasRichContent(html)) {
    return ''
  }
  const value = html || ''
  const images: string[] = []
  const imagePattern = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi
  let match = imagePattern.exec(value)
  while (match) {
    images.push(match[1])
    match = imagePattern.exec(value)
  }
  const text = value
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39|#160);/g, entity => ENTITIES[entity] || entity)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
  return `${text}\u0000${images.join('\u0000')}`
}

/** The ids of the options that repeat an earlier option of the question (the first of each kind is not listed) */
export function duplicateOptionIds(options: LiOption[]): Set<string> {
  const seen = new Set<string>()
  const repeats = new Set<string>()
  options.forEach(option => {
    const key = optionSameKey(option.text)
    if (!key) {
      return
    }
    if (seen.has(key)) {
      repeats.add(option.id)
    } else {
      seen.add(key)
    }
  })
  return repeats
}

/** The next free option id in the question: 'o' and one more than the highest number used */
export function nextOptionId(options: LiOption[]): string {
  const highest = options.reduce((max, option) => {
    const match = /^o(\d+)$/.exec(option.id || '')
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `o${highest + 1}`
}

/** A new question: Single Choice, Graded, with the minimum number of empty options */
export function newQuestionDraft(): LiQuestionDraft {
  const options: LiOption[] = []
  while (options.length < LI_MIN_OPTIONS) {
    options.push({ id: nextOptionId(options), text: '' })
  }
  return {
    key: nextKey++,
    type: 'SINGLE',
    mode: 'GRADED',
    text: '',
    questionImageUrl: null,
    options,
    correctOptionIds: [],
    maxChars: liMaxCharsLimit('TEXT'),
    maxWords: LI_MAX_WORDS,
    touched: false,
  }
}

/** A saved question made editable; the fields its type does not use get their defaults */
export function toQuestionDraft(question: LiQuestion): LiQuestionDraft {
  const draft = newQuestionDraft()
  draft.type = question.type
  draft.mode = question.mode || 'GRADED'
  draft.text = question.text || ''
  draft.questionImageUrl = question.questionImageUrl || null
  if (question.options && question.options.length) {
    draft.options = question.options.map(option => option.imageUrl
      ? { id: option.id, text: option.text || '', imageUrl: option.imageUrl }
      : { id: option.id, text: option.text || '' })
  }
  draft.correctOptionIds = [...(question.correctOptionIds || [])]
  // within the type's limit: a form saved under an older, higher limit opens at the new one
  const limit = liMaxCharsLimit(question.type) || liMaxCharsLimit('TEXT')
  draft.maxChars = question.maxChars ? Math.min(question.maxChars, limit) : limit
  draft.maxWords = question.maxWords ? Math.min(Math.max(question.maxWords, LI_MIN_WORDS), LI_MAX_WORDS) : LI_MAX_WORDS
  return draft
}

/** The question as the service takes it; LiveInteractionService.toApiQuestion drops what the type does not use */
export function fromQuestionDraft(draft: LiQuestionDraft): LiQuestion {
  return {
    type: draft.type,
    mode: draft.mode,
    text: draft.text,
    questionImageUrl: draft.questionImageUrl,
    options: draft.options.map(option => option.imageUrl
      ? { id: option.id, text: option.text, imageUrl: option.imageUrl }
      : { id: option.id, text: option.text }),
    correctOptionIds: [...draft.correctOptionIds],
    maxChars: draft.maxChars === null ? undefined : draft.maxChars,
    maxWords: draft.maxWords === null ? undefined : draft.maxWords,
  }
}

/**
 * Changes the question's type in place. Values of the other types are kept, except that a single choice
 * question keeps at most one correct option, and a choice question gets back up to the minimum of options.
 */
export function changeQuestionType(draft: LiQuestionDraft, type: LiQuestionType): void {
  const before = liMaxCharsLimit(draft.type)
  draft.type = type
  if (type === 'SINGLE' && draft.correctOptionIds.length > 1) {
    draft.correctOptionIds = draft.correctOptionIds.slice(0, 1)
  }
  if (isChoiceType(type)) {
    while (draft.options.length < LI_MIN_OPTIONS) {
      draft.options.push({ id: nextOptionId(draft.options), text: '' })
    }
  } else {
    // MAX Character follows the type: empty, over the new limit, or the old type's default becomes the new limit
    const limit = liMaxCharsLimit(type)
    if (draft.maxChars === null || draft.maxChars > limit || (before && draft.maxChars === before)) {
      draft.maxChars = limit
    }
  }
}

/** What stops the question being saved, in the order the fields appear; empty when it is ready */
export function questionIssues(draft: LiQuestionDraft): LiQuestionIssue[] {
  const issues: LiQuestionIssue[] = []
  if (!hasRichContent(draft.text)) {
    issues.push('text')
  }
  if (isChoiceType(draft.type)) {
    if (draft.options.length < LI_MIN_OPTIONS || draft.options.length > LI_MAX_OPTIONS) {
      issues.push('optionCount')
    }
    if (draft.options.some(option => !hasRichContent(option.text))) {
      issues.push('optionText')
    }
    if (duplicateOptionIds(draft.options).size > 0) {
      issues.push('optionDuplicate')
    }
    if (draft.mode === 'GRADED') {
      const optionIds = new Set(draft.options.map(option => option.id))
      const correct = draft.correctOptionIds.filter(id => optionIds.has(id)).length
      if (draft.type === 'SINGLE' && correct !== 1) {
        issues.push('correctSingle')
      } else if (draft.type === 'MULTI' && correct < 1) {
        issues.push('correctMulti')
      }
    }
  } else {
    const maxChars = draft.maxChars
    if (maxChars === null || !Number.isInteger(maxChars) || maxChars < 1 || maxChars > liMaxCharsLimit(draft.type)) {
      issues.push('maxChars')
    }
    const maxWords = draft.maxWords
    if (draft.type === 'WORD_CLOUD'
      && (maxWords === null || !Number.isInteger(maxWords) || maxWords < LI_MIN_WORDS || maxWords > LI_MAX_WORDS)) {
      issues.push('maxWords')
    }
  }
  return issues
}

/** An option's text and its image, as the option editor shows them */
export interface LiTextWithImage {
  text: string
  /** '' when there is none */
  imageUrl: string
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Reads a stored text: plain text as it is, or markup (an option with an image, or rich text saved earlier)
 * as its visible text and its first image.
 */
export function splitTextWithImage(value: string | null | undefined): LiTextWithImage {
  const stored = value || ''
  if (!/<[a-z!/]/i.test(stored)) {
    return { text: stored, imageUrl: '' }
  }
  const image = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(stored)
  const text = stored
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39|#160);/g, entity => ENTITIES[entity] || entity)
    .replace(/\s+/g, ' ')
    .trim()
  return { text, imageUrl: image ? image[1].replace(/&amp;/g, '&') : '' }
}

/** What is stored: the plain text alone, or with an image, the escaped text followed by the image */
export function joinTextWithImage(text: string, imageUrl: string): string {
  if (!imageUrl) {
    return text
  }
  return `${escapeHtml(text)}<img src="${escapeHtml(imageUrl)}" alt="">`
}
