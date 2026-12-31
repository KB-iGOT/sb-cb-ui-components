import { InjectionToken } from '@angular/core'
import { Observable } from 'rxjs'
import { LI_DEFAULT_API_BASE } from '../../live-interaction-authoring/constants/live-interaction.constants'
import { LiContext, LiPerson, LiQuestionGroupDetail, LiReport, LiRole, RtsJoinResult } from '../models/li-play.model'
import type { LiReportDownloadType } from '../services/li-report-api'
import type { RtsConnection } from '../services/rts-connection'

/** Every display string of the play screens, so a host can localize them */
export interface LiPlayLabels {
  back: string
  coordinatorView: string
  stageView: string
  /** "14 Questions" */
  questions: string
  /** "1 Question" */
  question: string
  createdOn: string
  /** the header's "Session Date and Time Dec 22, 2026, 10:00 - 12:00" */
  sessionDateTime: string
  tabLobby: string
  tabDeck: string
  tabReports: string
  /** the card's label for a selected question that is not live */
  preview: string
  /** {live}: the question learners see; {n}: the selected one */
  previewHint: string
  completedHint: string
  launch: string
  launching: string
  launchConfirm: string
  launchConfirmYes: string
  cancel: string
  launchFailed: string
  requestTimeout: string
  displayQr: string
  joinCode: string
  qrAlt: string
  usersJoined: string
  noneJoined: string
  joined: string
  left: string
  live: string
  paused: string
  ended: string
  waiting: string
  sessionEnded: string
  /** lobby top-right, in place of Display QR in Stage View, once the run has ended */
  sessionCompleted: string
  /** lobby, over the QR, on any day but the session's: {date} is the session day */
  notSessionDay: string
  /** lobby, under the disabled Launch, while the batch has no learners */
  noBatchLearners: string
  viewReport: string
  connecting: string
  reconnecting: string
  unreachable: string
  sessionFull: string
  retry: string
  leaveConfirm: string
  leaveConfirmYes: string
  /** the leave dialog's cancel: stay on the page */
  leaveStay: string
  /** the leave dialog's third choice: END_SESSION, then leave */
  leaveEndForAll: string
  justNow: string
  /** {n} is replaced by the number */
  minutesAgo: string
  hoursAgo: string
  daysAgo: string
  // Question Deck
  /** bold lead of the not-launched banner */
  deckNotLaunched: string
  /** {lobby} becomes the View Lobby link */
  deckNotLaunchedHint: string
  prev: string
  next: string
  start: string
  stop: string
  resume: string
  revealAnswer: string
  closeSession: string
  closeSessionConfirm: string
  closeSessionConfirmYes: string
  sessionClosed: string
  actionFailed: string
  timer: string
  timerInfo: string
  /** "30 sec" */
  timerUnit: string
  timerDecrease: string
  timerIncrease: string
  /** the change waits for the next push (no UPDATE_TIMER, B7) */
  timerNextHint: string
  showResults: string
  showResultsHint: string
  /** switched off after this question's results were sent: they cannot be taken back (no HIDE_RESULTS, B12) */
  showResultsOneWay: string
  liveResults: string
  liveResultsHint: string
  /** "34 responded" */
  responded: string
  /** "34 answered" */
  answered: string
  /** "120s timer"; {n} is the seconds */
  timerMeta: string
  noTimeLimit: string
  endingSoon: string
  /** {n} learners joined */
  learnersJoined: string
  /** {n} responses received */
  responsesReceived: string
  resultsClosed: string
  answersClosed: string
  questionsHeading: string
  /** {n} of {total} */
  questionOf: string
  participants: string
  noResponses: string
  /** {n}; the count line above "Who responded", always shown (also with B8 off) */
  respondedCount: string
  /** respondedCount for exactly one person */
  respondedCountOne: string
  /** {t} is mm:ss, e.g. "00:12 ago" */
  elapsedAgo: string
  typeSingle: string
  typeMulti: string
  typeText: string
  typeWordCloud: string
  graded: string
  poll: string
  textAnswerHint: string
  wordCloudHint: string
  anonymous: string
  currentlyShowing: string
  completed: string
  noQuestions: string
  showOptions: string
  hideOptions: string
  // Stage View
  /** the waiting screen, over the blurred QR */
  stageWaitingToLaunch: string
  /** the QR screen, before a question is shown */
  stageWaitingToStart: string
  /** "{n} joined" on the QR screen */
  stageJoined: string
  /** the end screen's heading */
  stageThankYou: string
  /** under the end screen's heading: the run is over, nothing reconnects */
  stageSessionEnded: string
  /** "{n} questions run" on the end screen */
  stageQuestionsRun: string
  /** "1 question run" */
  stageQuestionRun: string
  /** "{n} learners joined" on the end screen */
  stageLearnersJoined: string
  /** "1 learner joined" */
  stageLearnerJoined: string
  // Reports
  /** the heading over the cards */
  reportsHeading: string
  /** before the run ends (WAITING, or no status) */
  reportsBeforeEnd: string
  /** while the run is live; {deck} becomes the Question Deck link */
  reportsLive: string
  reportsLoading: string
  reportsFailed: string
  /** the host has no report API (no getReport) */
  reportsUnavailable: string
  /** "{n} responses" */
  reportResponses: string
  /** "1 response" */
  reportResponse: string
  /** "{n}% correct" */
  reportCorrect: string
  /** a question nobody answered */
  reportNoResponses: string
  /** read out for a correct option */
  correctAnswer: string
  /** open-ended report: more answers than the first few */
  viewMore: string
  viewLess: string
  whoResponded: string
  /** {n}; the link under an answer card's first names, opens everyone */
  moreRespondents: string
  /** closes the "who responded" dialog */
  closeLabel: string
  /** graded multiple choice after the reveal: the two groups' headings */
  respondentsCorrect: string
  respondentsIncorrect: string
  hideRespondents: string
  /** the respondents panel's heading */
  respondentsHint: string
  /** graded multiple choice: the panel lists everyone, Correct / Incorrect, with no option list */
  respondentsVerdictHint: string
  respondentsLoading: string
  respondentsFailed: string
  /** the Reports tab's download menu button */
  downloadReport: string
  /** the menu's options: one row per learner per question, or one row per option / word */
  downloadRespondents: string
  downloadQuestionResults: string
  /** the button while a file is being prepared */
  downloadPreparing: string
  downloadFailed: string
  /** a report asked for before the run ended (RTS_SESSION_NOT_ENDED) */
  reportNotEnded: string
  /** too many report reads in a minute (RTS_TOO_MANY_REQUESTS) */
  reportTooManyRequests: string
  // Learner: the answer form
  answerPickOne: string
  answerPickMany: string
  answerTextPlaceholder: string
  /** "{n}/{max}" characters */
  answerCharCount: string
  answerWordPlaceholder: string
  /** Word cloud: the typed answer has a space in it */
  answerWordNoSpaces: string
  answerAddWord: string
  /** read out for a word chip's ×; {word} */
  answerRemoveWord: string
  /** "Up to 3 words" */
  /** Word cloud's hint: {n} words, {max} characters each */
  answerWordsHint: string
  /** the hint when the question takes one word */
  answerWordHintOne: string
  answerSubmit: string
  answerSending: string
  /** marks the learner's own choice in review */
  answerYours: string
  /** the learner's choice was not a correct one (revealed) */
  answerNotCorrect: string
  /** an image-only option's alt; {n} is its number */
  optionImageAlt: string
  // Learner: the stage (learner spec §3.3)
  learnerNotStartedTitle: string
  learnerNotStartedBody: string
  learnerNotStartedPill: string
  learnerStartedTitle: string
  learnerStartedBody: string
  learnerStartedPill: string
  /** Started when the run's status is not known (no lookup): Join, without saying the coordinator has started */
  learnerJoinTitle: string
  learnerJoinBody: string
  learnerJoin: string
  /** the join code field on Started (config.learnerJoinCode) */
  learnerCodeLabel: string
  learnerCodePlaceholder: string
  /** 400 RTS_INVALID_CODE */
  learnerCodeInvalid: string
  /** 429 RTS_TOO_MANY_REQUESTS: too many wrong codes, or too many tries */
  learnerCodeTooMany: string
  /** 409 RTS_SESSION_NOT_LIVE on Join, when the host has no status lookup to wait on */
  learnerCodeNotLive: string
  /** the connect on the session day said the run is not live: the coordinator has not started it */
  learnerCoordinatorNotStartedTitle: string
  learnerCoordinatorNotStartedBody: string
  /** connect again, after "not started" */
  learnerCheckAgain: string
  learnerWaitingTitle: string
  learnerWaitingBody: string
  learnerWaitingPill: string
  learnerLeave: string
  /** "Question {n}" when the total is not known (B14) */
  learnerQuestionN: string
  learnerRecordedTitle: string
  learnerRecordedBody: string
  learnerResultsTitle: string
  /** results shown on a graded question that is not revealed yet: no bars, no answer, until Reveal Answer */
  learnerRevealPending: string
  /** results shown on a poll, word cloud or open-ended question: no results until the coordinator's Reveal */
  learnerResultsPending: string
  learnerRevealedTitle: string
  /** {n}: the question's number */
  learnerTimesUpTitle: string
  /** the same, when the number is not known */
  learnerTimesUp: string
  learnerTimesUpBody: string
  learnerTooLate: string
  learnerSendFailed: string
  learnerPaused: string
  learnerEndedTitle: string
  learnerEndedBody: string
  /** the run is over and this learner was not in it (the connect on load said ended) */
  learnerSessionCompletedTitle: string
  learnerSessionCompletedBody: string
  learnerSessionOverTitle: string
  learnerSessionOverBody: string
  learnerUpcomingTitle: string
  learnerUpcomingBody: string
  learnerUpcomingPill: string
  learnerReconnecting: string
  learnerLostTitle: string
  learnerLostBody: string
  learnerRejoin: string
  learnerNotEnrolled: string
  learnerSwitchPrompt: string
  learnerSwitchYes: string
  learnerMinimize: string
  /** the stage bar's Full screen toggle */
  learnerFullscreen: string
  learnerExitFullscreen: string
  learnerMinimized: string
  learnerRestore: string
  // Learner: the stage per the learner Figma (frames 02 – 09, G1, G2)
  /** joined, the coordinator has not started: "Waiting for the session to start" */
  learnerWaitingStartTitle: string
  learnerWaitingStartBody: string
  learnerWaitingStartPill: string
  learnerHowItWorks: string
  learnerHowStep1: string
  learnerHowStep2: string
  learnerHowStep3: string
  /** the program card: "Facilitated by" over the facilitator's name */
  learnerFacilitatedBy: string
  /** {n} people connected */
  learnerParticipantsJoined: string
  learnerParticipantJoined: string
  /** Response recorded: the line under the title */
  learnerRecordedNote: string
  /** the answer card's heading; {n}: the question's number */
  learnerYourAnswerQ: string
  learnerYourAnswer: string
  /** the pill on Response recorded and Time's up */
  learnerNextQuestionPill: string
  /** after the last question (the push carries the total) */
  learnerLastQuestionPill: string
  /** after a question when the total is not known: no promise of another */
  learnerWaitingCoordinatorPill: string
  /** Time's up: the line under the title, and the "missed it" note */
  learnerTimesUpNote: string
  learnerTimesUpMissed: string
  learnerReconnectingBody: string
  /** {n}: the reconnect attempt */
  learnerReconnectingAttempt: string
  learnerAnswersSaved: string
  /** the answer form's button while the socket reconnects, and after a failed send */
  learnerWaitingConnection: string
  learnerRetrySubmit: string
  learnerRejoinSession: string
  learnerBackToProgram: string
  learnerBackToHome: string
  // Learner: the leave dialog (§3.5)
  leaveDialogTitle: string
  leaveDialogBody: string
  leaveDialogLeave: string
  leaveDialogStay: string
  leaveDialogClose: string
  // Learner: the PiP (§3.4); recorded, time's up, reconnecting, lost and rejoin reuse the stage's labels
  pipLive: string
  pipNotStarted: string
  pipReconnecting: string
  pipOffline: string
  pipEnded: string
  /** the header when the form has no title */
  pipDefaultTitle: string
  pipGenericTitle: string
  pipNotStartedTitle: string
  pipNotStartedBody: string
  /** {n}: the question's number */
  pipQuestionTitle: string
  /** the same, without a number */
  pipQuestionOpen: string
  pipQuestionBody: string
  /** "0:25 left"; {t} */
  pipTimeLeft: string
  pipEndedTitle: string
  pipExpand: string
  pipClose: string
  /** the drag handle, read out */
  pipMove: string
  /** the PiP region, read out */
  pipRegion: string
}

