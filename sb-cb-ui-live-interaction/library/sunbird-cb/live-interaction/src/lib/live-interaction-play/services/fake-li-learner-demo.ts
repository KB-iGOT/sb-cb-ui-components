import { Observable, of } from 'rxjs'
import { LiLearnerHost } from '../models/li-learner.model'
import { LiContext, LiPerson, LiRunStatus } from '../models/li-play.model'
import { LiRtsConnectionFactory } from '../tokens/li-play.tokens'
import { FakeRtsConnection } from './fake-rts-connection'

/** A question as the demo coordinator pushes it: plain option texts, the answer key as positions */
export interface FakeLiDemoQuestion {
  type: 'SINGLE' | 'MULTI' | 'TEXT' | 'WORD_CLOUD'
  text: string
  options?: string[]
  correct?: number[]
  maxChars?: number
  /** null: no time limit */
  timerSec: number | null
}

/** One step of the scripted run: what the coordinator does, this long after the previous step */
export interface FakeLiDemoStep {
  afterMs: number
  action: 'start' | 'push' | 'stop' | 'results' | 'reveal' | 'away' | 'back' | 'end'
  /** push: the question's position in questions */
  question?: number
}

export interface FakeLiLearnerRunOptions {
  questions?: FakeLiDemoQuestion[]
  steps?: FakeLiDemoStep[]
  /** others in the room, who answer too */
  participants?: LiPerson[]
  /** this learner */
  selfUserId?: string
}

export const FAKE_LI_DEMO_QUESTIONS: FakeLiDemoQuestion[] = [
  {
    type: 'SINGLE',
    text: '<p>Which act governs the <strong>Right to Information</strong> in India?</p>',
    options: ['RTI Act, 2005', 'IT Act, 2000', 'Official Secrets Act, 1923', 'Lokpal Act, 2013'],
    correct: [0],
    timerSec: 30,
  },
  {
    type: 'MULTI',
    text: '<p>Which of these help you learn in a session? Pick all that apply.</p>',
    options: ['Group discussion', 'Case studies', 'Quizzes', 'Slides only', 'Role play'],
    timerSec: 45,
  },
  {
    type: 'WORD_CLOUD',
    text: '<p>In one to three words: what makes a good public service?</p>',
    maxChars: 25,
    timerSec: 40,
  },
  {
    type: 'TEXT',
    text: '<p>What is one change you will make after this session?</p>',
    maxChars: 250,
    timerSec: null,
  },
]

/**
 * A run of about four minutes: the coordinator starts after 8 s, pushes each question, closes it, shows the results
 * (and reveals the graded one), drops out once for a while, and ends.
 */
export const FAKE_LI_DEMO_STEPS: FakeLiDemoStep[] = [
  { afterMs: 8000, action: 'start' },
  { afterMs: 6000, action: 'push', question: 0 },
  { afterMs: 32000, action: 'results' },
  { afterMs: 6000, action: 'reveal' },
  { afterMs: 8000, action: 'push', question: 1 },
  { afterMs: 20000, action: 'away' },
  { afterMs: 8000, action: 'back' },
  { afterMs: 20000, action: 'stop' },
  { afterMs: 4000, action: 'results' },
  { afterMs: 8000, action: 'push', question: 2 },
  { afterMs: 42000, action: 'results' },
  { afterMs: 8000, action: 'push', question: 3 },
  { afterMs: 45000, action: 'stop' },
  { afterMs: 4000, action: 'results' },
  { afterMs: 10000, action: 'end' },
]

const DEMO_ROOM: LiPerson[] = [
  { userId: 'demo-1', name: 'Anita Sharma', connected: true },
  { userId: 'demo-2', name: 'Rahul Verma', connected: true },
  { userId: 'demo-3', name: 'Priya Nair', connected: true },
  { userId: 'demo-4', name: 'Arjun Mehta', connected: true },
  { userId: 'demo-5', name: 'Kavya Iyer', connected: true },
  { userId: 'demo-6', name: 'Rohan Gupta', connected: true },
]

/**
 * One simulated Live Interaction for the learner demo: a FakeRtsConnection with role PARTICIPANT, played by a script.
 * The room runs from start(), whether or not the learner has joined, so the status lookup changes on its own.
 */
export class FakeLiLearnerRun {
  readonly connection: FakeRtsConnection
  private readonly questions: FakeLiDemoQuestion[]
  private readonly steps: FakeLiDemoStep[]
  private timer: any = null
  private stepIndex = 0

