import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { DefaultUrlSerializer, NavigationEnd, Router } from '@angular/router'
import { NsContent, ServerClockService } from '@sunbird-cb/utils-v2'
import { BehaviorSubject, Subject } from 'rxjs'
import moment from 'moment'

import { AppTocSessionCardNewComponent } from './app-toc-session-card-new.component'
import { WidgetContentService } from '../../../../_services/widget-content.service'
import { learnerSessionResources } from '../../../../_services/learner-session-resources'

const CS = 'https://portal.qa.karmayogibharat.net/content-store/content/do_1/artifact'
const SESSION_ID = 'do_session_1'

function batchSession(resourceCount: number): any {
  const resources = []
  for (let i = 1; i <= resourceCount; i += 1) {
    resources.push({ resourceType: 'Resource Video(MP4)', resourceTitle: `Video ${i}`, resourceLink: `${CS}/v${i}.mp4` })
  }
  return {
    sessionId: SESSION_ID,
    title: 'Session 1 Training',
    sessionType: 'Offline',
    startDate: '2026-12-04',
    startTime: '10:00',
    endTime: '12:00',
    resources,
  }
}

function inProgressBatch(enrolled = true): any {
  return {
    enrolled,
    content: [{
      startDate: moment().subtract(1, 'day').format('YYYY-MM-DD'),
      endDate: moment().add(1, 'day').format('YYYY-MM-DD'),
    }],
  }
}

