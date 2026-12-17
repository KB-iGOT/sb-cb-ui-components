import { LiPlayQuestion } from '../models/li-play.model'
import { LI_PLAY_DEFAULT_LABELS } from '../tokens/li-play.tokens'
import {
  LiLiveCardOptions,
  LiLiveCardValues,
  liCardMeta,
  liElapsedAgo,
  liEmptyCardState,
  liLiveCardState,
  liTextAnswerItems,
} from './li-live-card'

const labels = LI_PLAY_DEFAULT_LABELS

const QUESTION: LiPlayQuestion = {
  index: 0, questionId: 'Q1', type: 'SINGLE', mode: 'GRADED', text: 'Which?',
  options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }], correctIds: ['o2'], graded: true,
}

const NOW = 1_000_000

function options(showNames = true): LiLiveCardOptions {
  return { labels, endingSoonSec: 10, clockOffset: 5, now: NOW, showNames }
}

function values(change: Partial<LiLiveCardValues> = {}): LiLiveCardValues {
  return {
    push: { pushId: 'p1', questionId: 'Q1', answersOpen: true, endsAt: NOW + 30000, timerSec: 30 },
    running: true,
    answersOpen: true,
    responded: 4,
    connected: 9,
    results: { total: 4, counts: [1, 3] },
    revealed: false,
    correct: null,
    textAnswers: [{ text: 'hi', name: 'Anita', answeredAt: NOW - 12000 }],
    ...change,
  }
}

describe('li-live-card', () => {
  it('builds the live card: Live, the countdown, results, footer counts and the meta line', () => {
    const state = liLiveCardState(QUESTION, values(), options())
    expect(state).toEqual({
      question: QUESTION,
      responded: 4,
      status: { kind: 'live', label: 'Live' },
      meta: 'Single choice · graded · 4 answered · 30s timer',
      showCountdown: true,
      endsAt: NOW + 30000,
      clockOffset: 5,
      closed: false,
      endingSoonSec: 10,
      results: { total: 4, counts: [1, 3] },
      revealed: false,
      correctIds: ['o2'],
      textItems: [{ text: 'hi', name: 'Anita', at: '00:12 ago' }],
      showNames: true,
      joined: 9,
      resultsClosed: false,
    })
  })

  it('reads Closed when answers stop, Completed once the run is over', () => {
    const closed = liLiveCardState(QUESTION, values({ answersOpen: false }), options())
    expect(closed.status).toEqual({ kind: 'ended', label: 'Closed' })
    expect(closed.closed).toBe(true)
    expect(closed.resultsClosed).toBe(true)
    const over = liLiveCardState(QUESTION, values({ running: false, answersOpen: false }), options())
    expect(over.status).toEqual({ kind: 'completed', label: 'Completed' })
  })

  it('lines up a revealed answer key with the option ids', () => {
    const state = liLiveCardState(QUESTION, values({ revealed: true, correct: ['0'] }), options())
    expect(state.revealed).toBe(true)
    expect(state.correctIds).toEqual(['o1'])
  })

  it('leaves names out when showNames is off (the stage, R3)', () => {
    const state = liLiveCardState(QUESTION, values(), options(false))
    expect(state.showNames).toBe(false)
    expect(state.textItems).toEqual([{ text: 'hi', name: null, at: '00:12 ago' }])
  })

  it('has no endsAt for a push without a time limit, and no timer in the meta without timerSec', () => {
    const state = liLiveCardState(QUESTION, values({ push: { pushId: 'p1', answersOpen: true } }), options())
    expect(state.endsAt).toBeNull()
    expect(state.meta).toBe('Single choice · graded · 4 answered')
  })

  it('gives the empty card without a push', () => {
    const state = liLiveCardState(QUESTION, values({ push: null }), options())
    expect(state).toEqual(liEmptyCardState(QUESTION, 9, options()))
  })

  it('builds the empty card and the meta line', () => {
    const empty = liEmptyCardState(QUESTION, 3, options())
    expect(empty.status).toBeNull()
    expect(empty.showCountdown).toBe(false)
    expect(empty.joined).toBe(3)
    expect(empty.correctIds).toEqual(['o2'])
    expect(liCardMeta(QUESTION, 0, null, labels)).toBe('Single choice · graded · 0 answered · No time limit')
    expect(liCardMeta({ ...QUESTION, type: 'TEXT' }, 2, undefined, labels)).toBe('Open-ended · 2 answered')
    expect(liCardMeta(null, 2, 30, labels)).toBe('')
  })

  it('formats "00:12 ago" and open-ended items', () => {
    expect(liElapsedAgo(NOW - 75000, NOW, labels)).toBe('01:15 ago')
    expect(liElapsedAgo(undefined, NOW, labels)).toBe('')
    expect(liTextAnswerItems([{ text: 'x' }], NOW, labels)).toEqual([{ text: 'x', name: null, at: null }])
  })
})
