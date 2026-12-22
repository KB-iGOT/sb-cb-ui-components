import { animate, style, transition, trigger } from '@angular/animations'
import { Component, inject, Input, OnDestroy, OnInit, Optional } from '@angular/core'
import { NsContent, ServerClockService } from '@sunbird-cb/utils-v2'
import { viewerRouteGenerator } from '../../../../_services/viewer-route-util'
import { NavigationEnd, Router } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import moment from 'moment'
import { Subscription } from 'rxjs'
import { filter } from 'rxjs/operators'
import { WidgetContentService } from '../../../../_services/widget-content.service'
import { ALLOW_BP_CONSUMPTION_AFTER_BATCH_END } from '../../../../_constants/blended-program.constants'
import {
  formatResourceDuration,
  formatSessionClock,
  isSessionOnDay,
  LEARNER_RESOURCE_KIND_I18N,
  LEARNER_RESOURCE_KIND_ICONS,
  LEARNER_RESOURCE_KIND_LABELS,
  LearnerSessionResource,
  learnerSessionResources,
} from '../../../../_services/learner-session-resources'

/** rows shown before View More (spec §3.1) */
export const SESSION_RESOURCE_ROWS_COLLAPSED = 3

/** English defaults for the `apptocsessionscards.*` keys this block adds */
const SESSION_CARD_LABELS: { [key: string]: string } = {
  noResources: 'No resources yet',
  viewMore: 'View More',
  viewLess: 'View Less',
  today: 'Today',
}
@Component({
    selector: 'ws-widget-app-toc-session-card-new',
    templateUrl: './app-toc-session-card-new.component.html',
    styleUrls: ['./app-toc-session-card-new.component.scss'],
    animations: [
        trigger('panelInOut', [
            transition('void => *', [
                style({ transform: 'translateY(-10%)', opacity: '0' }),
                animate(250),
            ]),
            transition('* => void', [
                animate(200, style({ transform: 'translateY(-10%)', opacity: '0' })),
            ]),
        ])
    ],
    standalone: false
})
export class AppTocSessionCardNewComponent implements OnInit, OnDestroy {
  @Input() session: any = null
  @Input() expandAll = false
  @Input() rootId!: string
  @Input() rootContentType!: string
  @Input() forPreview = false
  @Input() batchData!: any
  @Input() config!: string
  @Input() index!: number
  @Input() batchId!: string
  @Input() content: NsContent.IContent | null = null
  @Input() pathSet!: any
  @Input() sessionType: any
  isEnabled = true
  isAllowed = true
  viewChildren = true
  /** View More / View Less for the resource rows */
  showAllResources = false
  /** the offline session open in the player right now (viewer side panel), else null */
  playerSessionId: string | null = null
  /** `?resource=` of the current URL */
  selectedResourceKey: string | null = null
  readonly collapsedRows = SESSION_RESOURCE_ROWS_COLLAPSED
  private resourcesMemo: { batchSession: any, content: any, list: LearnerSessionResource[] } | null = null
  private routerSubscription: Subscription | null = null
  /** server time when the portal provides it, so a wrong device clock does not move the Today badge */
  private readonly clock = inject(ServerClockService, { optional: true })

  constructor(
    private router: Router,
    public widgetContentService: WidgetContentService,
    @Optional() private translate?: TranslateService,
  ) { }

  ngOnInit() {
    this.readRoute()
    if (this.router && this.router.events) {
      this.routerSubscription = this.router.events
        .pipe(filter(event => event instanceof NavigationEnd))
        .subscribe(() => this.readRoute())
    }
  }

  ngOnDestroy() {
    if (this.routerSubscription) {
      this.routerSubscription.unsubscribe()
    }
  }

  /** this card's batch session (`sessionDetails_v2` item) */
  get batchSession(): any {
    const id = this.content && this.content.identifier
    return id && this.session ? this.session[id] : null
  }