/**
 * Controls the RTS doc does not have yet (runtime spec §5). All off by default; a host turns one on once the
 * backend ships it. FakeRtsConnection supports each.
 */
export interface LiPlayFeatures {
  /** B7: UPDATE_TIMER → TIMER_UPDATED, so the timer changes while answers are open */
  updateTimer: boolean
  /**
   * B12: HIDE_RESULTS → RESULTS_HIDDEN, so Show results can be turned off again. Only the fake connection reads this: the
   * coordinator page always sends HIDE_RESULTS and copes with a server that does not know it
   */
  hideResults: boolean
  /** B8: ANSWER_RECEIVED and currentPush.respondents, so the panel lists who responded */
  respondents: boolean
  /** B14: questionIndex in pushes and pushes[] in SESSION_STATE, so completed questions survive a refresh */
  questionProgress: boolean
}

/** The deck's timer stepper (screens spec D11) */
export interface LiPlayTimerConfig {
  defaultSec: number
  stepSec: number
  minSec: number
  maxSec: number
}

export interface LiPlayReconnectConfig {
  /** wait before each attempt; the last value repeats if there are more attempts than delays */
  delaysMs: number[]
  attempts: number
}

/**
 * How a socket gets into its room. pass: validate first for a single-use pass, then /ws?pass= (RTS protocol §1.1).
 * query: the room key, user and role in the socket URL, /ws?roomKey=&userId=&name=&role=[&view=STAGE] (§1.3).
 */
