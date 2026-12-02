/**
 * Writes question metadata, as buildAiQuestionNodes makes it, as a CSV in the bulk upload template
 * format, so the file can be edited and uploaded again through Bulk Upload Questions.
 */
import { questionPlainText } from './ai-question-nodes'

export interface IQuestionsCsvOptions {
  /** Question weightage assessments carry each question's level in a QuestionTagging column. */
  withTagging?: boolean
}

/** The bulk upload templates have seven option columns; more are added only when a question needs them. */
const MIN_OPTION_COLUMNS = 7
/** The template's QuestionType where it differs from the qType the editor uses. */
const TEMPLATE_QUESTION_TYPES: Record<string, string> = {
  'MCQ-SCA-TF': 'T/F',
}
const CHOICE_QTYPES = ['MCQ-SCA', 'MCQ-MCA', 'MCQ-SCA-TF']
/** A blank as the template writes it in the question text, <blank>, escaped. */
const TEMPLATE_BLANK_ENTITY = '&lt;blank&gt;'

export function buildQuestionsCsv(questions: any[], options: IQuestionsCsvOptions = {}): string {
  const optionColumns = Math.max(MIN_OPTION_COLUMNS, ...questions.map(question => optionsOf(question).length))
  const header = ['QuestionNo', 'QuestionType', 'Question']
  if (options.withTagging) {
    header.push('QuestionTagging')
  }
  for (let i = 1; i <= optionColumns; i++) {
    header.push(`Option${i}`, `isOption${i}Correct`)
  }

  const rows = questions.map((question, index) => {
    const cells = [String(index + 1), TEMPLATE_QUESTION_TYPES[question.qType] || question.qType, questionText(question)]
    if (options.withTagging) {
      cells.push(question.questionLevel || '')
    }
    const questionOptions = optionsOf(question)
    for (let i = 0; i < optionColumns; i++) {
      const option = questionOptions[i]
      cells.push(option ? questionPlainText(option.value?.body) : '', option ? optionAnswer(question.qType, option.answer, i) : '')
    }
    return cells
  })

  return [header, ...rows].map(cells => cells.map(csvCell).join(',')).join('\r\n')
}

/**
 * The blank an FTB option fills, counted from 1, or null for a distractor. Basic assessments store
 * true and fill the blanks in option order; the others store the blank as "B2".
 */
export function blankNumberOf(answer: any, optionIndex: number): number | null {
  if (answer === true) {
    return optionIndex + 1
  }
  const match = /^\s*(?:blank|b)\s*(\d+)\s*$/i.exec(String(answer ?? ''))
  return match ? Number(match[1]) : null
}

function optionsOf(question: any): any[] {
  return Array.isArray(question?.editorState?.options) ? question.editorState.options : []
}

/** The question as the template writes it: plain text, with each FTB blank as <blank>. */
function questionText(question: any): string {
  // Written as an entity so it outlasts the markup being taken out; questionPlainText then decodes it
  return questionPlainText(String(question.body || question.name || '').replace(/<input[^>]*>/gi, TEMPLATE_BLANK_ENTITY))
}

/** An option's isOptionNCorrect cell: Yes/No, the blank it fills, the text it matches, or its weight. */
function optionAnswer(qType: string, answer: any, optionIndex: number): string {
  if (CHOICE_QTYPES.includes(qType)) {
    return answer === true ? 'Yes' : 'No'
  }
  if (qType === 'FTB') {
    const blank = blankNumberOf(answer, optionIndex)
    return blank ? `Blank${blank}` : 'None'
  }
  if (qType === 'MTF') {
    return questionPlainText(answer)
  }
  return String(answer ?? '')
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