  /** the merged learner list (spec §4), recomputed only when its inputs change */
  get sessionResources(): LearnerSessionResource[] {
    const batchSession = this.batchSession
    const content = this.content
    if (!this.resourcesMemo || this.resourcesMemo.batchSession !== batchSession || this.resourcesMemo.content !== content) {
      this.resourcesMemo = { batchSession, content, list: learnerSessionResources(batchSession, content) }
    }
    return this.resourcesMemo.list
  }

  get visibleResources(): LearnerSessionResource[] {
    const list = this.sessionResources
    return this.showAllResources ? list : list.slice(0, this.collapsedRows)
  }

  /** enrolled, batch in progress and not a preview: rows open the player (spec L1) */
  get canOpenResources(): boolean {
    return !!(this.isAllowed && !this.forPreview && this.isEnabled && this.batchData && this.batchData.enrolled
      && this.isBatchInProgess)
  }

  /** true when the viewer is showing this card's session */
  get isOnThisPlayer(): boolean {
    return !!(this.playerSessionId && this.content && this.playerSessionId === this.content.identifier)
  }

  isSelected(resource: LearnerSessionResource): boolean {
    return this.isOnThisPlayer && !!this.selectedResourceKey && resource.key === this.selectedResourceKey
  }

  toggleResources(event?: Event) {
    if (event) {
      event.stopPropagation()
    }
    this.showAllResources = !this.showAllResources
  }

  openResource(resource: LearnerSessionResource, event?: Event) {
    if (event) {
      event.stopPropagation()
    }
    if (!this.canOpenResources || !this.content) {
      return
    }
    const link = viewerRouteGenerator(
      this.content.identifier,
      this.content.mimeType,
      this.rootId,
      this.rootContentType,
      this.forPreview,
      this.content.primaryCategory,
      this.batchId,
      undefined,
      undefined,
      undefined,
      resource.key,
    )
    // an older push of the legacy HTML must not cover the chosen resource
    this.widgetContentService.sessionContentData.next({})
    this.router.navigate([link.url], { queryParams: link.queryParams, replaceUrl: this.isOnThisPlayer })
  }

  resourceIcon(resource: LearnerSessionResource): string {
    return LEARNER_RESOURCE_KIND_ICONS[resource.kind] || LEARNER_RESOURCE_KIND_ICONS.unknown
  }

  /** "Video • 12 min", or the type alone when the duration is unknown */
  resourceMeta(resource: LearnerSessionResource): string {
    const type = this.label(LEARNER_RESOURCE_KIND_I18N[resource.kind], LEARNER_RESOURCE_KIND_LABELS[resource.kind])
    const duration = formatResourceDuration(resource.durationSec)
    return duration ? `${type} \u2022 ${duration}` : type
  }

  /** the session's start date is today: the card gets the Today badge */
  get isSessionToday(): boolean {
    const s = this.batchSession
    return !!s && isSessionOnDay(s.startDate, this.clock ? this.clock.now() : Date.now())
  }

  /** "10:00 AM – 12:00 PM" from the batch session; '' when neither time is stored */
  get sessionTimeRange(): string {
    const s = this.batchSession
    if (!s) {
      return ''
    }
    const start = formatSessionClock(s.startTime)
    const end = formatSessionClock(s.endTime)
    if (start && end) {
      return `${start} \u2013 ${end}`
    }
    return start || end
  }

  /** `apptocsessionscards.<key>`, falling back to English when there is no translation */
  label(key: string, fallback?: string): string {
    const fullKey = `apptocsessionscards.${key}`
    const english = fallback || SESSION_CARD_LABELS[key] || key
    if (!this.translate) {
      return english
    }
    const value = this.translate.instant(fullKey)
    return typeof value === 'string' && value && value !== fullKey ? value : english
  }

  trackByKey(_index: number, resource: LearnerSessionResource) {
    return resource.key
  }

