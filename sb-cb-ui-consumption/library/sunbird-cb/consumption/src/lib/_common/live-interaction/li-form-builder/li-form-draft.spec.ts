import { toApiQuestion } from '../services/live-interaction.service'
import {
  changeQuestionType,
  duplicateOptionIds,
  joinTextWithImage,
  splitTextWithImage,
  fromQuestionDraft,
  hasRichContent,
  newQuestionDraft,
  nextOptionId,
  questionIssueMessage,
  questionIssues,
  toQuestionDraft,
} from './li-form-draft'

function readySingle() {
  const draft = newQuestionDraft()
  draft.text = '<p>Who designed it?</p>'
  draft.options[0].text = '<p>A</p>'
  draft.options[1].text = '<p>B</p>'
  draft.correctOptionIds = ['o1']
  return draft
}

describe('li-form-draft', () => {
  describe('hasRichContent', () => {
    it('is false for empty editor markup', () => {
      expect(hasRichContent('')).toBe(false)
      expect(hasRichContent(null)).toBe(false)
      expect(hasRichContent('<p>&nbsp;</p>')).toBe(false)
      expect(hasRichContent('<p> </p><p><br></p>')).toBe(false)
    })

    it('is true for text or an image', () => {
      expect(hasRichContent('<p>Yes</p>')).toBe(true)
      expect(hasRichContent('<p><img src="a.png"></p>')).toBe(true)
    })
  })

  it('makes the next option id after the highest one, even with gaps', () => {
    expect(nextOptionId([])).toBe('o1')
    expect(nextOptionId([{ id: 'o1', text: '' }, { id: 'o4', text: '' }])).toBe('o5')
  })

  it('starts a question as Single Choice, Graded, with two empty options, 300 max characters and 1 word', () => {
    const draft = newQuestionDraft()
    expect(draft.type).toBe('SINGLE')
    expect(draft.mode).toBe('GRADED')
    expect(draft.options).toEqual([{ id: 'o1', text: '' }, { id: 'o2', text: '' }])
    expect(draft.correctOptionIds).toEqual([])
    expect(draft.maxChars).toBe(300)
    expect(draft.maxWords).toBe(1)
  })

  it('opens a saved question within its type\'s limit', () => {
    expect(toQuestionDraft({ type: 'TEXT', text: 'Why?', maxChars: 180 }).maxChars).toBe(180)
    expect(toQuestionDraft({ type: 'TEXT', text: 'Why?', maxChars: 300 }).maxChars).toBe(300)
    expect(toQuestionDraft({ type: 'TEXT', text: 'Why?', maxChars: 500 }).maxChars).toBe(300)
    expect(toQuestionDraft({ type: 'TEXT', text: 'Why?' }).maxChars).toBe(300)
    expect(toQuestionDraft({ type: 'WORD_CLOUD', text: 'W?', maxChars: 50 }).maxChars).toBe(20)
    expect(toQuestionDraft({ type: 'WORD_CLOUD', text: 'W?' }).maxChars).toBe(20)
    expect(toQuestionDraft({ type: 'WORD_CLOUD', text: 'W?', maxWords: 2 }).maxWords).toBe(1)
    expect(toQuestionDraft({ type: 'WORD_CLOUD', text: 'W?', maxWords: 7 }).maxWords).toBe(1)
  })

  it('gives each question its own key', () => {
    expect(newQuestionDraft().key).not.toBe(newQuestionDraft().key)
  })

  it('round-trips a saved question, filling the fields its type does not use', () => {
    const draft = toQuestionDraft({ type: 'TEXT', text: 'Why?', maxChars: 50 })
    expect(draft.mode).toBe('GRADED')
    expect(draft.options.length).toBe(2)
    expect(draft.maxChars).toBe(50)
    expect(fromQuestionDraft(draft)).toEqual(expect.objectContaining({ type: 'TEXT', text: 'Why?', maxChars: 50 }))

    const choice = toQuestionDraft({
      type: 'MULTI', mode: 'POLL', text: 'Pick',
      options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }, { id: 'o3', text: 'C' }],
    })
    expect(choice.options.length).toBe(3)
    expect(choice.maxChars).toBe(300)
  })

  it('keeps a saved question\'s rich text as it is, and its image fields, and sends them back unchanged', () => {
    const draft = toQuestionDraft({
      type: 'SINGLE', mode: 'GRADED', text: 'Which initiative?', questionImageUrl: 'https://host/q.jpg', maxChars: null,
      options: [
        { id: 'o1', text: 'Mission Karmayogi', imageUrl: 'https://host/a.jpg' },
        { id: 'o2', text: 'Digital India', imageUrl: null },
      ],
      correctOptionIds: ['o1'],
    })
    expect(draft.text).toBe('Which initiative?')
    expect(draft.questionImageUrl).toBe('https://host/q.jpg')
    expect(draft.options).toEqual([
      { id: 'o1', text: 'Mission Karmayogi', imageUrl: 'https://host/a.jpg' },
      { id: 'o2', text: 'Digital India' },
    ])
    expect(toApiQuestion(fromQuestionDraft(draft))).toEqual({
      type: 'SINGLE', mode: 'GRADED', text: 'Which initiative?', questionImageUrl: 'https://host/q.jpg',
      options: [{ id: 'o1', text: 'Mission Karmayogi', imageUrl: 'https://host/a.jpg' }, { id: 'o2', text: 'Digital India' }],
      correctOptionIds: ['o1'],
    })
  })

  it('does not share option arrays with the question it was made from', () => {
    const saved = { type: 'SINGLE' as const, text: 'Q', options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }] }
    const draft = toQuestionDraft(saved)
    draft.options[0].text = 'changed'
    expect(saved.options[0].text).toBe('A')
  })

  describe('changeQuestionType', () => {
    it('keeps one correct option when switching to Single Choice', () => {
      const draft = readySingle()
      draft.type = 'MULTI'
      draft.correctOptionIds = ['o1', 'o2']
      changeQuestionType(draft, 'SINGLE')
      expect(draft.correctOptionIds).toEqual(['o1'])
    })

    it('keeps options when switching to Open Ended and back', () => {
      const draft = readySingle()
      changeQuestionType(draft, 'TEXT')
      changeQuestionType(draft, 'SINGLE')
      expect(draft.options[0].text).toBe('<p>A</p>')
      expect(draft.correctOptionIds).toEqual(['o1'])
    })

    it('puts back the default character limit when it was cleared', () => {
      const draft = newQuestionDraft()
      draft.maxChars = null
      changeQuestionType(draft, 'WORD_CLOUD')
      expect(draft.maxChars).toBe(20)
    })

    it('moves MAX Character to the new type\'s limit when it was the old default or is over the new limit', () => {
      const draft = newQuestionDraft()
      changeQuestionType(draft, 'TEXT')
      expect(draft.maxChars).toBe(300)
      changeQuestionType(draft, 'WORD_CLOUD')
      expect(draft.maxChars).toBe(20)
      changeQuestionType(draft, 'TEXT')
      expect(draft.maxChars).toBe(300)
      draft.maxChars = 60
      changeQuestionType(draft, 'WORD_CLOUD')
      expect(draft.maxChars).toBe(20)
      draft.maxChars = 12
      changeQuestionType(draft, 'TEXT')
      expect(draft.maxChars).toBe(12)
    })
  })

  describe('duplicateOptionIds', () => {
    it('lists the later copies only, and leaves empty options to optionText', () => {
      expect(Array.from(duplicateOptionIds([
        { id: 'o1', text: '<p>Option A</p>' },
        { id: 'o2', text: '<p>Option A</p>' },
        { id: 'o3', text: 'option&nbsp;a' },
        { id: 'o4', text: '<p></p>' },
        { id: 'o5', text: '<p></p>' },
        { id: 'o6', text: '<p>Option B</p>' },
      ]))).toEqual(['o2', 'o3'])
    })

    it('tells options with the same text apart by their image', () => {
      expect(duplicateOptionIds([
        { id: 'o1', text: '<p>Logo<img src="https://cdn/a.png"></p>' },
        { id: 'o2', text: '<p>Logo<img src="https://cdn/b.png"></p>' },
      ]).size).toBe(0)
    })
  })

  describe('questionIssues', () => {
    it('has none for a complete graded single choice question', () => {
      expect(questionIssues(readySingle())).toEqual([])
    })

    it('reports options that repeat another (case, spaces and markup ignored)', () => {
      const draft = readySingle()
      draft.options[1].text = '<p>  a </p>'
      expect(questionIssues(draft)).toEqual(['optionDuplicate'])
    })

    it('needs the question text', () => {
      const draft = readySingle()
      draft.text = '<p>&nbsp;</p>'
      expect(questionIssues(draft)).toEqual(['text'])
    })

    it('needs every option filled, with text or an image', () => {
      const draft = readySingle()
      draft.options[1].text = ''
      expect(questionIssues(draft)).toEqual(['optionText'])
      draft.options[1].text = '<img src="b.png">'
      expect(questionIssues(draft)).toEqual([])
    })

    it('needs 2 to 20 options', () => {
      const draft = readySingle()
      draft.options = [{ id: 'o1', text: 'A' }]
      expect(questionIssues(draft)).toContain('optionCount')
      draft.options = Array.from({ length: 20 }, (_, i) => ({ id: `o${i + 1}`, text: `X${i + 1}` }))
      expect(questionIssues(draft)).toEqual([])
      draft.options = Array.from({ length: 21 }, (_, i) => ({ id: `o${i + 1}`, text: `X${i + 1}` }))
      expect(questionIssues(draft)).toEqual(['optionCount'])
      expect(questionIssueMessage('optionCount', draft)).toBe('Add 2 to 20 options')
    })

    it('needs exactly one correct option for graded single choice', () => {
      const draft = readySingle()
      draft.correctOptionIds = []
      expect(questionIssues(draft)).toEqual(['correctSingle'])
      draft.correctOptionIds = ['o1', 'o2']
      expect(questionIssues(draft)).toEqual(['correctSingle'])
    })

    it('needs at least one correct option for graded multiple choice, ignoring deleted options', () => {
      const draft = readySingle()
      draft.type = 'MULTI'
      draft.correctOptionIds = ['o9']
      expect(questionIssues(draft)).toEqual(['correctMulti'])
      draft.correctOptionIds = ['o1', 'o2']
      expect(questionIssues(draft)).toEqual([])
    })

    it('needs no correct option for a poll', () => {
      const draft = readySingle()
      draft.mode = 'POLL'
      draft.correctOptionIds = []
      expect(questionIssues(draft)).toEqual([])
    })

    it('needs a whole character limit of 1 or more for open ended and word cloud, and no options', () => {
      const draft = newQuestionDraft()
      draft.text = 'Why?'
      draft.type = 'WORD_CLOUD'
      draft.maxChars = 20
      expect(questionIssues(draft)).toEqual([])
      for (const bad of [null, 0, -3, 2.5, 21]) {
        draft.maxChars = bad
        expect(questionIssues(draft)).toEqual(['maxChars'])
      }
      draft.type = 'TEXT'
      draft.maxChars = 300
      expect(questionIssues(draft)).toEqual([])
      draft.maxChars = 301
      expect(questionIssues(draft)).toEqual(['maxChars'])
      expect(questionIssueMessage('maxChars', draft)).toBe('Enter a character limit from 1 to 300')
    })

    it('needs exactly 1 word for word cloud only', () => {
      const draft = newQuestionDraft()
      draft.text = 'Why?'
      draft.type = 'WORD_CLOUD'
      draft.maxChars = 20
      for (const good of [1]) {
        draft.maxWords = good
        expect(questionIssues(draft)).toEqual([])
      }
      for (const bad of [null, 0, 2, 3, 1.5]) {
        draft.maxWords = bad
        expect(questionIssues(draft)).toEqual(['maxWords'])
      }
      draft.type = 'TEXT'
      expect(questionIssues(draft)).toEqual([])
    })
  })

  describe('text with an image', () => {
    it('keeps plain text as it is', () => {
      expect(splitTextWithImage('A < B & C ')).toEqual({ text: 'A < B & C ', imageUrl: '' })
      expect(joinTextWithImage('A < B', '')).toBe('A < B')
    })

    it('round-trips text and an image', () => {
      const stored = joinTextWithImage('A < B & "C"', 'https://cdn/x.png?a=1&b=2')
      expect(stored).toBe('A &lt; B &amp; &quot;C&quot;<img src="https://cdn/x.png?a=1&amp;b=2" alt="">')
      expect(splitTextWithImage(stored)).toEqual({ text: 'A < B & "C"', imageUrl: 'https://cdn/x.png?a=1&b=2' })
    })

    it('reads rich text saved earlier as its text and first image', () => {
      expect(splitTextWithImage('<p>Who is&nbsp;<b>Don</b></p><p><img src="a.png"></p>'))
        .toEqual({ text: 'Who is Don', imageUrl: 'a.png' })
    })
  })
})