  constructor(options: FakeLiLearnerRunOptions = {}) {
    this.questions = options.questions || FAKE_LI_DEMO_QUESTIONS
    this.steps = options.steps || FAKE_LI_DEMO_STEPS
    this.connection = new FakeRtsConnection({
      role: 'PARTICIPANT',
      roomId: 'room-learner-demo',
      selfUserId: options.selfUserId,
      participants: options.participants || DEMO_ROOM,
      simulateAnswers: { everyMs: 2500 },
      features: { questionProgress: true },
    })
  }

  get status(): LiRunStatus {
    return this.connection.status
  }

  /** play the script from the first step */
  start(): void {
    this.stop()
    this.stepIndex = 0
    this.scheduleNext()
  }

  /** pause the script where it is (the room's own timers keep going) */
  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /** stop the script and the room */
  destroy(): void {
    this.stop()
    this.connection.destroy()
  }

  /** run one action now (tests, or a host's debug controls) */
  play(step: Pick<FakeLiDemoStep, 'action' | 'question'>): void {
    const fake = this.connection
    switch (step.action) {
      case 'start':
        fake.drive('START_SESSION')
        break
      case 'push': {
        const question = this.questions[step.question || 0]
        if (question) {
          // as a coordinator pushes it (protocol §5.2): option objects, the answer key as option ids
          const options = (question.options || []).map((text, at) => ({ id: `o${at + 1}`, text }))
          const body: any = {
            questionId: `Q${(step.question || 0) + 1}`,
            timerSec: question.timerSec,
            question: { type: question.type, text: question.text, maxChars: question.maxChars },
          }
          if (options.length) {
            body.question.options = options
            const key = (question.correct || []).map(at => options[at] && options[at].id).filter(Boolean)
            body.question.mode = key.length ? 'GRADED' : 'POLL'
            if (key.length) {
              body.question.correctOptionIds = key
            }
          }
          fake.drive('PUSH_QUESTION', body)
        }
        break
      }
      case 'stop':
        fake.drive('STOP_ANSWERS')
        break
      case 'results':
        fake.drive('SHOW_RESULTS')
        break
      case 'reveal':
        fake.drive('REVEAL_ANSWER')
        break
      case 'away':
        fake.coordinatorAway()
        break
      case 'back':
        fake.coordinatorBack()
        break
      case 'end':
        fake.drive('END_SESSION')
        break
    }
  }

  private scheduleNext(): void {
    const step = this.steps[this.stepIndex]
    if (!step) {
      return
    }
    this.timer = setTimeout(() => {
      this.timer = null
      this.stepIndex += 1
      this.play(step)
      this.scheduleNext()
    }, step.afterMs)
  }
}

export interface LiLearnerDemo {
  host: LiLearnerHost
  connectionFactory: LiRtsConnectionFactory
  /** the run behind a Live Interaction (made on first use) */
  runFor(ctx: LiContext): FakeLiLearnerRun
  /** stop every run */
  destroy(): void
}

/**
 * The learner demo (spec §5.4, LI_LEARNER_DEMO): a learner host and a connection factory over scripted runs, one per
 * Live Interaction, each started the first time it is looked up. A portal provides
 * `{ provide: LI_LEARNER_HOST, useValue: demo.host }` and `{ provide: LI_RTS_CONNECTION_FACTORY, useValue: demo.connectionFactory }`.
 */
export function liLearnerDemo(options: FakeLiLearnerRunOptions = {}): LiLearnerDemo {
  const runs = new Map<string, FakeLiLearnerRun>()
  let lastCode: string | null = null
  const codeOf = (ctx: LiContext) => `demo-${ctx.batchId}-${ctx.sessionId}-${ctx.groupId}`
  const runFor = (ctx: LiContext): FakeLiLearnerRun => {
    const code = codeOf(ctx)
    let run = runs.get(code)
    if (!run) {
      run = new FakeLiLearnerRun(options)
      runs.set(code, run)
      run.start()
    }
    return run
  }
  const host: LiLearnerHost = {
    getStatus: (ctx: LiContext): Observable<LiRunStatus> => of(runFor(ctx).status),
    getRtsCode: (ctx: LiContext): Observable<string> => {
      runFor(ctx)
      lastCode = codeOf(ctx)
      return of(lastCode)
    },
    join: (rtsCode: string) => of({ pass: `demo-pass-${rtsCode}`, role: 'PARTICIPANT' as const }),
  }
  // the session asks for the join code right before it makes the connection, so the code names the run
  const connectionFactory: LiRtsConnectionFactory = () => {
    const run = lastCode ? runs.get(lastCode) : null
    if (!run) {
      throw new Error('liLearnerDemo: getRtsCode must come before the connection')
    }
    return run.connection
  }
  return {
    host,
    connectionFactory,
    runFor,
    destroy: () => {
      runs.forEach(run => run.destroy())
      runs.clear()
    },
  }
}