  /** reads the player session and `?resource=` from the current URL */
  private readRoute() {
    this.playerSessionId = null
    this.selectedResourceKey = null
    if (!this.router || typeof this.router.url !== 'string' || typeof this.router.parseUrl !== 'function') {
      return
    }
    const tree = this.router.parseUrl(this.router.url)
    const primary = tree.root.children['primary']
    const segments = primary ? primary.segments.map(segment => segment.path) : []
    for (let i = 1; i < segments.length - 1; i += 1) {
      if (segments[i] === 'offline-session' && segments[i - 1] === 'viewer') {
        this.playerSessionId = segments[i + 1]
      }
    }
    const resource = tree.queryParams && tree.queryParams['resource']
    this.selectedResourceKey = typeof resource === 'string' && resource ? resource : null
    // keep the selected row visible in the side panel
    if (this.isOnThisPlayer && this.selectedResourceKey) {
      const index = this.sessionResources.findIndex(r => r.key === this.selectedResourceKey)
      if (index >= this.collapsedRows) {
        this.showAllResources = true
      }
    }
  }

  redirectToPage() {
    if (this.isAllowed && !this.forPreview && this.isEnabled && this.batchData && this.batchData.enrolled) {
      // the player with no resource selected; within the same player Back still leaves it
      this.router.navigate([this.resourceLink.url], {
        queryParams: this.resourceLink.queryParams,
        replaceUrl: this.isOnThisPlayer,
      })
    }

    // [routerLink]="(isAllowed && !forPreview && isEnabled) ? resourceLink.url : null"
    //       [queryParams]="(isAllowed && !forPreview && isEnabled)  ? resourceLink.queryParams : null"

  }
  redirectToSessionPageWithHtml(sessionContentDetail) {
    if(sessionContentDetail) {
      this.widgetContentService.sessionContentData.next({sessionContentDetail:sessionContentDetail})
    } else {
      this.widgetContentService.sessionContentData.next({})
    }
    
  }
  raiseTelemetry() { }
  public progressColor(): string {
    return '#1D8923'
  }
  public progressColor2(): string {
    return '#f27d00'
  }
  get isCollection(): boolean {
    if (this.content) {
      return this.content.mimeType === NsContent.EMimeTypes.COLLECTION
    }
    return false
  }
  get isResource(): boolean {
    if (this.content) {
      return (
        this.content.primaryCategory === NsContent.EPrimaryCategory.OFFLINE_SESSION
      )
    }
    return false
  }
  get isModule(): boolean {
    if (this.content) {
      return this.content.primaryCategory === NsContent.EPrimaryCategory.MODULE
    }
    return false
  }
  get resourceLink(): { url: string; queryParams: { [key: string]: any } } {

    if (this.content) {
      const url = viewerRouteGenerator(
        this.content.identifier,
        this.content.mimeType,
        this.rootId,
        this.rootContentType,
        this.forPreview,
        this.content.primaryCategory,
        this.batchId
      )
      /* tslint:disable-next-line */
      // console.log(this.content.identifier, '------', url,'=====> content card url link <========')
      return url
    }
    return { url: '', queryParams: {} }
  }
  get isBatchInProgess() {
    if (this.batchData && (this.batchData.content && this.batchData.content.length) && this.batchData.enrolled) {
      const batchData = this.batchData.content[0]
      if (batchData && batchData.endDate) {
        const now = moment().format('YYYY-MM-DD')
        const startDate = moment(batchData.startDate).format('YYYY-MM-DD')
        const endDate = batchData.endDate ? moment(batchData.endDate).format('YYYY-MM-DD') : now
            return (
              // batch.status &&
              moment(startDate).isSameOrBefore(now)
              // sessions belong to blended programs only
              && (moment(endDate).isSameOrAfter(now) || ALLOW_BP_CONSUMPTION_AFTER_BATCH_END)
            )
      } return true
    }
    return false
  }
}