export type LiSocketMode = 'pass' | 'query'

export interface LiPlayConfig {
  /** pass (default) or query; see LiSocketMode */
  socketMode: LiSocketMode
  /**
   * The RTS socket, e.g. wss://portal.<env>/rts/ws. Empty: the page's own host, wss://<location.host>/rts/ws.
   * A join result's socketUrl wins over both.
   */
  socketUrl: string
  /** the join API, for the host's LI_PLAY_HOST.join; relative like the library's other portal APIs */
  joinPath: string
  reconnect: LiPlayReconnectConfig
  /** a request with no _RESULT by then fails with TIMEOUT */
  requestTimeoutMs: number
  /**
   * An open socket sends PING this often (RTS protocol §5.7); after two beats with nothing from the server it counts
   * as dropped and reconnects. 0: no heartbeat.
   */
  heartbeatMs: number
  labels: LiPlayLabels
  features: LiPlayFeatures
  timer: LiPlayTimerConfig
  /** the countdown reads "ending soon" under this many seconds */
  endingSoonSec: number
  /** learner: how often to ask for the run's status (B10) before Join */
  statusPollMs: number
  /** learner: Join asks for the coordinator's 6-digit code (a host may check it; the validate request never carries it) */
  learnerJoinCode: boolean
}

/** What a host may provide; anything left out takes the default */
export interface LiPlayConfigInput {
  socketMode?: LiSocketMode
  socketUrl?: string
  joinPath?: string
  reconnect?: Partial<LiPlayReconnectConfig>
  requestTimeoutMs?: number
  /** 0 turns the heartbeat off */
  heartbeatMs?: number
  labels?: Partial<LiPlayLabels>
  /**
   * Looks a label up each time a screen reads it (e.g. the portal's i18n JSON through ngx-translate), so a language
   * loaded after start-up still shows. Nothing (null, undefined, '') falls back to `labels`, then to the default.
   */
  labelSource?: LiLabelSource
  features?: Partial<LiPlayFeatures>
  timer?: Partial<LiPlayTimerConfig>
  endingSoonSec?: number
  statusPollMs?: number
  learnerJoinCode?: boolean
}

