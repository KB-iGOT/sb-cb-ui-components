import * as XLSX from 'xlsx'
import { buildAiQuestionNodes } from './ai-question-nodes'
import { blankNumberOf, buildQuestionsCsv } from './ai-questions-csv'

/** One question of each type, the FTB with two blanks answered out of option order and a distractor. */
const response = {
  assessment_data: {
    questions: {
      'Multiple Choice Question': [{
        question_id: 'MCQ_001', question_type: 'MCQ', question_text: 'Which shape is the "full" moon, roughly?',
        options: [{ text: 'Square', index: 0 }, { text: 'Round, mostly', index: 1 }], correct_option_index: 1,
        difficulty_level: 'intermediate',
      }],
      'Multi-Choice Question': [{
        question_id: 'MCA_001', question_type: 'MULTICHOICE', question_text: 'Which are planets?',
        options: [{ text: 'Mars', index: 0 }, { text: 'Moon', index: 1 }, { text: 'Venus', index: 2 }],
        correct_option_index: [0, 2], difficulty_level: 'beginner',
      }],
      'FTB Question': [{
        question_id: 'FTB_001', question_type: 'FTB', question_text: 'The ____ rises in the ____.',
        options: [{ text: 'east', index: 0 }, { text: 'west', index: 1 }, { text: 'sun', index: 2 }],
        correct_option_index: [2, 0], difficulty_level: 'advanced',
      }],
      'MTF Question': [{
        question_id: 'MTF_001', question_type: 'MTF', matching_context: 'Match the planet with its colour.',
        pairs: [{ left: 'Mars', right: 'Red' }, { left: 'Neptune', right: 'Blue' }],
      }],
      'True/False Question': [{
        question_id: 'TF_001', question_type: 'TRUE_FALSE', question_text: 'The moon has light of its own.',
        correct_answer: 'false',
      }],
    },
    question_order: ['MCQ_001', 'MCA_001', 'FTB_001', 'MTF_001', 'TF_001'],
  },
}

function questions(compatibilityLevel: number): any[] {
  let count = 0
  const { nodes } = buildAiQuestionNodes(response, { compatibilityLevel }, () => `q${++count}`)
  return Object.values(nodes).map(node => node.metadata)
}

/** The CSV read back the way Bulk Upload Questions reads an uploaded file. */
function readBack(csv: string): { header: string[], rows: any[] } {
  const sheet = XLSX.read(csv, { type: 'binary', raw: true }).Sheets.Sheet1
  return {
    header: (XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] as string[]),
    rows: XLSX.utils.sheet_to_json(sheet, { raw: true }),
  }
}

const options = (count: number) => ([] as string[]).concat(...Array.from({ length: count }, (_, i) => [`Option${i + 1}`, `isOption${i + 1}Correct`]))

describe('buildQuestionsCsv', () => {
  it('should write a basic assessment in the basic bulk upload template, filling FTB blanks in order', () => {
    const basic = questions(6).filter(question => question.qType !== 'MCQ-SCA-TF')
    const { header, rows } = readBack(buildQuestionsCsv(basic))

    expect(header).toEqual(['QuestionNo', 'QuestionType', 'Question', ...options(7)])
    expect(rows).toEqual([
      {
        QuestionNo: '1', QuestionType: 'MCQ-SCA', Question: 'Which shape is the "full" moon, roughly?',
        Option1: 'Square', isOption1Correct: 'No', Option2: 'Round, mostly', isOption2Correct: 'Yes',
      },
      {
        QuestionNo: '2', QuestionType: 'MCQ-MCA', Question: 'Which are planets?',
        Option1: 'Mars', isOption1Correct: 'Yes', Option2: 'Moon', isOption2Correct: 'No', Option3: 'Venus', isOption3Correct: 'Yes',
      },
      {
        QuestionNo: '3', QuestionType: 'FTB', Question: 'The <blank> rises in the <blank>.',
        Option1: 'sun', isOption1Correct: 'Blank1', Option2: 'east', isOption2Correct: 'Blank2',
      },
      {
        QuestionNo: '4', QuestionType: 'MTF', Question: 'Match the planet with its colour.',
        Option1: 'Mars', isOption1Correct: 'Red', Option2: 'Neptune', isOption2Correct: 'Blue',
      },
    ])
  })

  it('should write the level, True/False and FTB distractors as the question weightage template does', () => {
    const { header, rows } = readBack(buildQuestionsCsv(questions(8), { withTagging: true }))

    expect(header).toEqual(['QuestionNo', 'QuestionType', 'Question', 'QuestionTagging', ...options(7)])
    expect(rows.map(row => row.QuestionTagging)).toEqual(['Medium', 'Easy', 'Difficult', 'Easy', 'Easy'])
    expect(rows[2]).toEqual(expect.objectContaining({
      Option1: 'east', isOption1Correct: 'Blank2', Option2: 'west', isOption2Correct: 'None', Option3: 'sun', isOption3Correct: 'Blank1',
    }))
    expect(rows[4]).toEqual(expect.objectContaining({
      QuestionType: 'T/F', Option1: 'True', isOption1Correct: 'No', Option2: 'False', isOption2Correct: 'Yes',
    }))
  })

  it('should quote cells holding commas, quotes or line breaks', () => {
    const csv = buildQuestionsCsv(questions(6).slice(0, 1))

    expect(csv.split('\r\n')[1]).toBe('1,MCQ-SCA,"Which shape is the ""full"" moon, roughly?",Square,No,"Round, mostly",Yes,,,,,,,,,,')
  })

  it('should add option columns for a question with more options than the template has', () => {
    const many = {
      qType: 'MCQ-SCA', body: '<p>Pick one</p>',
      editorState: { options: Array.from({ length: 9 }, (_, i) => ({ answer: i === 0, value: { body: `<p>o${i + 1}</p>`, value: i } })) },
    }
    const { header, rows } = readBack(buildQuestionsCsv([many]))

    expect(header).toEqual(['QuestionNo', 'QuestionType', 'Question', ...options(9)])
    expect([rows[0].Option9, rows[0].isOption9Correct]).toEqual(['o9', 'No'])
  })

  it('should write only the header when there are no questions', () => {
    expect(buildQuestionsCsv([]).split('\r\n')).toEqual([['QuestionNo', 'QuestionType', 'Question', ...options(7)].join(',')])
  })
})

describe('blankNumberOf', () => {
  it('should read basic answers by position and the others by the blank they name', () => {
    expect(blankNumberOf(true, 2)).toBe(3)
    expect(blankNumberOf('B2', 0)).toBe(2)
    expect(blankNumberOf('Blank 4', 0)).toBe(4)
    expect(blankNumberOf('none', 0)).toBeNull()
    expect(blankNumberOf(undefined, 0)).toBeNull()
  })
})
