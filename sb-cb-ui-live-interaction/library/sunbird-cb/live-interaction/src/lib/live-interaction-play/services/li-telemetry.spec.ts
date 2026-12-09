import { TestBed } from '@angular/core/testing'
import { EventService } from '@sunbird-cb/utils-v2'
import { LiContext } from '../models/li-play.model'
import { LI_TELEMETRY_ACTIONS, LiTelemetry, liQuestionTarget, liTabAction } from './li-telemetry'

const context: LiContext = { programId: 'do_program', batchId: 'batch-1', sessionId: 'session-1', groupId: 'group-1' }

describe('LiTelemetry', () => {
  let events: { raiseInteractTelemetry: jest.Mock }

  function create(eventService: any = events): LiTelemetry {
    TestBed.configureTestingModule({
      providers: [LiTelemetry, { provide: EventService, useValue: eventService }],
    })
    return TestBed.inject(LiTelemetry)
  }

  beforeEach(() => {
    events = { raiseInteractTelemetry: jest.fn() }
  })

  it('raises one interact event with the edata, the object and rollup from the context, and the module', () => {
    const telemetry = create()
    telemetry.setContext(context)
    telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.pushQuestion, { target: 'Q3' })
    expect(events.raiseInteractTelemetry).toHaveBeenCalledTimes(1)
    expect(events.raiseInteractTelemetry).toHaveBeenCalledWith(
      { type: 'click', subType: 'question-deck', id: 'li-push-question', target: 'Q3' },
      { id: 'group-1', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-1' } },
      { module: 'Live Interaction' },
    )
  })

  it('passes exactly three arguments (no cdata)', () => {
    const telemetry = create()
    telemetry.setContext(context)
    telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)
    expect(events.raiseInteractTelemetry.mock.calls[0].length).toBe(3)
  })

  it('leaves target and pageid out unless given, and puts the timer seconds in pageid', () => {
    const telemetry = create()
    telemetry.setContext(context)
    telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)
    telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.timerChange, { pageid: '40' })
    expect(events.raiseInteractTelemetry.mock.calls[0][0]).toEqual({ type: 'click', subType: 'lobby', id: 'li-launch' })
    expect(events.raiseInteractTelemetry.mock.calls[1][0]).toEqual({
      type: 'click', subType: 'question-deck', id: 'li-timer-change', pageid: '40',
    })
  })

  it('follows a context change', () => {
    const telemetry = create()
    telemetry.setContext(context)
    telemetry.setContext({ ...context, sessionId: 'session-2', groupId: 'group-2' })
    telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewStage)
    expect(events.raiseInteractTelemetry.mock.calls[0][1]).toEqual({
      id: 'group-2', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-2' },
    })
  })

  it('still raises without a context, with empty ids', () => {
    const telemetry = create()
    telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewStage)
    expect(events.raiseInteractTelemetry.mock.calls[0][1]).toEqual({
      id: '', type: 'LiveInteraction', rollup: { l1: '', l2: '', l3: '' },
    })
  })

  it('swallows an EventService that throws', () => {
    events.raiseInteractTelemetry.mockImplementation(() => {
      throw new Error('telemetry down')
    })
    const telemetry = create()
    telemetry.setContext(context)
    expect(() => telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)).not.toThrow()
    expect(events.raiseInteractTelemetry).toHaveBeenCalledTimes(1)
  })

  it('does nothing without an EventService', () => {
    const telemetry = create(null)
    expect(() => telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)).not.toThrow()
  })

  it('swallows an EventService that cannot be created (no environment provided)', () => {
    TestBed.configureTestingModule({ providers: [LiTelemetry] })
    const telemetry = TestBed.inject(LiTelemetry)
    expect(() => telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch)).not.toThrow()
  })

  it('has the Reports actions, raised with subType reports, the question target and the option as pageid', () => {
    expect([
      LI_TELEMETRY_ACTIONS.reportRespondentsOpen, LI_TELEMETRY_ACTIONS.reportRespondentsClose,
      LI_TELEMETRY_ACTIONS.reportOption, LI_TELEMETRY_ACTIONS.reportRetry,
    ]).toEqual(['li-report-respondents-open', 'li-report-respondents-close', 'li-report-option', 'li-report-retry'])
    const telemetry = create()
    telemetry.setContext(context)
    telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportOption, { target: 'Q2', pageid: 'o3' })
    expect(events.raiseInteractTelemetry.mock.calls[0][0]).toEqual({
      type: 'click', subType: 'reports', id: 'li-report-option', target: 'Q2', pageid: 'o3',
    })
  })

  it('names question targets from 1 and tab actions by tab', () => {
    expect(liQuestionTarget(0)).toBe('Q1')
    expect(liQuestionTarget(2)).toBe('Q3')
    expect(liTabAction('lobby')).toBe(LI_TELEMETRY_ACTIONS.tabLobby)
    expect(liTabAction('deck')).toBe(LI_TELEMETRY_ACTIONS.tabDeck)
    expect(liTabAction('reports')).toBe(LI_TELEMETRY_ACTIONS.tabReports)
  })
})