export const LI_PLAY_DEFAULT_LABELS: LiPlayLabels = {
  back: 'Back',
  coordinatorView: 'Coordinator',
  stageView: 'Stage View',
  questions: 'Questions',
  question: 'Question',
  createdOn: 'Created On',
  sessionDateTime: 'Session Date and Time',
  tabLobby: 'View Lobby',
  tabDeck: 'Question Deck',
  tabReports: 'Reports',
  preview: 'Preview',
  previewHint: 'Learners still see Q{live}. Press Start to show Q{n}.',
  completedHint: 'Q{n} is completed. Learners still see Q{live}.',
  launch: 'Launch Live Interaction',
  launching: 'Launching…',
  launchConfirm: 'Launch this Live Interaction? Learners can join and the QR code becomes visible.',
  launchConfirmYes: 'Launch',
  cancel: 'Cancel',
  launchFailed: 'Could not launch the Live Interaction. Please try again.',
  requestTimeout: 'The live service did not respond. Please try again.',
  displayQr: 'Display QR in Stage View',
  joinCode: 'Join code',
  qrAlt: 'QR code to join the Live Interaction',
  usersJoined: 'Number of Users Joined',
  noneJoined: 'No one has joined yet',
  joined: 'Joined',
  left: 'Left',
  live: 'Live',
  paused: 'Paused',
  ended: 'Ended',
  waiting: 'Not started',
  sessionEnded: 'Session has ended',
  sessionCompleted: 'Session already completed',
  notSessionDay: 'Live Interaction can be launched only on the session day ({date})',
  noBatchLearners: 'No learners have joined this batch yet',
  viewReport: 'View report',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  unreachable: 'Can\'t reach live service',
  sessionFull: 'This session is full',
  retry: 'Retry',
  leaveConfirm: 'The live interaction is going on. If you leave, it carries on only while another coordinator is in it; otherwise it ends for everyone.',
  leaveConfirmYes: 'Leave',
  leaveStay: 'Stay',
  leaveEndForAll: 'End for everyone',
  justNow: 'just now',
  minutesAgo: '{n} min ago',
  hoursAgo: '{n} hr ago',
  daysAgo: '{n} d ago',
  deckNotLaunched: 'Live interaction is yet to be launched.',
  deckNotLaunchedHint: 'You can view the questions here or go to "{lobby}" to launch the Live Interaction.',
  prev: 'Prev',
  next: 'Next',
  start: 'Start',
  stop: 'Stop',
  resume: 'Resume',
  revealAnswer: 'Reveal Answer',
  closeSession: 'Close Session',
  closeSessionConfirm: 'Close this session for everyone? Learners can no longer respond.',
  closeSessionConfirmYes: 'Close Session',
  sessionClosed: 'Session closed - Responses are no longer being collected.',
  actionFailed: 'That did not go through. Please try again.',
  timer: 'Timer',
  timerInfo: 'Off: no time limit. On: answers close when the time runs out.',
  timerUnit: 'sec',
  timerDecrease: 'Less time',
  timerIncrease: 'More time',
  timerNextHint: 'The new time applies to the next question.',
  showResults: 'Show live results on learners\' device',
  showResultsHint: 'Learners see how everyone is responding in real time',
  showResultsOneWay: 'Off from the next question. This question\'s results were already sent to learners.',
  liveResults: 'Live results',
  liveResultsHint: 'Share this tab with learners and keep the facilitator controls on the right',
  responded: 'responded',
  answered: 'answered',
  timerMeta: '{n}s timer',
  noTimeLimit: 'No time limit',
  endingSoon: 'Ending soon',
  learnersJoined: '{n} learners joined',
  responsesReceived: '{n} responses received',
  resultsClosed: 'Results closed',
  answersClosed: 'Closed',
  questionsHeading: 'Questions learners will see',
  questionOf: 'Question {n} of {total}',
  participants: 'Participants',
  noResponses: 'No responses yet',
  respondedCount: '{n} people responded',
  respondedCountOne: '1 person responded',
  elapsedAgo: '{t} ago',
  typeSingle: 'Single choice',
  typeMulti: 'Multiple choice',
  typeText: 'Open-ended',
  typeWordCloud: 'Word cloud',
  graded: 'graded',
  poll: 'poll',
  textAnswerHint: 'Learners type their answer',
  wordCloudHint: 'Learners answer in one word',
  anonymous: 'Anonymous',
  currentlyShowing: 'Currently Showing',
  completed: 'Completed',
  noQuestions: 'This form has no questions.',
  showOptions: 'Show options',
  hideOptions: 'Hide options',
  stageWaitingToLaunch: 'Waiting for the coordinator to launch',
  stageWaitingToStart: 'Waiting to start',
  stageJoined: '{n} joined',
  stageThankYou: 'Thank you for taking part',
  stageSessionEnded: 'This offline session has ended.',
  stageQuestionsRun: '{n} questions run',
  stageQuestionRun: '{n} question run',
  stageLearnersJoined: '{n} learners joined',
  stageLearnerJoined: '{n} learner joined',
  reportsHeading: 'QUESTION BY QUESTION',
  reportsBeforeEnd: 'Reports appear here after the live interaction ends',
  reportsLive: 'Live now: see {deck}',
  reportsLoading: 'Loading report…',
  reportsFailed: 'Couldn\'t load the report',
  reportsUnavailable: 'Reports aren\'t available yet',
  reportResponses: '{n} responses',
  reportResponse: '{n} response',
  reportCorrect: '{n}% correct',
  reportNoResponses: 'No responses',
  correctAnswer: 'Correct answer',
  viewMore: 'View more',
  viewLess: 'View less',
  whoResponded: 'Who responded',
  moreRespondents: '+{n} more',
  closeLabel: 'Close',
  respondentsCorrect: 'Correct',
  respondentsIncorrect: 'Incorrect',
  hideRespondents: 'Hide respondents',
  respondentsHint: 'Coordinator only — tap an answer to see who chose it',
  respondentsVerdictHint: 'Coordinator only — who responded and what they chose',
  respondentsLoading: 'Loading respondents…',
  respondentsFailed: 'Couldn\'t load who responded',
  downloadReport: 'Download report',
  downloadRespondents: 'Respondents',
  downloadQuestionResults: 'Question results',
  downloadPreparing: 'Preparing…',
  downloadFailed: 'Couldn\'t download the report',
  reportNotEnded: 'Report will be available after the session ends',
  reportTooManyRequests: 'Too many requests. Please wait a minute and try again.',
  answerPickOne: 'Choose one answer',
  answerPickMany: 'Choose all that apply',
  answerTextPlaceholder: 'Type your answer',
  answerCharCount: '{n}/{max}',
  answerWordPlaceholder: 'Type one word',
  answerWordNoSpaces: 'Enter only one word, without spaces',
  answerAddWord: 'Add',
  answerRemoveWord: 'Remove {word}',
  answerWordsHint: 'Up to {n} words, {max} characters each',
  answerWordHintOne: 'One word, no spaces, up to {max} characters',
  answerSubmit: 'Submit response',
  answerSending: 'Sending…',
  answerYours: 'Your answer',
  answerNotCorrect: 'Not correct',
  optionImageAlt: 'Option {n}',
  learnerNotStartedTitle: 'This live interaction hasn\'t started yet',
  learnerNotStartedBody: 'Your program coordinator hasn\'t opened this activity yet. When they begin the session it will open here automatically.',
  learnerNotStartedPill: 'Waiting for coordinator to begin',
  learnerStartedTitle: 'Your coordinator has started the activity',
  learnerStartedBody: 'The live room is now open. Tap Join to enter and wait for the first question.',
  learnerStartedPill: 'Live now · you can join',
  learnerJoinTitle: 'Join the live interaction',
  learnerJoinBody: 'Tap Join to enter the live room. If your coordinator hasn\'t started it yet, we\'ll let you know here.',
  learnerJoin: 'Join live interaction',
  learnerCodeLabel: 'Enter the 6-digit code shown by your coordinator',
  learnerCodePlaceholder: '000000',
  learnerCodeInvalid: 'That code isn\'t right. Check the code on the screen and try again.',
  learnerCodeTooMany: 'Too many attempts. Please wait a few minutes, then try again.',
  learnerCodeNotLive: 'This live interaction hasn\'t started yet. Try again once your coordinator starts it.',
  learnerCoordinatorNotStartedTitle: 'Program coordinator has not started',
  learnerCoordinatorNotStartedBody: 'Your program coordinator has not started this live interaction yet. Check again once they start it.',
  learnerCheckAgain: 'Check again',
  learnerWaitingTitle: 'Waiting for the first question',
  learnerWaitingBody: 'You\'re in the live room. Your coordinator will push the first question shortly — it appears here automatically.',
  learnerWaitingPill: 'Connected · waiting for first question',
  learnerLeave: 'Leave session',
  learnerQuestionN: 'Question {n}',
  learnerRecordedTitle: 'Response recorded',
  learnerRecordedBody: 'Waiting for the coordinator…',
  learnerResultsTitle: 'Results',
  learnerRevealPending: 'Waiting for the coordinator to reveal the answer…',
  learnerResultsPending: 'Waiting for the coordinator to reveal the results…',
  learnerRevealedTitle: 'Answer revealed',
  learnerTimesUpTitle: 'Time\'s up for Question {n}',
  learnerTimesUp: 'Time\'s up',
  learnerTimesUpBody: 'Watch the main screen for what comes next',
  learnerTooLate: 'Answers closed before your response was sent',
  learnerSendFailed: 'Your response didn\'t go through. Please try again.',
  learnerPaused: 'Connection to the coordinator was lost. They\'ll be back shortly.',
  learnerEndedTitle: 'Session complete!',
  learnerEndedBody: 'Thank you for taking part. Your responses have been shared with the facilitator.',
  learnerSessionCompletedTitle: 'The session is completed',
  learnerSessionCompletedBody: 'This live interaction has ended.',
  learnerSessionOverTitle: 'Session over',
  learnerSessionOverBody: 'This offline session has ended, so its live interaction is closed.',
  learnerUpcomingTitle: 'Live interaction not open yet',
  learnerUpcomingBody: 'This live interaction opens on the day of the session. Come back then to join.',
  learnerUpcomingPill: 'Opens on the session day',
  learnerReconnecting: 'Trying to reconnect…',
  learnerLostTitle: 'Connection lost',
  learnerLostBody: 'We couldn\'t reconnect you to the session. Check your internet, then rejoin to continue.',
  learnerRejoin: 'Rejoin',
  learnerNotEnrolled: 'You\'re not enrolled in this batch.',
  learnerSwitchPrompt: 'You\'re in another live session. Leave it to open this one?',
  learnerSwitchYes: 'Leave and open this one',
  learnerMinimize: 'Minimize',
  learnerFullscreen: 'Full screen',
  learnerExitFullscreen: 'Exit full screen',
  learnerMinimized: 'The live interaction is currently minimized. Click \'Restore\' to return to the full-screen view and continue.',
  learnerRestore: 'Restore',
  learnerWaitingStartTitle: 'Waiting for the session to start',
  learnerWaitingStartBody: 'Your program coordinator will start the session shortly. The first question will appear here automatically — please keep this screen open.',
  learnerWaitingStartPill: 'Waiting for coordinator…',
  learnerHowItWorks: 'How it works',
  learnerHowStep1: 'Wait here — the coordinator starts the session',
  learnerHowStep2: 'Answer each question before its timer ends',
  learnerHowStep3: 'See the room\'s results on the main screen',
  learnerFacilitatedBy: 'Facilitated by',
  learnerParticipantsJoined: '{n} participants have joined',
  learnerParticipantJoined: '{n} participant has joined',
  learnerRecordedNote: 'Thanks! Look at the main screen to see how the room answered.',
  learnerYourAnswerQ: 'Your answer · Question {n}',
  learnerYourAnswer: 'Your answer',
  learnerNextQuestionPill: 'Waiting for the next question…',
  learnerLastQuestionPill: 'That was the last question · the coordinator will wrap up shortly',
  learnerWaitingCoordinatorPill: 'Waiting for the coordinator…',
  learnerTimesUpNote: 'Responses for this question are closed. Watch the main screen for the results.',
  learnerTimesUpMissed: 'Missed this one? No problem — you can still answer any question that opens next.',
  learnerReconnectingBody: 'Your connection is unstable. We\'re reconnecting you to the session — please keep this page open.',
  learnerReconnectingAttempt: 'Reconnecting… attempt {n}',
  learnerAnswersSaved: 'Answers you submitted before the connection dropped are saved.',
  learnerWaitingConnection: 'Waiting for connection…',
  learnerRetrySubmit: 'Retry submit',
  learnerRejoinSession: 'Rejoin session',
  learnerBackToProgram: 'Back to Program',
  learnerBackToHome: 'Back to Home',
  leaveDialogTitle: 'Leave the live session?',
  leaveDialogBody: 'You\'ll stop receiving questions. Answers you\'ve already submitted are saved, and you can rejoin from the program page while the session is live.',
  leaveDialogLeave: 'Leave session',
  leaveDialogStay: 'Stay in session',
  leaveDialogClose: 'Close',
  pipLive: 'LIVE',
  pipNotStarted: 'NOT STARTED',
  pipReconnecting: 'RECONNECTING',
  pipOffline: 'OFFLINE',
  pipEnded: 'ENDED',
  pipDefaultTitle: 'Live session',
  pipGenericTitle: 'Expand to view and respond',
  pipNotStartedTitle: 'Session starting soon',
  pipNotStartedBody: 'Waiting for the coordinator to begin…',
  pipQuestionTitle: 'Question {n} is open',
  pipQuestionOpen: 'A question is open',
  pipQuestionBody: 'Expand to answer',
  pipTimeLeft: '{t} left',
  pipEndedTitle: 'Session ended',
  pipExpand: 'Expand',
  pipClose: 'Leave live session',
  pipMove: 'Move. Drag, or use the arrow keys',
  pipRegion: 'Live interaction',
}

