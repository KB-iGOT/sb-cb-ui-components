import { LiQuestion } from '../../live-interaction/models/live-interaction.model'
import {
  liCorrectIds,
  liFormatCountdown,
  liFormatElapsed,
  liOptionCounts,
  liOptionsFrom,
  liPlayQuestionFrom,
  liPlayQuestionFromPush,
  liPushFrom,
  liPushIndex,
  liPushQuestionBody,
  liQuestionId,
  liQuestionIndexFromId,
  liResultsFrom,
  liTextAnswerFrom,
} from './rts-adapter'

const single: LiQuestion = {
  type: 'SINGLE',
  mode: 'GRADED',
  text: '<p>Pick <b>one</b></p>',
  options: [{ id: 'o1', text: 'Red' }, { id: 'o2', text: 'Blue' }, { id: 'o3', text: 'Green' }],
  correctOptionIds: ['o2'],
}

describe('RtsAdapter', () => {
  describe('question ids', () => {
    it('names a question Q<n> with n 1-based, and reads it back as a 0-based index', () => {
      expect(liQuestionId(0)).toBe('Q1')
      expect(liQuestionId(9)).toBe('Q10')
      expect(liQuestionIndexFromId('Q1')).toBe(0)
      expect(liQuestionIndexFromId('q10')).toBe(9)
      expect(liQuestionIndexFromId('Q0')).toBeNull()
      expect(liQuestionIndexFromId('X1')).toBeNull()
      expect(liQuestionIndexFromId(undefined)).toBeNull()
    })

    it('takes a push index from questionIndex (B14), else from questionId', () => {
      expect(liPushIndex({ pushId: 'p', answersOpen: true, questionIndex: 3, questionId: 'Q1' })).toBe(3)
      expect(liPushIndex({ pushId: 'p', answersOpen: true, questionId: 'Q2' })).toBe(1)
      expect(liPushIndex({ pushId: 'p', answersOpen: true })).toBeNull()
      expect(liPushIndex(null)).toBeNull()
    })
  })

  describe('liPushQuestionBody', () => {
    it('sends a graded choice as texts with the answer key as indexes', () => {
      expect(liPushQuestionBody(single, 0, 30)).toEqual({
        questionId: 'Q1',
        timerSec: 30,
        question: { type: 'SINGLE', text: '<p>Pick <b>one</b></p>', options: ['Red', 'Blue', 'Green'], correct: [1] },
      })
    })

    it('sends every correct index of a multiple choice', () => {
      const multi: LiQuestion = { ...single, type: 'MULTI', correctOptionIds: ['o3', 'o1'] }
      expect(liPushQuestionBody(multi, 1).question.correct).toEqual([0, 2])
    })

    it('leaves out the answer key for a poll and the timer when there is no limit', () => {
      const body = liPushQuestionBody({ ...single, mode: 'POLL' }, 2, null)
      expect(body).toEqual({ questionId: 'Q3', question: { type: 'SINGLE', text: single.text, options: ['Red', 'Blue', 'Green'] } })
    })

    it('sends no options but maxChars for word cloud and open-ended', () => {
      expect(liPushQuestionBody({ type: 'WORD_CLOUD', text: 'Words?', maxChars: 30 }, 3, 20)).toEqual({
        questionId: 'Q4', timerSec: 20, question: { type: 'WORD_CLOUD', text: 'Words?', options: [], maxChars: 30 },
      })
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?' }, 4).question).toEqual({ type: 'TEXT', text: 'Why?', options: [] })
    })
  })

  describe('questions', () => {
    it('turns a form question into the play view, graded with its answer key', () => {
      expect(liPlayQuestionFrom(single, 0)).toEqual({
        index: 0, questionId: 'Q1', type: 'SINGLE', mode: 'GRADED', text: single.text,
        options: single.options, correctIds: ['o2'], graded: true,
      })
    })

    it('is not graded as a poll, nor without an answer key', () => {
      expect(liPlayQuestionFrom({ ...single, mode: 'POLL' }, 0)).toEqual(expect.objectContaining({ graded: false, correctIds: [] }))
      expect(liPlayQuestionFrom({ ...single, correctOptionIds: [] }, 0).graded).toBe(false)
      expect(liPlayQuestionFrom({ type: 'TEXT', text: 'Why?', maxChars: 200 }, 4))
        .toEqual(expect.objectContaining({ options: [], graded: false, maxChars: 200 }))
    })

    it('turns a push into a question when the form does not have it', () => {
      const question = liPlayQuestionFromPush({
        pushId: 'p1', questionId: 'Q2', type: 'SINGLE', text: 'Which?', options: ['A', 'B'], correct: [1], answersOpen: true,
      })
      expect(question).toEqual({
        index: 1, questionId: 'Q2', type: 'SINGLE', text: 'Which?',
        options: [{ id: '0', text: 'A' }, { id: '1', text: 'B' }], correctIds: ['1'], graded: true,
      })
      expect(liPlayQuestionFromPush({ pushId: 'p2', answersOpen: true })).toBeNull()
    })

    it('reads options as {id, text}, with the position as the id for plain texts', () => {
      expect(liOptionsFrom(['A', { id: 'o9', text: 'B' }, null as any])).toEqual([
        { id: '0', text: 'A' }, { id: 'o9', text: 'B' }, { id: '2', text: '' },
      ])
    })

    it('lines the answer key up with option ids: ids as they are, numbers as positions', () => {
      const options = [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }]
      expect(liCorrectIds(options, [1])).toEqual(['o2'])
      expect(liCorrectIds(options, ['0', 'o2', 'o2'])).toEqual(['o1', 'o2'])
      expect(liCorrectIds(options, [5, 'zz'])).toEqual([])
      expect(liCorrectIds([], ['x'])).toEqual(['x'])
      expect(liCorrectIds(options, null)).toEqual([])
    })
  })

  describe('results', () => {
    it('reads counts and total from LIVE_RESULTS', () => {
      expect(liResultsFrom({ pushId: 'p1', total: 5, counts: [3, 2, '1', 'x'] })).toEqual({ total: 5, counts: [3, 2, 1, 0] })
    })

    it('reads RESULTS_SHOWN with its results nested', () => {
      expect(liResultsFrom({ pushId: 'p1', results: { total: 2, counts: { o1: 2 } } })).toEqual({ total: 2, counts: { o1: 2 } })
    })

    it('turns top into words, in any of the shapes', () => {
      expect(liResultsFrom({ total: 4, top: [{ word: 'design', count: 3 }, ['सरल', 2], { text: 'flow', count: 1 }, { word: 'bad' }] }))
        .toEqual({ total: 4, words: [['design', 3], ['सरल', 2], ['flow', 1]] })
      expect(liResultsFrom({ top: { a: 2, b: 1 } })).toEqual({ words: [['a', 2], ['b', 1]] })
      expect(liResultsFrom({ words: [['x', 1]] })).toEqual({ words: [['x', 1]] })
    })

    it('is null when there is nothing to read', () => {
      expect(liResultsFrom(null)).toBeNull()
      expect(liResultsFrom({ pushId: 'p1' })).toBeNull()
    })

    it('lines the counts up with the options, by position or by id', () => {
      const options = [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }, { id: 'o3', text: 'C' }]
      expect(liOptionCounts(options, [4, 1])).toEqual([4, 1, 0])
      expect(liOptionCounts(options, { o2: 3, 2: 1 })).toEqual([0, 3, 1])
      expect(liOptionCounts(options, null)).toEqual([0, 0, 0])
    })

    it('reads an open-ended answer as text with its name and time', () => {
      expect(liTextAnswerFrom({ name: 'Anita', text: '<b>hi</b>', answeredAt: 5 })).toEqual({ name: 'Anita', text: '<b>hi</b>', answeredAt: 5 })
      expect(liTextAnswerFrom({ name: 'Anita' })).toBeNull()
    })
  })

  describe('pushes', () => {
    it('reads a push frame, with the question flattened and the index from the questionId', () => {
      expect(liPushFrom({ pushId: 7, questionId: 'Q3', endsAt: 1000, question: { type: 'TEXT', text: 'Why?' } })).toEqual({
        pushId: '7', questionId: 'Q3', questionIndex: 2, endsAt: 1000, type: 'TEXT', text: 'Why?', answersOpen: true,
      })
      expect(liPushFrom({ pushId: 'p', answersOpen: false, questionIndex: 4 })).toEqual({ pushId: 'p', answersOpen: false, questionIndex: 4 })
      expect(liPushFrom({ questionId: 'Q1' })).toBeNull()
    })
  })

  describe('time', () => {
    it('formats elapsed time as mm:ss and a countdown as m:ss, rounded up', () => {
      expect(liFormatElapsed(12000)).toBe('00:12')
      expect(liFormatElapsed(754000)).toBe('12:34')
      expect(liFormatElapsed(-5)).toBe('00:00')
      expect(liFormatCountdown(30000)).toBe('0:30')
      expect(liFormatCountdown(29001)).toBe('0:30')
      expect(liFormatCountdown(90000)).toBe('1:30')
      expect(liFormatCountdown(0)).toBe('0:00')
    })
  })
})
