// The question types of a Live Interaction form. A copy of the authoring types in the consumption library
// (live-interaction/models/live-interaction.model.ts), so this package does not depend on consumption.
// Keep the two in step: they mirror the RTS question group API, and hosts pass consumption's LiQuestion here.

/** SINGLE = Single Choice, MULTI = Multiple Choice, TEXT = Open Ended, WORD_CLOUD = Word Cloud */
export type LiQuestionType = 'SINGLE' | 'MULTI' | 'TEXT' | 'WORD_CLOUD'

/** GRADED has correct option(s); POLL has none. Choice questions only. */
export type LiQuestionMode = 'GRADED' | 'POLL'

export interface LiOption {
  /** made by the client ('o1', 'o2', …), unique within its question */
  id: string
  text: string
}

export interface LiQuestion {
  type: LiQuestionType
  /** SINGLE and MULTI only */
  mode?: LiQuestionMode
  text: string
  /** SINGLE and MULTI only, 2 to 8 */
  options?: LiOption[]
  /** GRADED only: exactly 1 for SINGLE, at least 1 for MULTI */
  correctOptionIds?: string[]
  /** TEXT and WORD_CLOUD only */
  maxChars?: number
}