/** Every feature off: the client follows the RTS doc as it stands */
export const LI_PLAY_DEFAULT_FEATURES: LiPlayFeatures = {
  updateTimer: false,
  hideResults: false,
  respondents: false,
  questionProgress: false,
}

/** 120 s once the coordinator turns the timer on (it starts off), ± 10 s, 10 s to 10 min (D11) */
export const LI_PLAY_DEFAULT_TIMER: LiPlayTimerConfig = {
  defaultSec: 120,
  stepSec: 10,
  minSec: 10,
  maxSec: 600,
}

export const LI_PLAY_DEFAULT_ENDING_SOON_SEC = 10

/** RTS doc §11 / runtime spec §6.3: 1, 2, 4, 8, 16, 30 s, 6 attempts */
export const LI_PLAY_DEFAULT_RECONNECT: LiPlayReconnectConfig = {
  delaysMs: [1000, 2000, 4000, 8000, 16000, 30000],
  attempts: 6,
}

export const LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS = 10000

/** PING every 15 s: a silent socket counts as dropped after about 30 – 45 s (the server's idle timeout is 50 s) */
export const LI_PLAY_DEFAULT_HEARTBEAT_MS = 15000

export const LI_PLAY_DEFAULT_STATUS_POLL_MS = 10000

export const LI_PLAY_DEFAULT_CONFIG: LiPlayConfig = {
  socketMode: 'pass',
  socketUrl: '',
  joinPath: `${LI_DEFAULT_API_BASE}/join`,
  reconnect: LI_PLAY_DEFAULT_RECONNECT,
  requestTimeoutMs: LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS,
  heartbeatMs: LI_PLAY_DEFAULT_HEARTBEAT_MS,
  labels: LI_PLAY_DEFAULT_LABELS,
  features: LI_PLAY_DEFAULT_FEATURES,
  timer: LI_PLAY_DEFAULT_TIMER,
  endingSoonSec: LI_PLAY_DEFAULT_ENDING_SOON_SEC,
  statusPollMs: LI_PLAY_DEFAULT_STATUS_POLL_MS,
  learnerJoinCode: true,
}

