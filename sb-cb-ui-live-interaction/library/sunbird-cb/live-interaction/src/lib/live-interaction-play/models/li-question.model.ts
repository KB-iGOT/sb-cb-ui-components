// The question types of a Live Interaction form: the one copy for authoring (live-interaction-authoring) and play.
// They mirror the RTS question group API, so they are sent and read as they are (RTS protocol §5.2).

/** SINGLE = Single Choice, MULTI = Multiple Choice, TEXT = Open Ended, WORD_CLOUD = Word Cloud */
export type LiQuestionType = 'SINGLE' | 'MULTI' | 'TEXT' | 'WORD_CLOUD'

/** GRADED has correct option(s); POLL has none. Choice questions only. */
export type LiQuestionMode = 'GRADED' | 'POLL'

export interface LiOption {
  /** made by the client ('o1', 'o2', …), unique within its question */
  id: string
  text: string
  /** an option may be an image, with or without text (RTS protocol §5.2); http(s) or a same-site path. Read returns it when set */
  imageUrl?: string | null
}

export interface LiQuestion {
  /** the stored question's id (a UUID): read and create return it, it is not sent; the socket's questionId (protocol §5.2) */
  questionId?: string
  type: LiQuestionType
  /** SINGLE and MULTI only; read and create return null for the others */
  mode?: LiQuestionMode | null
  /** rich text (HTML) as the editor makes it, images included */
  text: string
  /** the question's image; read and create return null when there is none */
  questionImageUrl?: string | null
  /** SINGLE and MULTI only, 2 to 20 */
  options?: LiOption[]
  /** GRADED only: exactly 1 for SINGLE, at least 1 for MULTI */
  correctOptionIds?: string[]
  /** TEXT and WORD_CLOUD only; read and create return null for the others */
  maxChars?: number | null
  /**
   * WORD_CLOUD only: words per answer. Authoring saves LI_MAX_WORDS (1), and sends it only when
   * LiveInteractionConfig.maxWords; play reads absent as its own LI_MAX_WORDS (liMaxWords)
   */
  maxWords?: number | null
}