describe('AppTocSessionCardNewComponent', () => {
  let component: AppTocSessionCardNewComponent
  let fixture: ComponentFixture<AppTocSessionCardNewComponent>
  let router: any
  let sessionContentData: BehaviorSubject<any>
  /** the server clock; the fixture session is on 2026-12-04, so the default is another day */
  let clockNow: number

  function setUrl(url: string) {
    router.url = url
    router.events.next(new NavigationEnd(1, url, url))
    fixture.detectChanges()
  }

  function render(session: any, batchData: any, url = '/app/toc/do_program/overview') {
    router.url = url
    component.content = {
      identifier: SESSION_ID,
      name: 'Session 1 Training',
      primaryCategory: NsContent.EPrimaryCategory.OFFLINE_SESSION,
      mimeType: NsContent.EMimeTypes.OFFLINE_SESSION,
    } as any
    component.session = { [SESSION_ID]: session }
    component.batchData = batchData
    component.batchId = 'batch_1'
    component.rootId = 'do_program'
    component.rootContentType = 'Blended Program'
    fixture.detectChanges()
  }

  function rows(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.res-row'))
  }

  function moreButton(): HTMLButtonElement | null {
    return fixture.nativeElement.querySelector('.res-more')
  }

  beforeEach(waitForAsync(() => {
    router = {
      navigate: jest.fn(),
      url: '/',
      events: new Subject<any>(),
      parseUrl: (url: string) => new DefaultUrlSerializer().parse(url),
    }
    sessionContentData = new BehaviorSubject<any>({})
    clockNow = new Date(2026, 11, 10, 9, 0).getTime()
    TestBed.configureTestingModule({
      declarations: [AppTocSessionCardNewComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: WidgetContentService, useValue: { sessionContentData } },
        { provide: ServerClockService, useValue: { now: () => clockNow } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    .compileComponents()
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(AppTocSessionCardNewComponent)
    component = fixture.componentInstance
  })

  describe('Today badge', () => {
    function badge(): HTMLElement | null {
      return fixture.nativeElement.querySelector('.session-today')
    }

    it('shows the badge when the session is today on the server clock', () => {
      clockNow = new Date(2026, 11, 4, 18, 30).getTime()
      render(batchSession(1), inProgressBatch())
      expect(component.isSessionToday).toBe(true)
      expect(badge()!.textContent!.trim()).toBe('Today')
      expect(fixture.nativeElement.querySelector('.session-block')!.classList).toContain('session-block--today')
    })

    it('sits beside the session name, in the header', () => {
      clockNow = new Date(2026, 11, 4, 18, 30).getTime()
      render(batchSession(1), inProgressBatch())
      const title = fixture.nativeElement.querySelector('.session-title') as HTMLElement
      expect(title.compareDocumentPosition(badge()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(badge()!.parentElement!.classList).toContain('session-head-tip')
      expect(fixture.nativeElement.querySelector('.session-meta .session-today')).toBeNull()
    })

    it('has no badge on another day', () => {
      render(batchSession(1), inProgressBatch())
      expect(component.isSessionToday).toBe(false)
      expect(badge()).toBeNull()
      expect(fixture.nativeElement.querySelector('.session-block')!.classList).not.toContain('session-block--today')
    })

    it('has no badge when the session has no start date', () => {
      clockNow = new Date(2026, 11, 4, 9, 0).getTime()
      render({ ...batchSession(1), startDate: '' }, inProgressBatch())
      expect(badge()).toBeNull()
    })
  })

  it('should create', () => {
    fixture.detectChanges()
    expect(component).toBeTruthy()
  })

  it('shows the session title and the type · date · time line', () => {
    render(batchSession(1), inProgressBatch())
    const text = fixture.nativeElement.querySelector('.session-head').textContent.replace(/\s+/g, ' ')
    expect(text).toContain('Session 1 Training')
    expect(text).toContain('Offline')
    expect(text).toContain('Dec 4, 2026')
    expect(text).toContain('10:00 AM – 12:00 PM')
  })

  it('shows 3 rows and View More, then all rows and View Less', () => {
    render(batchSession(5), inProgressBatch())
    expect(rows().length).toBe(3)
    expect(moreButton()!.textContent!.trim()).toBe('View More')

    moreButton()!.click()
    fixture.detectChanges()
    expect(rows().length).toBe(5)
    expect(moreButton()!.textContent!.trim()).toBe('View Less')

    moreButton()!.click()
    fixture.detectChanges()
    expect(rows().length).toBe(3)
  })

  it('renders the row title and the "Video" meta when no duration is known', () => {
    render(batchSession(1), inProgressBatch())
    expect(rows()[0].querySelector('.res-title')!.textContent!.trim()).toBe('Video 1')
    expect(rows()[0].querySelector('.res-meta')!.textContent!.trim()).toBe('Video')
    expect(rows()[0].querySelector('mat-icon')!.textContent!.trim()).toBe('videocam')
  })

  it('gives the full session and resource names as tooltips', () => {
    render(batchSession(1), inProgressBatch())
    const title = fixture.nativeElement.querySelector('.session-head-tip') as any
    expect(title.matTooltip).toBe('Session 1 Training')
    expect((rows()[0].querySelector('.res-title') as any).matTooltip).toBe('Video 1')
  })

  it('adds the duration to the meta line when it is known', () => {
    const session = batchSession(0)
    session.resources = [{ resourceType: 'Resource Video(MP4)', resourceTitle: 'Talk', resourceLink: `${CS}/t.mp4`, durationSec: 720 }]
    render(session, inProgressBatch())
    expect(rows()[0].querySelector('.res-meta')!.textContent!.trim()).toBe('Video • 12 min')
  })

  it('has no View More with 3 rows or fewer', () => {
    render(batchSession(3), inProgressBatch())
    expect(rows().length).toBe(3)
    expect(moreButton()).toBeNull()
  })

  it('says "No resources yet" when the session has none', () => {
    render(batchSession(0), inProgressBatch())
    expect(rows().length).toBe(0)
    expect(fixture.nativeElement.querySelector('.res-empty').textContent.trim()).toBe('No resources yet')
  })

  it('before enrolment shows rows that are not buttons and do nothing', () => {
    render(batchSession(2), { enrolled: false, content: [] })
    expect(rows().length).toBe(2)
    expect(fixture.nativeElement.querySelectorAll('button.res-row').length).toBe(0)
    rows()[0].click()
    component.openResource(learnerSessionResources(batchSession(2), null)[0])
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('outside the batch dates rows do nothing', () => {
    const batch = inProgressBatch()
    batch.content[0].startDate = moment().add(2, 'day').format('YYYY-MM-DD')
    batch.content[0].endDate = moment().add(5, 'day').format('YYYY-MM-DD')
    render(batchSession(1), batch)
    expect(fixture.nativeElement.querySelectorAll('button.res-row').length).toBe(0)
  })

  it('in preview rows do nothing', () => {
    component.forPreview = true
    render(batchSession(1), inProgressBatch())
    expect(fixture.nativeElement.querySelectorAll('button.res-row').length).toBe(0)
  })

  it('on the program page a row opens the player with resource=<key>', () => {
    const session = batchSession(2)
    render(session, inProgressBatch())
    sessionContentData.next({ sessionContentDetail: `${CS}/old.html` })
    rows()[1].click()
    const key = learnerSessionResources(session, component.content)[1].key
    expect(router.navigate).toHaveBeenCalledWith(
      [`/viewer/offline-session/${SESSION_ID}`],
      {
        queryParams: expect.objectContaining({ batchId: 'batch_1', primaryCategory: 'Offline Session', resource: key }),
        replaceUrl: false,
      },
    )
    // a stale legacy HTML push is cleared so it can't cover the chosen resource
    expect(sessionContentData.value).toEqual({})
  })

  it('in the viewer side panel replaces the URL and highlights the selected row', () => {
    const session = batchSession(2)
    const keys = learnerSessionResources(session, null).map(r => r.key)
    render(session, inProgressBatch(), `/viewer/offline-session/${SESSION_ID}?batchId=batch_1&resource=${encodeURIComponent(keys[0])}`)
    expect(rows()[0].classList).toContain('res-row--selected')
    expect(rows()[0].getAttribute('aria-current')).toBe('true')
    expect(rows()[1].classList).not.toContain('res-row--selected')

    rows()[1].click()
    expect(router.navigate).toHaveBeenCalledWith(
      [`/viewer/offline-session/${SESSION_ID}`],
      { queryParams: expect.objectContaining({ resource: keys[1] }), replaceUrl: true },
    )

    setUrl(`/viewer/offline-session/${SESSION_ID}?batchId=batch_1&resource=${encodeURIComponent(keys[1])}`)
    expect(rows()[0].classList).not.toContain('res-row--selected')
    expect(rows()[1].classList).toContain('res-row--selected')
  })

  it('does not highlight rows of another session open in the player', () => {
    const session = batchSession(1)
    const key = learnerSessionResources(session, null)[0].key
    render(session, inProgressBatch(), `/viewer/offline-session/do_other?resource=${encodeURIComponent(key)}`)
    expect(rows()[0].classList).not.toContain('res-row--selected')
    rows()[0].click()
    expect(router.navigate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ replaceUrl: false }))
  })

  it('expands the rows when the selected resource is past the first 3', () => {
    const session = batchSession(5)
    const keys = learnerSessionResources(session, null).map(r => r.key)
    render(session, inProgressBatch(), `/viewer/offline-session/${SESSION_ID}?resource=${encodeURIComponent(keys[4])}`)
    expect(rows().length).toBe(5)
    expect(rows()[4].classList).toContain('res-row--selected')
  })

  it('the session title opens the player with no resource', () => {
    render(batchSession(1), inProgressBatch())
    component.redirectToPage()
    const [, extras] = router.navigate.mock.calls[0]
    expect(router.navigate.mock.calls[0][0]).toEqual([`/viewer/offline-session/${SESSION_ID}`])
    expect('resource' in extras.queryParams).toBe(false)
    expect(extras.replaceUrl).toBe(false)
  })
})