function positive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && isFinite(value) && value > 0 ? value : fallback
}

/** the host's timer on top of the default, kept sane: min ≤ default ≤ max */
function resolveTimer(input?: Partial<LiPlayTimerConfig>): LiPlayTimerConfig {
  const given = input || {}
  const minSec = positive(given.minSec, LI_PLAY_DEFAULT_TIMER.minSec)
  const maxSec = Math.max(minSec, positive(given.maxSec, LI_PLAY_DEFAULT_TIMER.maxSec))
  const defaultSec = Math.min(maxSec, Math.max(minSec, positive(given.defaultSec, LI_PLAY_DEFAULT_TIMER.defaultSec)))
  return { defaultSec, stepSec: positive(given.stepSec, LI_PLAY_DEFAULT_TIMER.stepSec), minSec, maxSec }
}

/** A host's label lookup (LiPlayConfigInput.labelSource) */
export type LiLabelSource = (key: keyof LiPlayLabels) => string | null | undefined

/**
 * The labels: the defaults with the host's on top. With a label source, each label is a getter that asks the source
 * first, so the screens show the host's current text without the library knowing where it comes from.
 */
export function resolveLiPlayLabels(given?: Partial<LiPlayLabels> | null, source?: LiLabelSource | null): LiPlayLabels {
  const base: LiPlayLabels = { ...LI_PLAY_DEFAULT_LABELS, ...(given || {}) }
  if (typeof source !== 'function') {
    return base
  }
  const labels = {} as LiPlayLabels
  ;(Object.keys(base) as (keyof LiPlayLabels)[]).forEach(key => {
    Object.defineProperty(labels, key, {
      enumerable: true,
      get: () => {
        let value: string | null | undefined = null
        try {
          value = source(key)
        } catch {
          value = null
        }
        return typeof value === 'string' && value ? value : base[key]
      },
    })
  })
  return labels
}

