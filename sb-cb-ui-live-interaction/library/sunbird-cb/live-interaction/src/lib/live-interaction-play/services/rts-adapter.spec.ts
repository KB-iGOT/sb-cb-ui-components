import { LiQuestion } from '../models/li-question.model'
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
  liOptionImageAlt,
  liPushQuestionBody,
  liSafeImageUrl,
  liFormQuestionId,
  liQuestionId,
  liQuestionIndexFromId,
  liResultsFrom,
  liTextAnswerFrom, liMaxWords } from './rts-adapter'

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

    it('a stored question is named by its id (a UUID); Q<n> only when it has none', () => {
      expect(liFormQuestionId({ ...single, questionId: '1f0c2a9e-uuid' }, 4)).toBe('1f0c2a9e-uuid')
      expect(liFormQuestionId({ ...single, questionId: '  ' }, 4)).toBe('Q5')
      expect(liFormQuestionId(single, 4)).toBe('Q5')
      expect(liFormQuestionId(null, 0)).toBe('Q1')
    })

    it('finds a UUID id\'s position in the form\'s ids, and still reads Q<n> without them', () => {
      const formIds = ['uuid-a', 'uuid-b', 'uuid-c']
      expect(liQuestionIndexFromId('uuid-c', formIds)).toBe(2)
      expect(liQuestionIndexFromId('uuid-x', formIds)).toBeNull()
      expect(liQuestionIndexFromId('uuid-c')).toBeNull()
      expect(liQuestionIndexFromId('Q2', formIds)).toBe(1)
      expect(liPushIndex({ pushId: 'p', answersOpen: true, questionId: 'uuid-b' }, formIds)).toBe(1)
      expect(liPushIndex({ pushId: 'p', answersOpen: true, questionIndex: 0, questionId: 'uuid-b' }, formIds)).toBe(0)
    })

    it('PUSH_QUESTION carries the stored id, at the top and in the question', () => {
      const body = liPushQuestionBody({ ...single, questionId: 'uuid-b' }, 1, 30)
      expect(body.questionId).toBe('uuid-b')
      expect(body.question.questionId).toBe('uuid-b')
      expect(liPlayQuestionFrom({ ...single, questionId: 'uuid-b' }, 1).questionId).toBe('uuid-b')
    })
  })

  describe('liPushQuestionBody (protocol §5.2)', () => {
    const options = [{ id: 'o1', text: 'Red' }, { id: 'o2', text: 'Blue' }, { id: 'o3', text: 'Green' }]

    it('sends a graded choice with option objects and the answer key as option ids', () => {
      expect(liPushQuestionBody(single, 0, 30)).toEqual({
        questionId: 'Q1',
        timerSec: 30,
        question: { questionId: 'Q1', type: 'SINGLE', mode: 'GRADED', text: '<p>Pick <b>one</b></p>', options, correctOptionIds: ['o2'] },
      })
    })

    it('sends every correct id of a multiple choice', () => {
      const multi: LiQuestion = { ...single, type: 'MULTI', correctOptionIds: ['o3', 'o1'] }
      expect(liPushQuestionBody(multi, 1).question.correctOptionIds).toEqual(['o3', 'o1'])
    })

    it('a poll: mode POLL and no answer key; no timer without a limit', () => {
      const body = liPushQuestionBody({ ...single, mode: 'POLL' }, 2, null)
      expect(body).toEqual({ questionId: 'Q3', question: { questionId: 'Q3', type: 'SINGLE', mode: 'POLL', text: single.text, options } })
    })

    it('word cloud and open-ended: no options or mode; maxChars within the API limits (300, 20), else the limit', () => {
      expect(liPushQuestionBody({ type: 'WORD_CLOUD', text: 'Words?', maxChars: 30 }, 3, 20)).toEqual({
        questionId: 'Q4', timerSec: 20, question: { questionId: 'Q4', type: 'WORD_CLOUD', text: 'Words?', maxChars: 20 },
      })
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?', maxChars: 301 }, 4).question).toEqual(
        { questionId: 'Q5', type: 'TEXT', text: 'Why?', maxChars: 300 })
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?', maxChars: 500 }, 4).question.maxChars).toBe(300)
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?', maxChars: 300 }, 4).question.maxChars).toBe(300)
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?', maxChars: 60 }, 4).question.maxChars).toBe(60)
      // none set: the limit
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?' }, 4).question).toEqual(
        { questionId: 'Q5', type: 'TEXT', text: 'Why?', maxChars: 300 })
    })

    it('word cloud: maxWords is 1 when the form sets it (one word per answer); none otherwise', () => {
      expect(liPushQuestionBody({ type: 'WORD_CLOUD', text: 'W?', maxWords: 2 }, 0).question.maxWords).toBe(1)
      expect(liPushQuestionBody({ type: 'WORD_CLOUD', text: 'W?', maxWords: 9 }, 0).question.maxWords).toBe(1)
      expect(liPushQuestionBody({ type: 'WORD_CLOUD', text: 'W?' }, 0).question.maxWords).toBeUndefined()
      expect(liPushQuestionBody({ type: 'TEXT', text: 'W?', maxWords: 2 }, 0).question.maxWords).toBeUndefined()
    })

    it('the form\'s size when given; none for 0 or none', () => {
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?' }, 0, null, 4).questionCount).toBe(4)
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?' }, 0, null, 0).questionCount).toBeUndefined()
      expect(liPushQuestionBody({ type: 'TEXT', text: 'Why?' }, 0).questionCount).toBeUndefined()
    })

    it('a push\'s maxWords reaches the question; liMaxWords is one word', () => {
      const view = liPlayQuestionFromPush({ pushId: 'p1', type: 'WORD_CLOUD', text: 'W?', maxWords: 1, answersOpen: true } as any)
      expect(view && view.maxWords).toBe(1)
      expect(liMaxWords(null)).toBe(1)
      expect(liMaxWords({ maxWords: 0 })).toBe(1)
      expect(liMaxWords({ maxWords: 3 })).toBe(1)
    })
  })

  describe('option images (protocol §5.2)', () => {
    it('keeps an http(s) or same-site imageUrl, and drops anything else', () => {
      expect(liOptionsFrom([
        { id: 'o1', text: 'A', imageUrl: 'https://cdn.example.net/a.png' },
        { id: 'o2', text: '', imageUrl: '/assets/b.png' },
        { id: 'o3', text: 'C', imageUrl: 'javascript:alert(1)' },
        { id: 'o4', text: 'D', imageUrl: null },
      ] as any)).toEqual([
        { id: 'o1', text: 'A', imageUrl: 'https://cdn.example.net/a.png' },
        { id: 'o2', text: '', imageUrl: '/assets/b.png' },
        { id: 'o3', text: 'C' },
        { id: 'o4', text: 'D' },
      ])
      expect(liSafeImageUrl('//evil.example/x.png')).toBeNull()
      expect(liSafeImageUrl('data:image/png;base64,AAAA')).toBeNull()
    })

    it('pushes an option\'s image with it', () => {
      const withImage: LiQuestion = { ...single, options: [{ id: 'o1', text: '', imageUrl: 'https://cdn.example.net/a.png' }, { id: 'o2', text: 'Blue' }] }
      expect(liPushQuestionBody(withImage, 0).question.options).toEqual([
        { id: 'o1', text: '', imageUrl: 'https://cdn.example.net/a.png' }, { id: 'o2', text: 'Blue' },
      ])
    })

    it('alt text: the option text as plain text, else "Option n"', () => {
      expect(liOptionImageAlt('<b>Blue</b> &amp; green', 1)).toBe('Blue & green')
      expect(liOptionImageAlt('', 2)).toBe('Option 3')
      expect(liOptionImageAlt('  ', 0, 'Choice {n}')).toBe('Choice 1')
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

    it('keeps a word as the learners wrote it, counting spellings that differ only in case under the first one', () => {
      expect(liResultsFrom({ top: [{ word: 'Delhi', count: 3 }, { word: 'delhi', count: 2 }, { word: 'Pune', count: 1 }] }))
        .toEqual({ words: [['Delhi', 5], ['Pune', 1]] })
      expect(liResultsFrom({ top: { AI: 2, ai: 1, Ai: 1 } })).toEqual({ words: [['AI', 4]] })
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
