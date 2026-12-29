import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { Subject, of, throwError } from 'rxjs'
import { map } from 'rxjs/operators'
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiConfirmDialogComponent } from '../../ui/li-confirm-dialog/li-confirm-dialog.component'
import { LiContext, LiOpenStage } from '../../models/li-play.model'
import { FakeRtsConnection, FakeRtsOptions } from '../../services/fake-rts-connection'
import { liJoinResultFrom } from '../../services/li-validate'
import {
  LIVE_INTERACTION_PLAY_CONFIG,
  LI_PLAY_HOST,
  LI_RTS_CONNECTION_FACTORY,
  LiPlayHost,
  LiRtsConnectionDeps,
} from '../../tokens/li-play.tokens'
import { LiCoordinatorComponent } from './li-coordinator.component'

const context: LiContext = { programId: 'do_program', batchId: 'batch-1', sessionId: 'session-1', groupId: 'group-1' }

class MockBroadcastChannel {
  static instances: MockBroadcastChannel[] = []
  onmessage: any = null
  readonly posted: any[] = []

  constructor(readonly name: string) {
    MockBroadcastChannel.instances.push(this)
  }

  postMessage(message: any): void {
    this.posted.push(message)
  }

  close(): void { }
}

describe('LiCoordinatorComponent with FakeRtsConnection', () => {
  const originalChannel = (globalThis as any).BroadcastChannel
  let fixture: ComponentFixture<LiCoordinatorComponent>
  let component: LiCoordinatorComponent
  let element: HTMLElement
  let fake: FakeRtsConnection
  let host: LiPlayHost
  let dialogAnswer: boolean | 'extra' | undefined
  let dialog: { open: jest.Mock }
  let snackBar: { open: jest.Mock }
  /** setup opens the socket as if the PC had launched; false: the page as loaded, before Launch */
  let launched: boolean
  /** set: the tab input before init, as from ?tab= */
  let initialTab: string | null | undefined

  function setup(options: FakeRtsOptions = {}, hostOverrides: Partial<LiPlayHost> = {}, extraProviders: any[] = []): void {
    fake = new FakeRtsConnection(options)
    host = {
      getQuestionGroup: jest.fn(() => of({
        groupId: 'group-1', title: 'Design Understanding', questionCount: 14, createdOn: '2024-11-09T10:00:00Z',
      })),
      getRtsCode: jest.fn(() => of('ABC123')),
      join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const })),
      getQrImageUrl: jest.fn(() => of('https://example.test/qr/ABC123.png')),
      ...hostOverrides,
    }
    dialogAnswer = true
    dialog = { open: jest.fn(() => ({ afterClosed: () => of(dialogAnswer) })) }
    snackBar = { open: jest.fn() }
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      providers: [
        { provide: LI_PLAY_HOST, useValue: host },
        { provide: LI_RTS_CONNECTION_FACTORY, useValue: () => fake },
        { provide: EventService, useValue: { raiseInteractTelemetry: jest.fn() } },
        { provide: ConfigurationsService, useValue: { userProfile: null } },
        ...extraProviders,
      ],
    })
    TestBed.overrideProvider(MatDialog, { useValue: dialog })
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBar })
    fixture = TestBed.createComponent(LiCoordinatorComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('context', context)
    if (initialTab !== undefined) {
      fixture.componentRef.setInput('tab', initialTab)
    }
    fixture.detectChanges()
    if (launched) {
      fake.connect('ABC123')
      fixture.detectChanges()
    }
    element = fixture.nativeElement
  }

  function render(): void {
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  function launchButton(): HTMLButtonElement | null {
    return element.querySelector('.li-qr-cta')
  }

  function rowIds(): string[] {
    return all('.li-lobby-row').map(row => row.getAttribute('data-user-id') || '')
  }

  async function launch(): Promise<void> {
    launchButton()!.click()
    await fixture.whenStable()
    render()
  }

  beforeEach(() => {
    launched = true
    initialTab = undefined
    MockBroadcastChannel.instances = []
    ;(globalThis as any).BroadcastChannel = MockBroadcastChannel
  })

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
    ;(globalThis as any).BroadcastChannel = originalChannel
  })

  it('shows the form title, "N Questions · Created On <date>", the view switch, and View Lobby active', () => {
    setup()
    expect(host.getQuestionGroup).toHaveBeenCalledWith('do_program', 'group-1')
    expect(text('.li-header-title')).toBe('Design Understanding')
    expect(text('.li-header-meta')).toBe('14 Questions · Created On Nov 09, 2024')
    expect(all('.li-view-option').map(button => button.textContent!.trim())).toEqual(['Coordinator', 'Stage View'])
    const tabs = all('.li-tab')
    expect(tabs.map(tab => tab.textContent!.trim())).toEqual(['View Lobby', 'Question Deck', 'Reports'])
    expect(tabs[0].classList).toContain('active')
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  })

  it('opens no socket and calls no validate on load: only the form and the connect key', () => {
    launched = false
    setup()
    expect(host.getQuestionGroup).toHaveBeenCalledWith('do_program', 'group-1')
    expect(host.getRtsCode).toHaveBeenCalledWith(context)
    expect(host.join).not.toHaveBeenCalled()
    expect(host.getQrImageUrl).not.toHaveBeenCalled()
    expect(fake.rtsCode).toBeNull()
    expect(fake.passCount).toBe(0)
    expect(component.store.connection()).toBe('idle')
    expect(element.querySelector('sb-uic-li-banner')).toBeNull()
  })

  it('opens the lobby blurred with Launch enabled, no QR or join code yet, nobody joined and Not started', () => {
    launched = false
    setup()
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
    expect(element.querySelector('.li-qr-image')).toBeNull()
    expect(launchButton()!.textContent!.trim()).toBe('Launch Live Interaction')
    expect(launchButton()!.disabled).toBe(false)
    expect(text('.li-lobby-heading')).toContain('Number of Users Joined: 0')
    expect(text('.li-lobby-empty')).toBe('No one has joined yet')
    expect(element.querySelector('.li-qr-code')).toBeNull()
    expect(text('.li-run-status')).toBe('Not started')
  })

  describe('Launch only on the session day (the date, never the time)', () => {
    function dayKey(offsetDays: number): string {
      const day = new Date()
      day.setDate(day.getDate() + offsetDays)
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
    }

    function setupOn(sessionDate: string | undefined, sessionStartTime?: string): void {
      launched = false
      setup({}, { getQuestionGroup: jest.fn(() => of({
        groupId: 'group-1', title: 'Design Understanding', questionCount: 14, sessionDate, sessionStartTime,
      })) })
    }

    it('hides Launch on another day and says when it can be launched', () => {
      setupOn('2099-01-05')
      expect(launchButton()).toBeNull()
      expect(text('.li-qr-message')).toBe('Live Interaction can be launched only on the session day (Jan 05, 2099)')
      expect(element.querySelector('.li-qr-overlay--message button')).toBeNull()
      expect(component.canLaunch()).toBe(false)
    })

    it('hides the Stage View switch and Display QR in Stage View on another day', () => {
      setupOn('2099-01-05')
      expect(element.querySelector('.li-view-switch')).toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
    })

    it('shows the Stage View switch and Display QR in Stage View on the session day', () => {
      setupOn(dayKey(0))
      expect(element.querySelector('.li-view-switch')).not.toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).not.toBeNull()
    })

    it('hides Launch the day after the session too', () => {
      setupOn(dayKey(-1))
      expect(launchButton()).toBeNull()
      expect(component.canLaunch()).toBe(false)
    })

    it('shows Launch on the session day whatever the start time', () => {
      setupOn(dayKey(0), '23:59')
      expect(launchButton()!.disabled).toBe(false)
      expect(text('.li-qr-message')).toBe('')
      expect(component.canLaunch()).toBe(true)
    })

    it('shows Launch when the group has no session date', () => {
      setupOn(undefined)
      expect(launchButton()!.disabled).toBe(false)
    })
  })

  describe('a batch with no learners', () => {
    function setupWith(batchLearnerCount: number | undefined, extra: any = {}): void {
      launched = false
      setup({}, { getQuestionGroup: jest.fn(() => of({
        groupId: 'group-1', title: 'Design Understanding', questionCount: 14, batchLearnerCount, ...extra,
      })) })
    }

    it('shows why instead of Launch, and hides Stage View', () => {
      setupWith(0)
      expect(launchButton()).toBeNull()
      expect(component.canLaunch()).toBe(false)
      expect(text('.li-qr-message')).toBe('No learners have joined this batch yet')
      expect(element.querySelector('.li-view-switch')).toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
    })

    it.each([1, undefined])('offers Launch and Stage View when the count is %s', count => {
      setupWith(count)
      expect(launchButton()!.disabled).toBe(false)
      expect(element.querySelector('.li-qr-message')).toBeNull()
      expect(element.querySelector('.li-view-switch')).not.toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).not.toBeNull()
    })

    it('offers neither while the form loads, then goes by its learner count', () => {
      const group$ = new Subject<any>()
      launched = false
      setup({}, { getQuestionGroup: jest.fn(() => group$) })
      expect(launchButton()).toBeNull()
      expect(component.canLaunch()).toBe(false)
      expect(element.querySelector('.li-view-switch')).toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
      group$.next({ groupId: 'group-1', title: 'Design Understanding', questionCount: 14, batchLearnerCount: 2 })
      render()
      expect(launchButton()!.disabled).toBe(false)
      expect(element.querySelector('.li-view-switch')).not.toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).not.toBeNull()
    })

    it('offers Launch when the form cannot be read', () => {
      launched = false
      setup({}, { getQuestionGroup: jest.fn(() => throwError(new Error('403'))) })
      expect(launchButton()!.disabled).toBe(false)
    })

    it('shows only the session day message on another day', () => {
      setupWith(0, { sessionDate: '2099-01-05' })
      expect(launchButton()).toBeNull()
      expect(text('.li-qr-message')).toContain('only on the session day')
    })
  })

  it('launches after confirming: validate (LAUNCH, DECK), the socket with its pass, START_SESSION, then the sharp QR and join code', async () => {
    launched = false
    const qrImage = 'data:image/png;base64,iVBORw0KGgo='
    setup({}, { join: jest.fn(() => of({
      pass: 'DYs-RMu8lHpcSB5cQHQaaA', wsUrl: '/rts/ws', role: 'COORDINATOR' as const, liveStatus: 'LIVE', rtsCode: '275292', qrImage,
    })) })
    await launch()
    expect(dialog.open).toHaveBeenCalledTimes(1)
    expect(dialog.open.mock.calls[0][0]).toBe(LiConfirmDialogComponent)
    expect(dialog.open.mock.calls[0][1].data).toEqual({
      description: 'Launch this Live Interaction? Learners can join and the QR code becomes visible.',
      confirmLabel: 'Launch',
      cancelLabel: 'Cancel',
      type: 'primary',
      iconName: 'play_circle',
    })
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(host.join).toHaveBeenCalledWith('ABC123', { role: 'COORDINATOR', view: 'DECK' })
    expect(fake.rtsCode).toBe('ABC123')
    expect(fake.connectJoin).toEqual(expect.objectContaining({ pass: 'DYs-RMu8lHpcSB5cQHQaaA' }))
    expect(fake.sent.map(item => item.event)).toEqual(['START_SESSION'])
    expect(host.getQrImageUrl).not.toHaveBeenCalled()
    expect(element.querySelector('.li-qr-card--blurred')).toBeNull()
    expect(element.querySelector('.li-qr-image')!.getAttribute('src')).toBe(qrImage)
    expect(launchButton()).toBeNull()
    expect(element.querySelector('.li-qr-code')).toBeNull()
    expect(text('.li-run-status')).toBe('Live')
    expect(component.launching()).toBe(false)
  })

  it('does not connect when validate refuses Launch: the server\'s message, and Launch again', async () => {
    launched = false
    setup({}, { join: jest.fn(() => throwError({
      status: 409, error: { params: { err: 'RTS_BATCH_CLOSED', errmsg: 'The batch has ended' }, responseCode: 'RTS_BATCH_CLOSED' },
    })) })
    await launch()
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(fake.rtsCode).toBeNull()
    expect(fake.passCount).toBe(0)
    expect(snackBar.open).toHaveBeenCalledWith('The batch has ended', undefined, { duration: 4000 })
    expect(component.launching()).toBe(false)
    expect(launchButton()!.disabled).toBe(false)
  })

  it('connect answers 200 with liveStatus RTS_RUN_ENDED: its message, the ended view, no socket', async () => {
    launched = false
    const body = { id: 'api.rts.live-interaction.connect', params: { status: 'SUCCESSFUL', err: null, errmsg: null }, responseCode: 'OK', result: { liveStatus: 'RTS_RUN_ENDED', message: 'This live interaction ended on 22 Dec 2026' } }
    setup({}, { join: jest.fn(() => of(body).pipe(map(liJoinResultFrom))) })
    await launch()
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(fake.passCount).toBe(0)
    expect(snackBar.open).toHaveBeenCalledWith('This live interaction ended on 22 Dec 2026', undefined, { duration: 4000 })
    expect(component.ended()).toBe(true)
    expect(component.launching()).toBe(false)
    expect(launchButton()).toBeNull()
  })

  it('says Launch failed when validate fails without a message, or returns no pass', async () => {
    launched = false
    let calls = 0
    setup({}, { join: jest.fn(() => (++calls === 1 ? throwError(() => ({ status: 0 })) : of({ pass: '' }))) })
    await launch()
    await launch()
    expect(snackBar.open.mock.calls.map(call => call[0])).toEqual([
      'Could not launch the Live Interaction. Please try again.', 'Could not launch the Live Interaction. Please try again.',
    ])
    expect(fake.passCount).toBe(0)
  })

  it('sends no START_SESSION when the room is already running (launched before, e.g. after a refresh)', async () => {
    launched = false
    setup({ status: 'LIVE' }, { join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const, rtsCode: '275292' })) })
    await launch()
    expect(fake.passCount).toBe(1)
    expect(fake.sent).toEqual([])
    expect(text('.li-run-status')).toBe('Live')
    expect(component.launching()).toBe(false)
  })

  describe('a page refresh during a run (run memory)', () => {
    const remember = (entry: object) => sessionStorage.setItem('li-run:ABC123', JSON.stringify(entry))
    const memory = () => JSON.parse(sessionStorage.getItem('li-run:ABC123') || 'null')

    it('remembers a launched run, with its completed questions', () => {
      setup({ status: 'LIVE', roomId: 'room-1', coordinatorEvents: true })
      fake.drive('PUSH_QUESTION', { questionId: 'Q1', questionIndex: 0, question: { type: 'TEXT', text: 'Why?' } })
      fake.drive('PUSH_QUESTION', { questionId: 'Q2', questionIndex: 1, question: { type: 'TEXT', text: 'How?' } })
      const saved = memory()
      expect(saved.launched).toBe(true)
      expect(saved.roomId).toBe('room-1')
      expect(saved.pushes.map((push: any) => push.questionIndex)).toEqual([0])
    })

    it('rejoins at once on load, without Launch or START_SESSION, and the completed questions stay completed', async () => {
      remember({ roomId: 'room-1', launched: true, pushes: [{ pushId: 'push-a', questionIndex: 0 }, { pushId: 'push-b', questionIndex: 1 }] })
      launched = false
      setup({ status: 'LIVE', roomId: 'room-1' })
      await fixture.whenStable()
      render()
      expect(host.join).toHaveBeenCalledTimes(1)
      expect(dialog.open).not.toHaveBeenCalled()
      expect(fake.sent).toEqual([])
      expect(text('.li-run-status')).toBe('Live')
      expect(component.launching()).toBe(false)
      expect(component.rejoining()).toBe(false)
      expect(component.store.completedIndexes()).toEqual([0, 1])
    })

    it('another room under the same key drops the remembered questions', async () => {
      remember({ roomId: 'room-old', launched: true, pushes: [{ pushId: 'push-a', questionIndex: 0 }] })
      launched = false
      setup({ status: 'LIVE', roomId: 'room-new' })
      await fixture.whenStable()
      expect(component.store.completedIndexes()).toEqual([])
    })

    it('a run that cannot be rejoined: the lobby with Launch, no error, and the memory forgotten', async () => {
      remember({ roomId: 'room-1', launched: true, pushes: [] })
      launched = false
      setup({}, { join: jest.fn(() => throwError(() => ({ status: 409 }))) })
      await fixture.whenStable()
      render()
      expect(snackBar.open).not.toHaveBeenCalled()
      expect(component.launching()).toBe(false)
      expect(launchButton()).toBeTruthy()
      expect(memory()).toBeNull()
    })

    it('forgets the run once it ends', () => {
      setup({ status: 'LIVE', roomId: 'room-1' })
      expect(memory()).not.toBeNull()
      fake.drive('END_SESSION')
      expect(memory()).toBeNull()
    })

    it('forgets the run when the page is left (a refresh never destroys the page)', () => {
      setup({ status: 'LIVE', roomId: 'room-1' })
      expect(memory()).not.toBeNull()
      fixture.destroy()
      expect(memory()).toBeNull()
    })

    it('no memory: the page waits for Launch as before', () => {
      launched = false
      setup({ status: 'LIVE' })
      expect(host.join).not.toHaveBeenCalled()
    })
  })

  it('stops spinning when the socket Launch opened cannot get in, and the banner\'s Retry reconnects', async () => {
    launched = false
    setup({ latencyMs: 5 })
    jest.useFakeTimers()
    try {
      await launch()
      expect(component.launching()).toBe(true)
      fake.simulateUnreachable()
      render()
      expect(component.launching()).toBe(false)
      expect(text('.li-banner-text')).toBe('Can\'t reach live service')
      expect(launchButton()!.disabled).toBe(true)
    } finally {
      fixture.destroy()
      jest.useRealTimers()
    }
  })

  it('on an open room still WAITING (START_SESSION failed), Launch sends only START_SESSION', async () => {
    setup()
    await launch()
    expect(host.join).not.toHaveBeenCalled()
    expect(fake.sent.map(item => item.event)).toEqual(['START_SESSION'])
    expect(text('.li-run-status')).toBe('Live')
  })

  it('does not launch when the confirmation is cancelled', async () => {
    setup()
    dialogAnswer = false
    await launch()
    expect(fake.sent).toEqual([])
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
  })

  it('spins until START_SESSION_RESULT arrives', async () => {
    setup({ holdRequests: true })
    launchButton()!.click()
    render()
    expect(component.launching()).toBe(true)
    expect(launchButton()!.disabled).toBe(true)
    expect(launchButton()!.querySelector('.li-qr-spinner')).toBeTruthy()
    expect(launchButton()!.textContent!.trim()).toBe('Launching…')
    fake.releaseRequests()
    await Promise.resolve()
    render()
    expect(component.launching()).toBe(false)
    expect(element.querySelector('.li-qr-card--blurred')).toBeNull()
  })

  it('toasts and enables Launch again when START_SESSION fails', async () => {
    setup({ failWith: { START_SESSION: 'FORBIDDEN' } })
    await launch()
    expect(snackBar.open).toHaveBeenCalledWith('Could not launch the Live Interaction. Please try again.', undefined, { duration: 4000 })
    expect(launchButton()!.disabled).toBe(false)
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
  })

  it('toasts on a request timeout and enables Launch again', async () => {
    jest.useFakeTimers()
    try {
      setup({ holdRequests: true, requestTimeoutMs: 10000 })
      launchButton()!.click()
      render()
      expect(launchButton()!.disabled).toBe(true)
      jest.advanceTimersByTime(10000)
      await Promise.resolve()
      await Promise.resolve()
      render()
      expect(snackBar.open).toHaveBeenCalledWith('The live service did not respond. Please try again.', undefined, { duration: 4000 })
      expect(launchButton()!.disabled).toBe(false)
    } finally {
      fixture.destroy()
      jest.useRealTimers()
    }
  })

  it('adds joiners at the top and keeps a leaver with a grey Left chip; the count shows who is connected', async () => {
    setup()
    await launch()
    fake.addParticipant({ userId: 'u1', name: 'Anita Sharma' })
    fake.addParticipant({ userId: 'u2', name: 'Rahul Verma' })
    render()
    expect(rowIds()).toEqual(['u2', 'u1'])
    expect(text('.li-lobby-count')).toBe('2')
    expect(element.querySelector('.li-lobby-empty')).toBeNull()
    expect(text('.li-lobby-row .li-person-time')).toBe('just now')

    fake.removeParticipant('u1')
    render()
    expect(text('.li-lobby-count')).toBe('1')
    expect(rowIds()).toEqual(['u2', 'u1'])
    const leaver = element.querySelector('[data-user-id="u1"]') as HTMLElement
    expect(leaver.querySelector('.li-pill--left')!.textContent!.trim()).toBe('Left')
    expect(leaver.querySelector('.li-person--muted')).toBeTruthy()
    const stayer = element.querySelector('[data-user-id="u2"]') as HTMLElement
    expect(stayer.querySelector('.li-pill--joined')!.textContent!.trim()).toBe('Joined')
  })

  it('ignores a leave for someone not listed', async () => {
    setup()
    await launch()
    fake.addParticipant({ userId: 'u1', name: 'Anita Sharma' })
    fake.emit({ event: 'PARTICIPANT_LEFT', data: { userId: 'ghost', connected: 1 } })
    render()
    expect(rowIds()).toEqual(['u1'])
    expect(element.querySelector('.li-pill--left')).toBeNull()
  })

  it('shows the name and chip but no time for a participant without joinedAt', () => {
    setup({ status: 'LIVE' })
    fake.emit({ event: 'PARTICIPANT_JOINED', data: { userId: 'u9', name: 'Priya Nair', connected: 1 } })
    render()
    const row = element.querySelector('[data-user-id="u9"]') as HTMLElement
    expect(row.querySelector('.li-person-name')!.textContent!.trim()).toBe('Priya Nair')
    expect(row.querySelector('.li-pill--joined')).toBeTruthy()
    expect(row.querySelector('.li-person-time')).toBeNull()
  })

  it('shows Reconnecting… on a drop, then rebuilds the list from the new SESSION_STATE with a new pass', () => {
    jest.useFakeTimers()
    try {
      setup({ latencyMs: 5 })
      jest.advanceTimersByTime(5)
      render()
      expect(component.store.connection()).toBe('open')

      fake.simulateClose(1006)
      render()
      expect(text('sb-uic-li-banner')).toContain('Reconnecting…')
      expect(element.querySelector('.li-banner--warn')).toBeTruthy()

      // while away, the room changed
      fake.participants = [{ userId: 'u5', name: 'Kavya Iyer', connected: true }]
      jest.advanceTimersByTime(10)
      render()
      expect(fake.passCount).toBe(2)
      expect(element.querySelector('sb-uic-li-banner')).toBeNull()
      expect(rowIds()).toEqual(['u5'])
      expect(text('.li-lobby-count')).toBe('1')
    } finally {
      fixture.destroy()
      jest.useRealTimers()
    }
  })

  it('says Connecting… while the first connect is in progress', () => {
    jest.useFakeTimers()
    try {
      setup({ latencyMs: 5 })
      expect(element.querySelector('.li-banner--info')).toBeTruthy()
      expect(text('.li-banner-text')).toBe('Connecting…')
      expect(launchButton()!.disabled).toBe(true)
      jest.advanceTimersByTime(5)
      render()
      expect(element.querySelector('sb-uic-li-banner')).toBeNull()
      expect(launchButton()!.disabled).toBe(false)
    } finally {
      fixture.destroy()
      jest.useRealTimers()
    }
  })

  it('refreshes "N min ago" on the server clock', () => {
    jest.useFakeTimers()
    try {
      setup({ status: 'LIVE' })
      fake.addParticipant({ userId: 'u1', name: 'Anita Sharma' })
      render()
      expect(text('[data-user-id="u1"] .li-person-time')).toBe('just now')
      jest.advanceTimersByTime(60000)
      render()
      expect(text('[data-user-id="u1"] .li-person-time')).toBe('1 min ago')

      // the server is 10 minutes ahead of this device: a join stamped with the device's time is 10 min old
      const serverNow = Date.now() + 10 * 60000
      fake.emit({ event: 'PARTICIPANT_JOINED', ts: serverNow, data: { userId: 'u2', name: 'Rahul Verma', joinedAt: Date.now(), connected: 2 } })
      render()
      expect(text('[data-user-id="u2"] .li-person-time')).toBe('10 min ago')
      fake.emit({ event: 'PARTICIPANT_JOINED', ts: serverNow, data: { userId: 'u3', name: 'Priya Nair', joinedAt: serverNow, connected: 3 } })
      render()
      expect(text('[data-user-id="u3"] .li-person-time')).toBe('just now')
    } finally {
      fixture.destroy()
      jest.useRealTimers()
    }
  })

  it('uses LIVE_INTERACTION_PLAY_CONFIG for labels and hands it to the connection factory', () => {
    const deps: LiRtsConnectionDeps[] = []
    setup({}, {}, [
      { provide: LIVE_INTERACTION_PLAY_CONFIG, useValue: { socketUrl: 'wss://rts.test/rts/ws', labels: { launch: 'Start the poll' } } },
      { provide: LI_RTS_CONNECTION_FACTORY, useValue: (given: LiRtsConnectionDeps) => { deps.push(given); return fake } },
    ])
    expect(launchButton()!.textContent!.trim()).toBe('Start the poll')
    expect(deps.length).toBe(1)
    expect(deps[0].config.socketUrl).toBe('wss://rts.test/rts/ws')
    expect(deps[0].config.labels.launch).toBe('Start the poll')
    expect(deps[0].host).toBe(host)
  })

  it('leaves the old room and waits for Launch again when the context changes', async () => {
    let codes = 0
    setup({}, { getRtsCode: jest.fn(() => of(++codes === 1 ? 'ABC123' : 'XYZ789')) })
    await launch()
    fake.addParticipant({ userId: 'u1', name: 'Anita Sharma' })
    render()
    expect(rowIds()).toEqual(['u1'])

    // the same room in a new object changes nothing
    fixture.componentRef.setInput('context', { ...context })
    render()
    expect(fake.passCount).toBe(1)

    // the new room has nobody in it and has not started; nothing connects until Launch
    fake.participants = []
    fake.status = 'WAITING'
    fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2' })
    render()
    expect(fake.sent.map(item => item.event)).toEqual(['START_SESSION', 'LEAVE'])
    expect(host.getRtsCode).toHaveBeenLastCalledWith({ ...context, sessionId: 'session-2' })
    expect(host.getQuestionGroup).toHaveBeenCalledTimes(2)
    expect(fake.passCount).toBe(1)
    expect(component.rtsCode()).toBe('XYZ789')
    expect(component.joinCode()).toBeNull()
    expect(MockBroadcastChannel.instances.map(channel => channel.name)).toEqual(['li-ABC123', 'li-XYZ789'])
    expect(rowIds()).toEqual([])
    expect(text('.li-lobby-count')).toBe('0')
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
    expect(launchButton()!.disabled).toBe(false)

    await launch()
    expect(host.join).toHaveBeenLastCalledWith('XYZ789', { role: 'COORDINATOR', view: 'DECK' })
    expect(fake.rtsCode).toBe('XYZ789')
    expect(fake.passCount).toBe(2)
  })

  it('shows "Can\'t reach live service" with Retry after the last failed attempt, disables Launch, and retries', () => {
    setup()
    fake.simulateUnreachable()
    render()
    expect(text('.li-banner-text')).toBe('Can\'t reach live service')
    expect(launchButton()!.disabled).toBe(true)
    ;(element.querySelector('sb-uic-li-banner button') as HTMLButtonElement).click()
    render()
    expect(fake.passCount).toBe(2)
    expect(element.querySelector('sb-uic-li-banner')).toBeNull()
    expect(launchButton()!.disabled).toBe(false)
  })

  it('shows "Can\'t reach live service" when the connect key cannot be read, and Retry asks again (still no socket)', () => {
    launched = false
    let calls = 0
    setup({}, { getRtsCode: jest.fn(() => (++calls === 1 ? throwError(() => new Error('404')) : of('ABC123'))) })
    expect(text('.li-banner-text')).toBe('Can\'t reach live service')
    expect(launchButton()!.disabled).toBe(true)
    ;(element.querySelector('sb-uic-li-banner button') as HTMLButtonElement).click()
    render()
    expect(host.getRtsCode).toHaveBeenCalledTimes(2)
    expect(fake.passCount).toBe(0)
    expect(element.querySelector('sb-uic-li-banner')).toBeNull()
    expect(launchButton()!.disabled).toBe(false)
  })

  it('shows the session is full on close 4429', () => {
    setup()
    fake.simulateClose(4429)
    render()
    expect(text('.li-banner-text')).toBe('This session is full')
    expect(element.querySelector('sb-uic-li-banner button')).toBeNull()
  })

  it('blurs the QR and says Session ended on SESSION_ENDED, with no reconnect; View report opens Reports', async () => {
    setup()
    await launch()
    const tabs: string[] = []
    component.tabChange.subscribe((tab: string) => tabs.push(tab))
    expect(element.querySelector('.li-view-switch')).toBeTruthy()
    fake.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
    fake.simulateClose(1000)
    render()
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
    expect(text('.li-qr-message')).toBe('Session has ended')
    expect(launchButton()).toBeNull()
    expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
    expect(text('.li-qr-stage-note')).toContain('Session already completed')
    expect(element.querySelector('sb-uic-li-banner')).toBeNull()
    expect(fake.passCount).toBe(1)
    expect(text('.li-run-status')).toBe('Ended')
    expect(element.querySelector('.li-view-switch')).toBeNull()

    ;(element.querySelector('.li-qr-overlay--message button') as HTMLButtonElement).click()
    render()
    expect(tabs).toEqual(['reports'])
    expect(text('.li-reports-unavailable')).toContain('Reports aren\'t available yet')
  })

  it('emits openStage and posts SHOW_QR on BroadcastChannel("li-<rtsCode>") for Display QR in Stage View', () => {
    setup()
    const opened: LiOpenStage[] = []
    component.openStage.subscribe((event: LiOpenStage) => opened.push(event))
    ;(element.querySelector('.li-qr-stage-btn') as HTMLButtonElement).click()
    expect(opened).toEqual([{ rtsCode: 'ABC123', reason: 'qr' }])
    expect(MockBroadcastChannel.instances.map(channel => channel.name)).toEqual(['li-ABC123'])
    expect(MockBroadcastChannel.instances[0].posted).toEqual([{ type: 'SHOW_QR', rtsCode: 'ABC123' }])
  })

  it('only emits openStage without BroadcastChannel', () => {
    delete (globalThis as any).BroadcastChannel
    setup()
    const opened: LiOpenStage[] = []
    component.openStage.subscribe((event: LiOpenStage) => opened.push(event))
    expect(() => (element.querySelector('.li-qr-stage-btn') as HTMLButtonElement).click()).not.toThrow()
    expect(opened).toEqual([{ rtsCode: 'ABC123', reason: 'qr' }])
  })

  it('emits openStage from the Stage View switch', () => {
    setup()
    const opened: LiOpenStage[] = []
    component.openStage.subscribe((event: LiOpenStage) => opened.push(event))
    all('.li-view-option')[1].click()
    expect(opened).toEqual([{ rtsCode: 'ABC123', reason: 'switch' }])
  })

  it('shows the Question Deck and the Reports empty state, and emits tabChange', () => {
    setup()
    const tabs: string[] = []
    component.tabChange.subscribe((tab: string) => tabs.push(tab))
    all('.li-tab')[1].click()
    render()
    expect(element.querySelector('.li-deck')).toBeTruthy()
    expect(element.querySelector('.li-lobby')).toBeNull()
    all('.li-tab')[2].click()
    render()
    expect(text('.li-reports-waiting')).toContain('Reports appear here after the live interaction ends')
    expect(tabs).toEqual(['deck', 'reports'])
  })

  it('opens the tab from its input', () => {
    setup()
    fixture.componentRef.setInput('tab', 'deck')
    render()
    expect(all('.li-tab')[1].classList).toContain('active')
    expect(element.querySelector('.li-lobby')).toBeNull()
  })

  it('opens the lobby for an unknown tab', () => {
    setup()
    fixture.componentRef.setInput('tab', 'foo')
    render()
    expect(all('.li-tab')[0].classList).toContain('active')
    expect(element.querySelector('.li-lobby')).toBeTruthy()
  })

  describe('a run the read says has ended (liveStatus ENDED)', () => {
    const endedGroup = () => of({
      groupId: 'group-1', title: 'Design Understanding', questionCount: 14, liveStatus: 'ENDED',
      launchedOn: '2026-05-20 12:09:24', endedOn: '2026-05-20 12:12:54', endReason: 'ENDED_BY_COORDINATOR',
    })
    let getReport: jest.Mock

    beforeEach(() => {
      launched = false
      getReport = jest.fn(() => of({ roomId: 'room-1', questions: [] }))
    })

    it('opens on Reports, tells the host, and loads the report', () => {
      setup({}, { getQuestionGroup: jest.fn(endedGroup), getReport })
      const shown = all('.li-tab')
      expect(shown[2].classList).toContain('active')
      expect(shown[0].classList).not.toContain('active')
      expect(getReport).toHaveBeenCalledTimes(1)
      expect(text('.li-run-status')).toBe('Ended')
    })

    it('emits tabChange "reports" for the host to sync ?tab=', () => {
      const tabs: string[] = []
      const group$ = new Subject<any>()
      setup({}, { getQuestionGroup: jest.fn(() => group$), getReport })
      component.tabChange.subscribe((tab: string) => tabs.push(tab))
      endedGroup().subscribe(group => group$.next(group))
      render()
      expect(tabs).toEqual(['reports'])
      expect(all('.li-tab')[2].classList).toContain('active')
    })

    it('lobby: "Session has ended", no Launch interaction; deck: closed, not "yet to be launched"', () => {
      setup({}, { getQuestionGroup: jest.fn(endedGroup), getReport })
      all('.li-tab')[0].click()
      render()
      expect(text('.li-qr-message')).toBe('Session has ended')
      expect(launchButton()).toBeNull()
      expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
      expect(element.querySelector('.li-view-switch')).toBeNull()

      all('.li-tab')[1].click()
      render()
      expect(element.querySelector('.li-deck-banner--waiting')).toBeNull()
    })

    it('stays on the tab ?tab= asked for', () => {
      initialTab = 'lobby'
      setup({}, { getQuestionGroup: jest.fn(endedGroup), getReport })
      expect(all('.li-tab')[0].classList).toContain('active')
      expect(text('.li-qr-message')).toBe('Session has ended')
      expect(launchButton()).toBeNull()
    })

    it('NOT_STARTED keeps the lobby with Launch interaction', () => {
      setup({}, { getQuestionGroup: jest.fn(() => of({ groupId: 'group-1', title: 'T', liveStatus: 'NOT_STARTED' })), getReport })
      expect(all('.li-tab')[0].classList).toContain('active')
      expect(launchButton()).toBeTruthy()
      expect(text('.li-qr-message')).toBe('')
      expect(host.join).not.toHaveBeenCalled()
    })
  })

  describe('a run the read says is live (liveStatus LIVE), launched elsewhere or with no tab memory', () => {
    const liveGroup = () => of({ groupId: 'group-1', title: 'T', liveStatus: 'LIVE', launchedOn: '2026-12-22T09:11:44.387Z' })

    beforeEach(() => {
      launched = false
    })

    it('validates and connects at once, without Launch or START_SESSION, and shows the sharp QR', async () => {
      setup({ status: 'LIVE' }, {
        getQuestionGroup: jest.fn(liveGroup),
        join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const, rtsCode: '275292', qrImage: 'data:image/png;base64,QR' })),
      })
      await fixture.whenStable()
      render()
      expect(host.join).toHaveBeenCalledTimes(1)
      expect(host.join).toHaveBeenCalledWith(expect.anything(), { role: 'COORDINATOR', view: 'DECK' })
      expect(dialog.open).not.toHaveBeenCalled()
      expect(fake.sent).toEqual([])
      expect(text('.li-run-status')).toBe('Live')
      expect(launchButton()).toBeNull()
      expect(element.querySelector('.li-qr-card--blurred')).toBeNull()
      expect(element.querySelector('.li-qr-image')).toBeTruthy()
      expect(component.rejoining()).toBe(false)
    })

    it('a live run connect says has ended (200, RTS_RUN_ENDED): its message and the ended view, tried once', async () => {
      const body = { id: 'api.rts.live-interaction.connect', params: { status: 'SUCCESSFUL', err: null, errmsg: null }, responseCode: 'OK', result: { liveStatus: 'RTS_RUN_ENDED', message: 'This live interaction ended on 22 Dec 2026' } }
      setup({}, { getQuestionGroup: jest.fn(liveGroup), join: jest.fn(() => of(body).pipe(map(liJoinResultFrom))) })
      await fixture.whenStable()
      render()
      expect(host.join).toHaveBeenCalledTimes(1)
      expect(fake.passCount).toBe(0)
      expect(snackBar.open).toHaveBeenCalledWith('This live interaction ended on 22 Dec 2026', undefined, { duration: 4000 })
      expect(component.ended()).toBe(true)
      expect(component.rejoining()).toBe(false)
      expect(launchButton()).toBeNull()
    })

    it('a live run that cannot be joined: the lobby with Launch, quietly, tried once', async () => {
      setup({}, { getQuestionGroup: jest.fn(liveGroup), join: jest.fn(() => throwError(() => ({ status: 409 }))) })
      await fixture.whenStable()
      render()
      expect(host.join).toHaveBeenCalledTimes(1)
      expect(snackBar.open).not.toHaveBeenCalled()
      expect(component.launching()).toBe(false)
      expect(launchButton()).toBeTruthy()
    })
  })

  it('goes back at once before launch, and after confirming while live', async () => {
    setup()
    const back = jest.fn()
    component.back.subscribe(back)
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    expect(back).toHaveBeenCalledTimes(1)
    expect(dialog.open).not.toHaveBeenCalled()

    await launch()
    dialogAnswer = false
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    expect(back).toHaveBeenCalledTimes(1)
    dialogAnswer = true
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    expect(back).toHaveBeenCalledTimes(2)
  })

  it('confirms Back while START_SESSION is in flight', () => {
    setup({ holdRequests: true })
    const back = jest.fn()
    component.back.subscribe(back)
    launchButton()!.click()
    render()
    expect(component.launching()).toBe(true)
    dialogAnswer = false
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    expect(dialog.open).toHaveBeenCalledTimes(2)
    expect(back).not.toHaveBeenCalled()
  })

  it('asks Stay / Leave / End for everyone before leaving a live run, with the hint about other coordinators', async () => {
    setup()
    await launch()
    dialog.open.mockClear()
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    const [opened, config] = dialog.open.mock.calls[0]
    expect(opened).toBe(LiConfirmDialogComponent)
    expect(config.data).toEqual({
      iconName: 'warning',
      type: 'warning',
      description: 'The live interaction is going on. If you leave, it carries on only while another coordinator is in it; otherwise it ends for everyone.',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
      extraLabel: 'End for everyone',
    })
  })

  it('needs no confirmation before launch, needs it while live, and asks only once after Leave', async () => {
    setup()
    expect(component.leaveNeedsConfirm).toBe(false)
    let answer: boolean | undefined
    component.confirmLeave().subscribe(value => answer = value)
    expect(answer).toBe(true)
    expect(dialog.open).not.toHaveBeenCalled()

    await launch()
    dialog.open.mockClear()
    expect(component.leaveNeedsConfirm).toBe(true)
    dialogAnswer = undefined
    component.confirmLeave().subscribe(value => answer = value)
    expect(answer).toBe(false)
    expect(component.leaveNeedsConfirm).toBe(true)

    dialogAnswer = true
    component.confirmLeave().subscribe(value => answer = value)
    expect(answer).toBe(true)
    expect(component.leaveNeedsConfirm).toBe(false)
    // the host's route guard after Back: no second dialog
    component.confirmLeave().subscribe(value => answer = value)
    expect(answer).toBe(true)
    expect(dialog.open).toHaveBeenCalledTimes(2)
  })

  it('ends the run for everyone, then goes back, from End for everyone', async () => {
    setup()
    await launch()
    const back = jest.fn()
    component.back.subscribe(back)
    dialogAnswer = 'extra'
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    await Promise.resolve()
    await Promise.resolve()
    expect(fake.sent.map(item => item.event)).toContain('END_SESSION')
    expect(back).toHaveBeenCalledTimes(1)
    expect(component.leaveNeedsConfirm).toBe(false)
  })

  it('stays, with a toast, when End for everyone fails', async () => {
    setup({ failWith: { END_SESSION: 'TRY_AGAIN' } })
    await launch()
    const back = jest.fn()
    component.back.subscribe(back)
    dialogAnswer = 'extra'
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    await Promise.resolve()
    await Promise.resolve()
    expect(back).not.toHaveBeenCalled()
    expect(snackBar.open).toHaveBeenCalled()
    expect(component.leaveNeedsConfirm).toBe(true)
  })

  it('toasts an ERROR event from the server', () => {
    setup()
    fake.emit({ event: 'ERROR', data: { code: 'TRY_AGAIN', message: 'Please try again' } })
    expect(snackBar.open).toHaveBeenCalledWith('Please try again', undefined, { duration: 4000 })
  })

  it('sends LEAVE and closes the connection on destroy', () => {
    setup()
    fixture.destroy()
    expect(fake.sent.map(item => item.event)).toEqual(['LEAVE'])
    expect(fake.state).toBe('closed')
  })
})