/** The defaults with the host's values on top */
export function resolveLiPlayConfig(input?: LiPlayConfigInput | null): LiPlayConfig {
  const given = input || {}
  return {
    socketMode: given.socketMode === 'query' ? 'query' : 'pass',
    socketUrl: given.socketUrl !== undefined ? given.socketUrl : LI_PLAY_DEFAULT_CONFIG.socketUrl,
    joinPath: given.joinPath || LI_PLAY_DEFAULT_CONFIG.joinPath,
    reconnect: { ...LI_PLAY_DEFAULT_RECONNECT, ...(given.reconnect || {}) },
    requestTimeoutMs: given.requestTimeoutMs && given.requestTimeoutMs > 0
      ? given.requestTimeoutMs : LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS,
    heartbeatMs: given.heartbeatMs !== undefined && given.heartbeatMs >= 0 ? given.heartbeatMs : LI_PLAY_DEFAULT_HEARTBEAT_MS,
    labels: resolveLiPlayLabels(given.labels, given.labelSource),
    features: { ...LI_PLAY_DEFAULT_FEATURES, ...(given.features || {}) },
    timer: resolveTimer(given.timer),
    endingSoonSec: positive(given.endingSoonSec, LI_PLAY_DEFAULT_ENDING_SOON_SEC),
    statusPollMs: positive(given.statusPollMs, LI_PLAY_DEFAULT_STATUS_POLL_MS),
    learnerJoinCode: given.learnerJoinCode !== undefined ? !!given.learnerJoinCode : LI_PLAY_DEFAULT_CONFIG.learnerJoinCode,
  }
}

/** Optional. A host provides it to point the socket elsewhere, change the retry policy or localize labels. */
export const LIVE_INTERACTION_PLAY_CONFIG = new InjectionToken<LiPlayConfigInput>('LIVE_INTERACTION_PLAY_CONFIG')

/**
 * The host's data source (screens spec §4.2). Each portal provides one, so the library makes no portal calls.
 * The status lookup is added with the screen that needs it. getReport, getRespondents and downloadReport are optional,
 * so a host without them still compiles: Reports then says it is not available yet, Who responded is hidden, and so
 * is the Download report menu. services/li-report-api has the Reports APIs' paths, bodies and readers for a host.
 */
export interface LiPlayHost {
  /** the form with its questions; the coordinator needs it before launch */
  getQuestionGroup(programId: string, groupId: string): Observable<LiQuestionGroupDetail>
  /** the join code for this batch session's form (B1) */
  getRtsCode(ctx: LiContext): Observable<string>
  /**
   * A single-use pass (pass mode: RTS protocol §1.1 validate); called before every connect and reconnect. options
   * says who is joining (the screen's role and view), so the host can send validate's action (LAUNCH for the
   * coordinator's deck, JOIN otherwise) and view.
   */
  join(rtsCode: string, options?: LiJoinOptions): Observable<RtsJoinResult>
  /** the QR image for the code (B23) */
  getQrImageUrl(rtsCode: string): Observable<string>
  /** the finished run's results, question by question (B16); roomId names the run when the page knows it */
  getReport?(ctx: LiContext, roomId?: string): Observable<LiReport>
  /**
   * who responded to a question (B8): with optionId, the people who chose that option; without it, everyone who
   * responded (word cloud, open-ended)
   */
  getRespondents?(ctx: LiContext, questionIndex: number, optionId?: string): Observable<LiPerson[]>
  /**
   * downloads one CSV report of the ended run (the browser saves the file): RESPONDENTS or QUESTION_RESULTS.
   * Completes once the file is handed to the browser; errors with the refusal (see liReportRefusal).
   */
  downloadReport?(ctx: LiContext, type: LiReportDownloadType): Observable<void>
}

export const LI_PLAY_HOST = new InjectionToken<LiPlayHost>('LI_PLAY_HOST')

/** who is asking for a join pass: the screen's role and view */
export interface LiJoinOptions {
  role?: LiRole
  view?: 'DECK' | 'STAGE'
  /** a learner's JOIN: the 6-digit code typed, if any; for the host only, never put in the validate request */
  rtsCode?: string
}

/** validate's action for a screen (protocol §1.1): LAUNCH for the coordinator's deck, JOIN for the stage and learners */
export function liValidateAction(options?: LiJoinOptions | null): 'LAUNCH' | 'JOIN' {
  return options && options.role === 'COORDINATOR' && options.view !== 'STAGE' ? 'LAUNCH' : 'JOIN'
}

export interface LiRtsConnectionDeps {
  /** the socket only asks for join passes, so the learner's host fits too */
  host: Pick<LiPlayHost, 'join'>
  config: LiPlayConfig
  /** the screen's role (query mode puts it in the socket URL): COORDINATOR for the deck and stage, PARTICIPANT for learners */
  role?: LiRole
  /** STAGE for the read-only stage view */
  view?: 'DECK' | 'STAGE'
  /** the signed-in user, read at each connect (query mode puts userId and name in the socket URL) */
  user?: () => { userId: string, name?: string } | null
}

/** Makes the connection a container owns. One call per container instance. */
export type LiRtsConnectionFactory = (deps: LiRtsConnectionDeps) => RtsConnection

/**
 * Optional. Swaps the real socket (the default, RtsSocketConnection) for another connection, e.g.
 * `{ provide: LI_RTS_CONNECTION_FACTORY, useValue: () => new FakeRtsConnection({ autoJoin: {} }) }`.
 */
export const LI_RTS_CONNECTION_FACTORY = new InjectionToken<LiRtsConnectionFactory>('LI_RTS_CONNECTION_FACTORY')
