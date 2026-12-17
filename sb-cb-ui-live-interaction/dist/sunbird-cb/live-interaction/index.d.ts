import * as _angular_core from '@angular/core';
import { OnChanges, OnDestroy, ElementRef, NgZone, ChangeDetectorRef, SimpleChanges, EventEmitter, InjectionToken, Injector, OnInit } from '@angular/core';
import * as i28 from '@angular/material/dialog';
import { MatDialogRef, MatDialog } from '@angular/material/dialog';
import * as rxjs from 'rxjs';
import { Observable } from 'rxjs';
import * as i29 from '@angular/material/icon';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import * as i30 from '@angular/material/snack-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NsUser } from '@sunbird-cb/utils-v2';
import * as _sunbird_cb_live_interaction from '@sunbird-cb/live-interaction';
import * as i27 from '@angular/common';

/** true when the browser can animate and the person has not asked for less motion */
declare function liMotionAllowed(): boolean;
/**
 * Shows a whole number that counts up (or down) to each new value (screens spec §3.5: the bars' % and count,
 * 400 ms). The first value shows at once; under prefers-reduced-motion every value does. The text is set as text.
 */
declare class LiCountUpDirective implements OnChanges, OnDestroy {
    private readonly element;
    private readonly zone;
    liCountUp: number | null | undefined;
    /** how long a change takes */
    liCountUpMs: number;
    private shown;
    private frame;
    constructor(element: ElementRef<HTMLElement>, zone: NgZone);
    ngOnChanges(): void;
    ngOnDestroy(): void;
    private render;
    private cancel;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiCountUpDirective, never>;
    static ɵdir: _angular_core.ɵɵDirectiveDeclaration<LiCountUpDirective, "[liCountUp]", never, { "liCountUp": { "alias": "liCountUp"; "required": false; }; "liCountUpMs": { "alias": "liCountUpMs"; "required": false; }; }, {}, never, never, false, never>;
}

type LiStatusPillKind = 'live' | 'paused' | 'ended' | 'waiting' | 'completed' | 'showing' | 'joined' | 'left' | 'responded';
/** default text; a host's labels come in through the label input */
declare const LI_STATUS_PILL_TEXT: Record<LiStatusPillKind, string>;
/** A status chip (screens spec §3.3): Live, Paused, Ended, Completed, Currently Showing, Joined, Left, N responded */
declare class LiStatusPillComponent {
    kind: LiStatusPillKind;
    /** overrides the default text */
    label: string | null;
    /** 'responded' only: "N responded" */
    count: number | null;
    get text(): string;
    get dot(): boolean;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiStatusPillComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiStatusPillComponent, "sb-uic-li-status-pill", never, { "kind": { "alias": "kind"; "required": false; }; "label": { "alias": "label"; "required": false; }; "count": { "alias": "count"; "required": false; }; }, {}, never, never, false, never>;
}

/** Up to two letters: the first letters of the first and last words of a name; '?' without one */
declare function liInitials(name: string | null | undefined): string;
/**
 * One person (screens spec §3.3): avatar (image, or initials), name, an optional second line, and on the right a
 * time, a chip and / or an ID. Every text is shown as text, never as HTML.
 */
declare class LiPersonRowComponent implements OnChanges {
    private readonly cdr;
    name: string;
    /** e.g. the designation (B22) */
    subtitle: string | null;
    avatarUrl: string | null;
    /** e.g. "1 min ago" */
    time: string | null;
    chip: LiStatusPillKind | null;
    chipLabel: string | null;
    /** e.g. "KY-31077" */
    idText: string | null;
    /** greys the row, e.g. someone who left */
    muted: boolean;
    imageFailed: boolean;
    constructor(cdr: ChangeDetectorRef);
    get initials(): string;
    get showImage(): boolean;
    ngOnChanges(changes: SimpleChanges): void;
    onImageError(): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiPersonRowComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiPersonRowComponent, "sb-uic-li-person-row", never, { "name": { "alias": "name"; "required": false; }; "subtitle": { "alias": "subtitle"; "required": false; }; "avatarUrl": { "alias": "avatarUrl"; "required": false; }; "time": { "alias": "time"; "required": false; }; "chip": { "alias": "chip"; "required": false; }; "chipLabel": { "alias": "chipLabel"; "required": false; }; "idText": { "alias": "idText"; "required": false; }; "muted": { "alias": "muted"; "required": false; }; }, {}, never, never, false, never>;
}

/**
 * The join QR on the lobby's blue panel (screens spec §2.2): blurred with a call to action over it before launch,
 * sharp with the join code under it once live, blurred again with a message when ended. The image comes from
 * the host (B23); the panel draws no QR itself.
 */
declare class LiQrPanelComponent {
    imageUrl: string | null;
    qrAlt: string;
    /** the typed join code, shown under a sharp QR */
    code: string | null;
    codeLabel: string | null;
    blurred: boolean;
    /** the button over a blurred QR, e.g. Launch Live Interaction; none when null */
    ctaLabel: string | null;
    /** spinner and busyLabel on the button, which is disabled meanwhile */
    ctaBusy: boolean;
    ctaBusyLabel: string | null;
    ctaDisabled: boolean;
    /** shown over a blurred QR instead of the button, e.g. Session ended */
    message: string | null;
    messageActionLabel: string | null;
    /** the top-right button, e.g. Display QR in Stage View; none when null */
    stageLabel: string | null;
    stageDisabled: boolean;
    /** a note in the top-right instead of the stage button, e.g. Session already completed; none when null */
    stageNote: string | null;
    cta: EventEmitter<void>;
    stage: EventEmitter<void>;
    messageAction: EventEmitter<void>;
    get showCode(): boolean;
    get showCta(): boolean;
    onCta(): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiQrPanelComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiQrPanelComponent, "sb-uic-li-qr-panel", never, { "imageUrl": { "alias": "imageUrl"; "required": false; }; "qrAlt": { "alias": "qrAlt"; "required": false; }; "code": { "alias": "code"; "required": false; }; "codeLabel": { "alias": "codeLabel"; "required": false; }; "blurred": { "alias": "blurred"; "required": false; }; "ctaLabel": { "alias": "ctaLabel"; "required": false; }; "ctaBusy": { "alias": "ctaBusy"; "required": false; }; "ctaBusyLabel": { "alias": "ctaBusyLabel"; "required": false; }; "ctaDisabled": { "alias": "ctaDisabled"; "required": false; }; "message": { "alias": "message"; "required": false; }; "messageActionLabel": { "alias": "messageActionLabel"; "required": false; }; "stageLabel": { "alias": "stageLabel"; "required": false; }; "stageDisabled": { "alias": "stageDisabled"; "required": false; }; "stageNote": { "alias": "stageNote"; "required": false; }; }, { "cta": "cta"; "stage": "stage"; "messageAction": "messageAction"; }, never, never, false, never>;
}

type LiBannerTone = 'info' | 'warn' | 'ended' | 'error';
/** A one-line notice across a panel (screens spec §3.3): reconnecting, can't reach, yet to be launched, closed */
declare class LiBannerComponent {
    tone: LiBannerTone;
    text: string;
    /** an optional button at the end, e.g. Retry */
    actionLabel: string | null;
    actionDisabled: boolean;
    action: EventEmitter<void>;
    get icon(): string;
    /** warnings and errors are announced straight away */
    get role(): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiBannerComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiBannerComponent, "sb-uic-li-banner", never, { "tone": { "alias": "tone"; "required": false; }; "text": { "alias": "text"; "required": false; }; "actionLabel": { "alias": "actionLabel"; "required": false; }; "actionDisabled": { "alias": "actionDisabled"; "required": false; }; }, { "action": "action"; }, never, ["*"], false, never>;
}

/** warning: orange icon (leave, close session); primary: blue icon (launch) */
type LiConfirmDialogType = 'warning' | 'primary';
/** what the dialog closes with: true (confirm), false (cancel), 'extra' (the optional third button) */
type LiConfirmDialogResult = boolean | 'extra';
interface LiConfirmDialogData {
    /** the question, e.g. "Close this session for everyone? Learners can no longer respond." */
    description: string;
    /** the button that closes with true, e.g. "Close Session" */
    confirmLabel: string;
    /** the button that closes with false */
    cancelLabel: string;
    /** a Material icon name shown above the text */
    iconName?: string;
    /** the icon's colour; primary when not given */
    type?: LiConfirmDialogType;
    /** an optional third choice between cancel and confirm, e.g. "End for everyone"; it closes with 'extra' */
    extraLabel?: string;
}
/**
 * The play screens' yes / no confirmation, opened with MatDialog. It closes with true from the confirm button,
 * false from Cancel and 'extra' from the optional third button; closing it any other way (Escape, backdrop) gives
 * undefined, which callers treat as no.
 * Same text, buttons and result as consumption's ConfirmationDialogComponent, which this package does not depend on.
 */
declare class LiConfirmDialogComponent {
    private readonly dialogRef;
    readonly data: LiConfirmDialogData;
    constructor(dialogRef: MatDialogRef<LiConfirmDialogComponent, LiConfirmDialogResult>, data: LiConfirmDialogData);
    get type(): LiConfirmDialogType;
    close(result: LiConfirmDialogResult): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiConfirmDialogComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiConfirmDialogComponent, "sb-uic-li-confirm-dialog", never, {}, {}, never, never, false, never>;
}

/** SINGLE = Single Choice, MULTI = Multiple Choice, TEXT = Open Ended, WORD_CLOUD = Word Cloud */
type LiQuestionType = 'SINGLE' | 'MULTI' | 'TEXT' | 'WORD_CLOUD';
/** GRADED has correct option(s); POLL has none. Choice questions only. */
type LiQuestionMode = 'GRADED' | 'POLL';
interface LiOption {
    /** made by the client ('o1', 'o2', …), unique within its question */
    id: string;
    text: string;
    /** an option may be an image, with or without text (RTS protocol §5.2); http(s) or a same-site path */
    imageUrl?: string | null;
}
interface LiQuestion {
    /** the stored question's id (a UUID): the group read API returns it; the socket's questionId (protocol §5.2) */
    questionId?: string;
    type: LiQuestionType;
    /** SINGLE and MULTI only */
    mode?: LiQuestionMode;
    text: string;
    /** SINGLE and MULTI only, 2 to 8 */
    options?: LiOption[];
    /** GRADED only: exactly 1 for SINGLE, at least 1 for MULTI */
    correctOptionIds?: string[];
    /** TEXT and WORD_CLOUD only */
    maxChars?: number;
    /** WORD_CLOUD only: words per answer, 1 to 3; absent means 3 */
    maxWords?: number;
}

/** Which Live Interaction of which batch session is being run */
interface LiContext {
    programId: string;
    batchId: string;
    sessionId: string;
    groupId: string;
}
/** idle before the first connect; closed when stopped (ended, full, left) or after the last failed reconnect */
type LiConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
type LiRole = 'COORDINATOR' | 'PARTICIPANT';
/** WAITING → LIVE ⇄ PAUSED (coordinator away) → ENDED */
type LiRunStatus = 'WAITING' | 'LIVE' | 'PAUSED' | 'ENDED';
/** Why the connection is not coming back by itself */
type LiConnectionProblem = 'UNREACHABLE' | 'FULL';
type LiCoordinatorTab = 'lobby' | 'deck' | 'reports';
type LiPlayView = 'coordinator' | 'stage';
/** A participant in the lobby or the participants panel */
interface LiPerson {
    userId: string;
    name: string;
    /** B22; initials show without it */
    avatarUrl?: string;
    /** B22 */
    designation?: string;
    /** epoch ms or ISO date-time (B9); the row shows no time without it */
    joinedAt?: number | string;
    /** false after PARTICIPANT_LEFT: the row stays with a grey Left chip */
    connected: boolean;
    /** B22: the person's ID, e.g. "KY-31077" (screens spec D10); a respondent row shows it when present */
    code?: string;
}
/**
 * The live question as the RTS doc sends it (currentPush / QUESTION_PUSHED / PUSH_QUESTION_RESULT). The pushing
 * coordinator's PUSH_QUESTION_RESULT may carry only pushId and endsAt; the deck takes the question itself from the
 * question group by questionIndex (RtsAdapter).
 */
interface LiPush {
    pushId: string;
    /** 0-based position in the form: B14, or found from questionId (the form's ids, or 'Q<n>') */
    questionIndex?: number;
    /** the question's stored id (a UUID); 'Q<n>' (n 1-based) when it has none */
    questionId?: string;
    /** absent until known (a bare PUSH_QUESTION_RESULT) */
    type?: LiQuestionType;
    mode?: LiQuestionMode;
    text?: string;
    options?: (LiOption | string)[];
    maxChars?: number;
    /** WORD_CLOUD only: words per answer, 1 to 3; absent means 3 */
    maxWords?: number;
    /**
     * the form's number of questions, when the push says (the coordinator sends it with PUSH_QUESTION; the RTS server
     * passes it on to learners once it supports it): the learner knows the last question
     */
    questionCount?: number;
    /** epoch ms or ISO; null or absent: no time limit */
    endsAt?: number | string | null;
    /** the seconds the push or the last resume / timer change asked for; null: no time limit */
    timerSec?: number | null;
    answersOpen: boolean;
    /** why answers closed: TIMER, COORDINATOR, … */
    closedReason?: string;
    [key: string]: any;
}
/**
 * A completed question (B14). The server's summary has pushId, questionIndex, closedAt and total; when this client
 * saw the question run, the last results are kept too, so the deck can show them read-only.
 */
interface LiPushSummary {
    pushId: string;
    questionIndex?: number;
    questionId?: string;
    closedAt?: number | string;
    total?: number;
    results?: LiResults | null;
    textAnswers?: LiTextAnswer[];
    respondents?: LiPerson[];
    revealed?: boolean;
    correct?: string[] | null;
}
/** Counts / top words / total for the live question */
interface LiResults {
    total?: number;
    counts?: number[] | Record<string, number>;
    words?: [string, number][];
    [key: string]: any;
}
interface LiTextAnswer {
    text: string;
    userId?: string;
    name?: string;
    /** B20 */
    answeredAt?: number | string;
}
/**
 * One question of a run's report (B16). counts and words take the shapes of LiResults; a question the run never
 * pushed is simply missing from the report.
 */
interface LiReportQuestion {
    /** 0-based position in the form */
    questionIndex: number;
    /** the question's id in the Reports APIs (a UUID), when the report came from them */
    questionId?: string;
    /** how many responded */
    total: number;
    /** graded questions: how many answered correctly; absent when the server does not say */
    correctCount?: number;
    /** choice questions: by option position or option id */
    counts?: LiResults['counts'];
    /** word cloud: [word, count], heaviest first */
    words?: [string, number][];
    /** open-ended answers; the report shows them without names */
    textAnswers?: LiTextAnswer[];
}
/** A finished run's results, question by question (B16) */
interface LiReport {
    roomId?: string;
    /** the run's title, when the Reports API says it */
    title?: string;
    /** epoch ms or ISO */
    launchedAt?: number | string;
    /** epoch ms or ISO */
    endedAt?: number | string;
    /** how many learners answered at least one question */
    responderCount?: number;
    questions: LiReportQuestion[];
}
interface LiMyAnswer {
    status: string;
    [key: string]: any;
}
interface LiPlayError {
    code: string;
    message: string;
}
/** Everything the play screens read. The containers read it only through RtsSessionStore. */
interface LiPlayState {
    connection: LiConnectionState;
    /** set when the connection has stopped and needs the user (Retry) or nothing can be done (full) */
    connectionProblem: LiConnectionProblem | null;
    role: LiRole | null;
    status: LiRunStatus | null;
    roomId: string | null;
    /** who is connected right now */
    connected: number;
    /** newest first; people who left stay with connected = false */
    participants: LiPerson[];
    push: LiPush | null;
    pushes: LiPushSummary[];
    results: LiResults | null;
    /** answered count from LIVE_STATS */
    responded: number;
    /** B8: newest first; joinedAt holds the answer time */
    respondents: LiPerson[];
    /** newest first */
    textAnswers: LiTextAnswer[];
    resultsShown: boolean;
    revealed: boolean;
    correct: string[] | null;
    myAnswer: LiMyAnswer | null;
    error: LiPlayError | null;
}
/**
 * One socket frame. Server events are {event, roomId, ts, data}; replies to a request are <EVENT>_RESULT
 * with the request's requestId and a status (OK / ERROR) plus error; client requests are {event, requestId, data}.
 */
interface RtsFrame<T = any> {
    event: string;
    requestId?: string;
    roomId?: string;
    /** server time, epoch ms or ISO */
    ts?: number | string;
    status?: 'OK' | 'ERROR' | string;
    error?: {
        code?: string;
        message?: string;
    } | null;
    data?: T;
}
/**
 * The validate call's result (cb-ext-rts-service §1.1: POST /rtsapi/v1/program/{p}/batch/{b}/session/{s}/groups/{g}/validate
 * {request: {action: LAUNCH | JOIN, view: DECK | STAGE}}): a single-use pass, valid for 60 s, the socket path, the
 * user's role and the run's status.
 */
interface RtsJoinResult {
    pass: string;
    role?: LiRole;
    roomId?: string;
    /** the room key (§2); roomId in frames */
    roomKey?: string;
    /** the socket path the server hands out, e.g. "/rts/ws"; a relative one is on the page's host */
    wsUrl?: string;
    /** a full socket URL from a host that builds one; wins over wsUrl */
    socketUrl?: string;
    /** WAITING / LIVE / …: the run's status when validated */
    liveStatus?: string;
    view?: 'DECK' | 'STAGE';
    expiresIn?: number;
    /** validate (coordinator): the batch session's 6-digit join code, shown under the QR */
    rtsCode?: string;
    /** validate: the QR as a PNG data URI */
    qrImage?: string;
    /** validate: what the QR encodes (the learner's join link) */
    qrData?: string;
    /** validate: the form's title */
    title?: string;
    /** validate: when it was first launched (ISO) */
    launchedOn?: string;
    /** validate: the signed-in user's name */
    userName?: string;
}
/** What a closed socket means for the screen */
interface RtsCloseInfo {
    code: number;
    /** a reconnect is scheduled */
    willRetry: boolean;
    /** the last reconnect attempt failed; only a manual retry reconnects */
    gaveUp: boolean;
    /** the run is over (SESSION_ENDED, or validate refused with RTS_RUN_ENDED / RTS_BATCH_CLOSED): nothing reconnects */
    ended?: boolean;
}
/** The question group (form) the coordinator page shows before launch: creator spec Q2 read API */
interface LiQuestionGroupDetail {
    groupId: string;
    programId?: string;
    sessionId?: string;
    title: string;
    description?: string;
    /** ISO date-time */
    createdOn?: string;
    questionCount?: number;
    questions?: LiQuestion[];
    /**
     * The run of this form in this batch session, from the read: NOT_STARTED (never launched), LIVE (launched, running)
     * or ENDED (over; LAUNCH and JOIN are refused with RTS_RUN_ENDED)
     */
    liveStatus?: LiGroupLiveStatus | string;
    /** ISO date-time the run was launched */
    launchedOn?: string;
    /** ISO date-time the run ended */
    endedOn?: string;
    /** why it ended, e.g. ENDED_BY_COORDINATOR */
    endReason?: string;
}
/** the run status the question group read returns */
type LiGroupLiveStatus = 'NOT_STARTED' | 'LIVE' | 'ENDED';
/**
 * One question as the play screens show it: from the question group (the coordinator) or from a push. Option ids
 * are the form's ('o1', …), or the position ('0', '1', …) when the push carries only texts.
 */
interface LiPlayQuestion {
    /** 0-based position in the form */
    index: number;
    /** the question's stored id (a UUID); 'Q<n>' (n 1-based) when it has none */
    questionId: string;
    type: LiQuestionType;
    mode?: LiQuestionMode;
    /** rich text (HTML), shown sanitized */
    text: string;
    options: LiOption[];
    /** the answer key, when the question is graded and known */
    correctIds: string[];
    maxChars?: number;
    /** WORD_CLOUD only: words per answer, 1 to 3; absent means 3 */
    maxWords?: number;
    /** SINGLE / MULTI in GRADED mode with an answer key: Reveal Answer applies (R9) */
    graded: boolean;
}
/** A question's run state in the deck list */
type LiQuestionRunStatus = 'completed' | 'showing' | null;
/** An open-ended answer as the text-answer cards show it; every field is shown as text */
interface LiTextAnswerItem {
    text: string;
    name?: string | null;
    /** display text, e.g. "00:12 ago" */
    at?: string | null;
}
/** What the coordinator emits for the host to open (or focus) the stage tab */
interface LiOpenStage {
    rtsCode: string | null;
    /** 'switch': the Stage View side of the header switch; 'qr': Display QR in Stage View */
    reason: 'switch' | 'qr';
}
/** What the stage emits for the host to focus (or open) the coordinator tab */
interface LiOpenCoordinator {
    rtsCode: string | null;
}
/** What the stage shows (screens spec §2.4) */
type LiStageScreen = 'waiting' | 'qr' | 'live' | 'end';
/** A view-only command between the coordinator and stage tabs of one browser */
interface LiStageMessage {
    type: 'SHOW_QR' | 'SHOW_LIVE';
    rtsCode: string;
}
/** Normal close: done, no reconnect */
declare const RTS_CLOSE_NORMAL = 1000;
/** Going away (pod restart, LB): reconnect */
declare const RTS_CLOSE_GOING_AWAY = 1001;
/** Abnormal close (network, LB 300 s cut): reconnect */
declare const RTS_CLOSE_ABNORMAL = 1006;
/** Pass expired / not valid: reconnect with a new pass */
declare const RTS_CLOSE_UNAUTHORIZED = 4401;
/** Participant limit reached: "session is full", no reconnect */
declare const RTS_CLOSE_FULL = 4429;
/** Close codes that stop the connection for good */
declare const RTS_STOP_CLOSE_CODES: number[];

/** The Reports tab: the run and one card per question (JSON), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
declare const LI_REPORT_SUMMARY_BODY_PATH = "/rts/v1/live-interaction/report/summary";
/** Who responded to one question, option or word (JSON) */
declare const LI_REPORT_RESPONDENTS_BODY_PATH = "/rts/v1/live-interaction/report/respondents";
/** One CSV file: the respondents or the question results (text/csv, attachment) */
declare const LI_REPORT_DOWNLOAD_BODY_PATH = "/rts/v1/live-interaction/report";
/** the two CSV reports: one row per learner per question, or one row per option / word */
type LiReportDownloadType = 'RESPONDENTS' | 'QUESTION_RESULTS';
/** the download menu's options, in the order it lists them */
declare const LI_REPORT_DOWNLOAD_TYPES: LiReportDownloadType[];
/** The run's ids, as every Reports API takes them (the body is parsed strictly: nothing else may be sent) */
interface LiReportRunIds {
    programId: string;
    batchId: string;
    sessionId: string;
    rtsQuestionGroupId: string;
}
/** narrows Who responded: an option of a choice question, or a word of a word cloud (never both) */
interface LiRespondentsFilter {
    optionId?: string;
    word?: string;
}
/** POST LI_REPORT_SUMMARY_BODY_PATH's body: the run's ids */
declare function liReportSummaryBody(ctx: LiContext): {
    request: LiReportRunIds;
};
/**
 * POST LI_REPORT_RESPONDENTS_BODY_PATH's body: the run's ids, the question's id (the summary's UUID, not 'Q<n>') and
 * at most one filter. An optionId wins over a word, since the API refuses both.
 */
declare function liReportRespondentsBody(ctx: LiContext, questionId: string, filter?: LiRespondentsFilter | null): {
    request: LiReportRunIds & {
        questionId: string;
        optionId?: string;
        word?: string;
    };
};
/** POST LI_REPORT_DOWNLOAD_BODY_PATH's body: the run's ids and which file */
declare function liReportDownloadBody(ctx: LiContext, type: LiReportDownloadType): {
    request: LiReportRunIds & {
        reportType: LiReportDownloadType;
    };
};
/**
 * The summary's result (the platform envelope, or its result) as the Reports tab's report: questionNo (1-based)
 * becomes questionIndex, responseCount the total, options their counts by option id, words [word, count] pairs.
 */
declare function liReportFromSummary(body: any): LiReport;
/** the respondents' result (the platform envelope, or its result) as person rows, oldest answer first */
declare function liRespondentsFrom(body: any): LiPerson[];
/**
 * The CSV's file name: Content-Disposition's filename when the response says it (and the browser may read the
 * header), else the contract's `rts_{batchId}_{rtsQuestionGroupId}_respondents.csv` / `…_question_results.csv`, with
 * any character other than A–Z a–z 0–9 _ . - made `_`.
 */
declare function liReportFileName(contentDisposition: string | null | undefined, ctx: LiContext, type: LiReportDownloadType): string;
/**
 * A refused download (requested as a Blob) with its JSON envelope read back: the same error, its `error` the parsed
 * body when it was JSON, so liReportErrorMessage and liReportRefusal can read it. Never rejects.
 */
declare function liReportErrorWithBody(error: any): Promise<any>;
/** a refused Reports call's code (params.err), or '' */
declare function liReportErrorCode(error: any): string;
/** a refused Reports call's message (params.errmsg), or '' */
declare function liReportErrorMessage(error: any): string;
/** why a Reports call was refused, when the screen says it its own way: not ended yet (409), or too many reads (429) */
type LiReportRefusal = 'NOT_ENDED' | 'TOO_MANY';
declare function liReportRefusal(error: any): LiReportRefusal | null;
/** saves a downloaded file: a temporary object URL behind an `<a download>`, clicked, then let go */
declare function liSaveBlob(blob: Blob, fileName: string, doc?: Document): void;

/**
 * One RTS connection (runtime spec §3, §6): a new join pass for every connect, the socket, request / reply matching
 * by requestId and the reconnect policy. A container owns one; it is never shared or provided at root.
 */
interface RtsConnection {
    /** every frame the server sends, in order, replies included */
    readonly events$: Observable<RtsFrame>;
    readonly state$: Observable<LiConnectionState>;
    /** each socket close, with what happens next */
    readonly closed$: Observable<RtsCloseInfo>;
    /** from the last join */
    readonly role: LiRole | null;
    /**
     * join with the code, then open the socket. join: a pass the caller already has (e.g. from the coordinator's LAUNCH
     * validate), used for the first socket only; reconnects ask for a new one.
     */
    connect(rtsCode: string, join?: RtsJoinResult | null): void;
    /** send a request; resolves with its OK _RESULT, rejects with RtsRequestError (ERROR, TIMEOUT, NOT_CONNECTED, CLOSED) */
    request<T = any>(event: string, data?: any): Promise<RtsFrame<T>>;
    /** reconnect after giving up (the Retry button) */
    retry(): void;
    /** send LEAVE (confirmed exit), then close */
    leave(): void;
    /** close for good, no reconnect */
    close(): void;
}
declare const RTS_ERROR_TIMEOUT = "TIMEOUT";
declare const RTS_ERROR_NOT_CONNECTED = "NOT_CONNECTED";
declare const RTS_ERROR_CLOSED = "CLOSED";
/** Why a request failed: the server's error.code (NOT_LIVE, FORBIDDEN, …), or TIMEOUT / NOT_CONNECTED / CLOSED */
declare class RtsRequestError extends Error {
    readonly code: string;
    readonly frame?: RtsFrame;
    constructor(code: string, message?: string, frame?: RtsFrame);
}
/** The part of WebSocket the connection uses, so tests can hand in a mock */
interface WebSocketLike {
    onopen: ((event: any) => void) | null;
    onmessage: ((event: {
        data: any;
    }) => void) | null;
    onclose: ((event: {
        code: number;
        reason?: string;
    }) => void) | null;
    onerror: ((event: any) => void) | null;
    send(data: string): void;
    close(code?: number, reason?: string): void;
}
interface RtsSocketOptions {
    webSocketFactory?: (url: string) => WebSocketLike;
    /** the page's location, for a socket on the page's own host */
    location?: {
        protocol: string;
        host: string;
    } | null;
    /** query mode: the screen's role and view, and the signed-in user (see LiRtsConnectionDeps) */
    role?: LiRole;
    view?: 'DECK' | 'STAGE';
    user?: () => {
        userId: string;
        name?: string;
    } | null;
    /** where the browser's online / offline events come from; the window by default, null for none */
    network?: LiNetworkEvents | null;
}
/** the browser's online / offline events (the window) */
interface LiNetworkEvents {
    addEventListener(type: 'online' | 'offline', listener: () => void): void;
    removeEventListener(type: 'online' | 'offline', listener: () => void): void;
}
/**
 * The socket URL: the join result's socketUrl, else its wsUrl (relative: on the page's host), else the configured one,
 * else wss://<page host>/rts/ws
 */
declare function liSocketUrl(configured: string, join?: RtsJoinResult | null, location?: {
    protocol: string;
    host: string;
} | null): string;
declare function liSocketUrlWithPass(url: string, pass: string): string;
/** true for a _RESULT (or an ERROR frame) that reports a failure */
declare function isRtsErrorFrame(frame: RtsFrame): boolean;
/** The error a failed reply carries */
declare function rtsFrameError(frame: RtsFrame): {
    code: string;
    message: string;
};
/** The real socket */
declare class RtsSocketConnection implements RtsConnection {
    private readonly host;
    private readonly config;
    private readonly options;
    private readonly eventsSubject;
    private readonly stateSubject;
    private readonly closedSubject;
    readonly events$: Observable<RtsFrame<any>>;
    readonly state$: Observable<LiConnectionState>;
    readonly closed$: Observable<RtsCloseInfo>;
    role: LiRole | null;
    /** passes asked for so far: one per connect and reconnect */
    passCount: number;
    private rtsCode;
    /** a pass handed to connect, for the next attempt only */
    private firstJoin;
    private socket;
    private joinSub;
    private retryTimer;
    /** failed attempts since the last SESSION_STATE */
    private failures;
    /** closed by the client or by a stop code: nothing reconnects until connect / retry */
    private stopped;
    /** the run is over (SESSION_ENDED / END_SESSION_RESULT seen): the next close does not reconnect */
    private runEnded;
    private seq;
    private readonly pending;
    private heartbeatTimer;
    /** heartbeats since the last frame from the server */
    private silentBeats;
    private network;
    /** the browser went offline: the socket is dropped and the reconnect waits for the network (or its backoff) */
    private readonly onOffline;
    /** back online: a waiting reconnect goes now */
    private readonly onOnline;
    constructor(host: Pick<LiPlayHost, 'join'>, config: LiPlayConfig, options?: RtsSocketOptions);
    get state(): LiConnectionState;
    connect(rtsCode: string, join?: RtsJoinResult | null): void;
    retry(): void;
    request<T = any>(event: string, data?: any): Promise<RtsFrame<T>>;
    leave(): void;
    close(): void;
    private restart;
    /** one attempt: a new pass, then the socket; in query mode the socket at once */
    private open;
    /**
     * Query mode (RTS protocol §1.3): the room key (the connect code), the signed-in user and the screen's role in the
     * socket URL; no pass. Without a user there is nothing to connect as: the attempt fails (and retries, then gives up).
     */
    private openQuerySocket;
    private openSocket;
    /** open the socket at this URL and follow it */
    private attachSocket;
    private onMessage;
    /** a reply settles the request with its requestId */
    private settle;
    private onSocketClosed;
    /** the run is over: stop for good (no backoff, no new validate) and say so */
    private endRun;
    private onAttemptFailed;
    /** PING on every beat; two beats with nothing back and the socket counts as dropped */
    private startHeartbeat;
    private stopHeartbeat;
    /**
     * The network is gone (the browser says offline, or the heartbeat heard nothing): the socket is dropped at once, so
     * the screens show Reconnecting instead of LIVE, and the usual backoff runs. Nothing to do while already waiting.
     */
    private dropForNetwork;
    /** back online while a reconnect waits: try now instead of at the end of the backoff */
    private reconnectNow;
    private listenToNetwork;
    private unlistenToNetwork;
    private nextRequestId;
    private rejectAll;
    private clearRetry;
    private cancelJoin;
    private dropSocket;
    private detach;
}
/** The default LI_RTS_CONNECTION_FACTORY: the real socket, in the config's socketMode */
declare function liSocketConnectionFactory(deps: LiRtsConnectionDeps): RtsConnection;

/** Every display string of the play screens, so a host can localize them */
interface LiPlayLabels {
    back: string;
    coordinatorView: string;
    stageView: string;
    /** "14 Questions" */
    questions: string;
    /** "1 Question" */
    question: string;
    createdOn: string;
    tabLobby: string;
    tabDeck: string;
    tabReports: string;
    /** the card's label for a selected question that is not live */
    preview: string;
    /** {live}: the question learners see; {n}: the selected one */
    previewHint: string;
    completedHint: string;
    launch: string;
    launching: string;
    launchConfirm: string;
    launchConfirmYes: string;
    cancel: string;
    launchFailed: string;
    requestTimeout: string;
    displayQr: string;
    joinCode: string;
    qrAlt: string;
    usersJoined: string;
    noneJoined: string;
    joined: string;
    left: string;
    live: string;
    paused: string;
    ended: string;
    waiting: string;
    sessionEnded: string;
    /** lobby top-right, in place of Display QR in Stage View, once the run has ended */
    sessionCompleted: string;
    viewReport: string;
    connecting: string;
    reconnecting: string;
    unreachable: string;
    sessionFull: string;
    retry: string;
    leaveConfirm: string;
    leaveConfirmYes: string;
    /** the leave dialog's cancel: stay on the page */
    leaveStay: string;
    /** the leave dialog's third choice: END_SESSION, then leave */
    leaveEndForAll: string;
    justNow: string;
    /** {n} is replaced by the number */
    minutesAgo: string;
    hoursAgo: string;
    daysAgo: string;
    /** bold lead of the not-launched banner */
    deckNotLaunched: string;
    /** {lobby} becomes the View Lobby link */
    deckNotLaunchedHint: string;
    prev: string;
    next: string;
    start: string;
    stop: string;
    resume: string;
    revealAnswer: string;
    closeSession: string;
    closeSessionConfirm: string;
    closeSessionConfirmYes: string;
    sessionClosed: string;
    actionFailed: string;
    timer: string;
    timerInfo: string;
    /** "30 sec" */
    timerUnit: string;
    timerDecrease: string;
    timerIncrease: string;
    /** the change waits for the next push (no UPDATE_TIMER, B7) */
    timerNextHint: string;
    showResults: string;
    showResultsHint: string;
    /** results cannot be hidden again (no HIDE_RESULTS, B12) */
    showResultsOneWay: string;
    liveResults: string;
    liveResultsHint: string;
    /** "34 responded" */
    responded: string;
    /** "34 answered" */
    answered: string;
    /** "30s timer"; {n} is the seconds */
    timerMeta: string;
    noTimeLimit: string;
    endingSoon: string;
    /** {n} learners joined */
    learnersJoined: string;
    /** {n} responses received */
    responsesReceived: string;
    resultsClosed: string;
    answersClosed: string;
    questionsHeading: string;
    /** {n} of {total} */
    questionOf: string;
    participants: string;
    noResponses: string;
    /** {n}; the respondents panel without names (B8 off) */
    respondedCount: string;
    /** {t} is mm:ss, e.g. "00:12 ago" */
    elapsedAgo: string;
    typeSingle: string;
    typeMulti: string;
    typeText: string;
    typeWordCloud: string;
    graded: string;
    poll: string;
    textAnswerHint: string;
    wordCloudHint: string;
    anonymous: string;
    currentlyShowing: string;
    completed: string;
    noQuestions: string;
    showOptions: string;
    hideOptions: string;
    /** the waiting screen, over the blurred QR */
    stageWaitingToLaunch: string;
    /** the QR screen, before a question is shown */
    stageWaitingToStart: string;
    /** "{n} joined" on the QR screen */
    stageJoined: string;
    /** the end screen's heading */
    stageThankYou: string;
    /** under the end screen's heading: the run is over, nothing reconnects */
    stageSessionEnded: string;
    /** "{n} questions run" on the end screen */
    stageQuestionsRun: string;
    /** "1 question run" */
    stageQuestionRun: string;
    /** "{n} learners joined" on the end screen */
    stageLearnersJoined: string;
    /** "1 learner joined" */
    stageLearnerJoined: string;
    /** the heading over the cards */
    reportsHeading: string;
    /** before the run ends (WAITING, or no status) */
    reportsBeforeEnd: string;
    /** while the run is live; {deck} becomes the Question Deck link */
    reportsLive: string;
    reportsLoading: string;
    reportsFailed: string;
    /** the host has no report API (no getReport) */
    reportsUnavailable: string;
    /** "{n} responses" */
    reportResponses: string;
    /** "1 response" */
    reportResponse: string;
    /** "{n}% correct" */
    reportCorrect: string;
    /** a question nobody answered */
    reportNoResponses: string;
    /** read out for a correct option */
    correctAnswer: string;
    /** open-ended report: more answers than the first few */
    viewMore: string;
    viewLess: string;
    whoResponded: string;
    hideRespondents: string;
    /** the respondents panel's heading */
    respondentsHint: string;
    respondentsLoading: string;
    respondentsFailed: string;
    /** the Reports tab's download menu button */
    downloadReport: string;
    /** the menu's options: one row per learner per question, or one row per option / word */
    downloadRespondents: string;
    downloadQuestionResults: string;
    /** the button while a file is being prepared */
    downloadPreparing: string;
    downloadFailed: string;
    /** a report asked for before the run ended (RTS_SESSION_NOT_ENDED) */
    reportNotEnded: string;
    /** too many report reads in a minute (RTS_TOO_MANY_REQUESTS) */
    reportTooManyRequests: string;
    answerPickOne: string;
    answerPickMany: string;
    answerTextPlaceholder: string;
    /** "{n}/{max}" characters */
    answerCharCount: string;
    answerWordPlaceholder: string;
    /** Word cloud: the typed answer has a space in it */
    answerWordNoSpaces: string;
    answerAddWord: string;
    /** read out for a word chip's ×; {word} */
    answerRemoveWord: string;
    /** "Up to 3 words" */
    /** Word cloud's hint: {n} words, {max} characters each */
    answerWordsHint: string;
    /** the hint when the question takes one word */
    answerWordHintOne: string;
    answerSubmit: string;
    answerSending: string;
    /** marks the learner's own choice in review */
    answerYours: string;
    /** the learner's choice was not a correct one (revealed) */
    answerNotCorrect: string;
    /** an image-only option's alt; {n} is its number */
    optionImageAlt: string;
    learnerNotStartedTitle: string;
    learnerNotStartedBody: string;
    learnerNotStartedPill: string;
    learnerStartedTitle: string;
    learnerStartedBody: string;
    learnerStartedPill: string;
    /** Started when the run's status is not known (no lookup): Join, without saying the coordinator has started */
    learnerJoinTitle: string;
    learnerJoinBody: string;
    learnerJoin: string;
    /** the join code field on Started (config.learnerJoinCode) */
    learnerCodeLabel: string;
    learnerCodePlaceholder: string;
    /** 400 RTS_INVALID_CODE */
    learnerCodeInvalid: string;
    /** 429 RTS_TOO_MANY_REQUESTS: too many wrong codes, or too many tries */
    learnerCodeTooMany: string;
    /** 409 RTS_SESSION_NOT_LIVE on Join, when the host has no status lookup to wait on */
    learnerCodeNotLive: string;
    learnerWaitingTitle: string;
    learnerWaitingBody: string;
    learnerWaitingPill: string;
    learnerLeave: string;
    /** "Question {n}" when the total is not known (B14) */
    learnerQuestionN: string;
    learnerRecordedTitle: string;
    learnerRecordedBody: string;
    learnerResultsTitle: string;
    learnerRevealedTitle: string;
    /** {n}: the question's number */
    learnerTimesUpTitle: string;
    /** the same, when the number is not known */
    learnerTimesUp: string;
    learnerTimesUpBody: string;
    learnerTooLate: string;
    learnerSendFailed: string;
    learnerPaused: string;
    learnerEndedTitle: string;
    learnerEndedBody: string;
    learnerSessionOverTitle: string;
    learnerSessionOverBody: string;
    learnerUpcomingBody: string;
    learnerReconnecting: string;
    learnerLostTitle: string;
    learnerLostBody: string;
    learnerRejoin: string;
    learnerNotEnrolled: string;
    learnerSwitchPrompt: string;
    learnerSwitchYes: string;
    learnerMinimize: string;
    /** the stage bar's Full screen toggle */
    learnerFullscreen: string;
    learnerExitFullscreen: string;
    learnerMinimized: string;
    learnerRestore: string;
    /** joined, the coordinator has not started: "Waiting for the session to start" */
    learnerWaitingStartTitle: string;
    learnerWaitingStartBody: string;
    learnerWaitingStartPill: string;
    learnerHowItWorks: string;
    learnerHowStep1: string;
    learnerHowStep2: string;
    learnerHowStep3: string;
    /** the program card: "Facilitated by" over the facilitator's name */
    learnerFacilitatedBy: string;
    /** {n} people connected */
    learnerParticipantsJoined: string;
    learnerParticipantJoined: string;
    /** Response recorded: the line under the title */
    learnerRecordedNote: string;
    /** the answer card's heading; {n}: the question's number */
    learnerYourAnswerQ: string;
    learnerYourAnswer: string;
    /** the pill on Response recorded and Time's up */
    learnerNextQuestionPill: string;
    /** after the last question (the push carries the total) */
    learnerLastQuestionPill: string;
    /** after a question when the total is not known: no promise of another */
    learnerWaitingCoordinatorPill: string;
    /** Time's up: the line under the title, and the "missed it" note */
    learnerTimesUpNote: string;
    learnerTimesUpMissed: string;
    learnerReconnectingBody: string;
    /** {n}: the reconnect attempt */
    learnerReconnectingAttempt: string;
    learnerAnswersSaved: string;
    /** the answer form's button while the socket reconnects, and after a failed send */
    learnerWaitingConnection: string;
    learnerRetrySubmit: string;
    learnerRejoinSession: string;
    learnerBackToProgram: string;
    learnerBackToHome: string;
    leaveDialogTitle: string;
    leaveDialogBody: string;
    leaveDialogLeave: string;
    leaveDialogStay: string;
    leaveDialogClose: string;
    pipLive: string;
    pipNotStarted: string;
    pipReconnecting: string;
    pipOffline: string;
    pipEnded: string;
    /** the header when the form has no title */
    pipDefaultTitle: string;
    pipGenericTitle: string;
    pipNotStartedTitle: string;
    pipNotStartedBody: string;
    /** {n}: the question's number */
    pipQuestionTitle: string;
    /** the same, without a number */
    pipQuestionOpen: string;
    pipQuestionBody: string;
    /** "0:25 left"; {t} */
    pipTimeLeft: string;
    pipEndedTitle: string;
    pipExpand: string;
    pipClose: string;
    /** the drag handle, read out */
    pipMove: string;
    /** the PiP region, read out */
    pipRegion: string;
}
/**
 * Controls the RTS doc does not have yet (runtime spec §5). All off by default; a host turns one on once the
 * backend ships it. FakeRtsConnection supports each.
 */
interface LiPlayFeatures {
    /** B7: UPDATE_TIMER → TIMER_UPDATED, so the timer changes while answers are open */
    updateTimer: boolean;
    /** B12: HIDE_RESULTS → RESULTS_HIDDEN, so Show results can be turned off again */
    hideResults: boolean;
    /** B8: ANSWER_RECEIVED and currentPush.respondents, so the panel lists who responded */
    respondents: boolean;
    /** B14: questionIndex in pushes and pushes[] in SESSION_STATE, so completed questions survive a refresh */
    questionProgress: boolean;
}
/** The deck's timer stepper (screens spec D11) */
interface LiPlayTimerConfig {
    defaultSec: number;
    stepSec: number;
    minSec: number;
    maxSec: number;
}
interface LiPlayReconnectConfig {
    /** wait before each attempt; the last value repeats if there are more attempts than delays */
    delaysMs: number[];
    attempts: number;
}
/**
 * How a socket gets into its room. pass: validate first for a single-use pass, then /ws?pass= (RTS protocol §1.1).
 * query: the room key, user and role in the socket URL, /ws?roomKey=&userId=&name=&role=[&view=STAGE] (§1.3).
 */
type LiSocketMode = 'pass' | 'query';
interface LiPlayConfig {
    /** pass (default) or query; see LiSocketMode */
    socketMode: LiSocketMode;
    /**
     * The RTS socket, e.g. wss://portal.<env>/rts/ws. Empty: the page's own host, wss://<location.host>/rts/ws.
     * A join result's socketUrl wins over both.
     */
    socketUrl: string;
    /** the join API, for the host's LI_PLAY_HOST.join; relative like the library's other portal APIs */
    joinPath: string;
    reconnect: LiPlayReconnectConfig;
    /** a request with no _RESULT by then fails with TIMEOUT */
    requestTimeoutMs: number;
    /**
     * An open socket sends PING this often (RTS protocol §5.7); after two beats with nothing from the server it counts
     * as dropped and reconnects. 0: no heartbeat.
     */
    heartbeatMs: number;
    labels: LiPlayLabels;
    features: LiPlayFeatures;
    timer: LiPlayTimerConfig;
    /** the countdown reads "ending soon" under this many seconds */
    endingSoonSec: number;
    /** learner: how often to ask for the run's status (B10) before Join */
    statusPollMs: number;
    /** learner: Join asks for the coordinator's 6-digit code (a host may check it; the validate request never carries it) */
    learnerJoinCode: boolean;
}
/** What a host may provide; anything left out takes the default */
interface LiPlayConfigInput {
    socketMode?: LiSocketMode;
    socketUrl?: string;
    joinPath?: string;
    reconnect?: Partial<LiPlayReconnectConfig>;
    requestTimeoutMs?: number;
    /** 0 turns the heartbeat off */
    heartbeatMs?: number;
    labels?: Partial<LiPlayLabels>;
    /**
     * Looks a label up each time a screen reads it (e.g. the portal's i18n JSON through ngx-translate), so a language
     * loaded after start-up still shows. Nothing (null, undefined, '') falls back to `labels`, then to the default.
     */
    labelSource?: LiLabelSource;
    features?: Partial<LiPlayFeatures>;
    timer?: Partial<LiPlayTimerConfig>;
    endingSoonSec?: number;
    statusPollMs?: number;
    learnerJoinCode?: boolean;
}
declare const LI_PLAY_DEFAULT_LABELS: LiPlayLabels;
/** Every feature off: the client follows the RTS doc as it stands */
declare const LI_PLAY_DEFAULT_FEATURES: LiPlayFeatures;
/** 30 s by default (R7), ± 10 s, 10 s to 10 min (D11) */
declare const LI_PLAY_DEFAULT_TIMER: LiPlayTimerConfig;
declare const LI_PLAY_DEFAULT_ENDING_SOON_SEC = 10;
/** RTS doc §11 / runtime spec §6.3: 1, 2, 4, 8, 16, 30 s, 6 attempts */
declare const LI_PLAY_DEFAULT_RECONNECT: LiPlayReconnectConfig;
declare const LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS = 10000;
/** PING every 15 s: a silent socket counts as dropped after about 30 – 45 s (the server's idle timeout is 50 s) */
declare const LI_PLAY_DEFAULT_HEARTBEAT_MS = 15000;
declare const LI_PLAY_DEFAULT_STATUS_POLL_MS = 10000;
declare const LI_PLAY_DEFAULT_CONFIG: LiPlayConfig;
/** A host's label lookup (LiPlayConfigInput.labelSource) */
type LiLabelSource = (key: keyof LiPlayLabels) => string | null | undefined;
/**
 * The labels: the defaults with the host's on top. With a label source, each label is a getter that asks the source
 * first, so the screens show the host's current text without the library knowing where it comes from.
 */
declare function resolveLiPlayLabels(given?: Partial<LiPlayLabels> | null, source?: LiLabelSource | null): LiPlayLabels;
/** The defaults with the host's values on top */
declare function resolveLiPlayConfig(input?: LiPlayConfigInput | null): LiPlayConfig;
/** Optional. A host provides it to point the socket elsewhere, change the retry policy or localize labels. */
declare const LIVE_INTERACTION_PLAY_CONFIG: InjectionToken<LiPlayConfigInput>;
/**
 * The host's data source (screens spec §4.2). Each portal provides one, so the library makes no portal calls.
 * The status lookup is added with the screen that needs it. getReport, getRespondents and downloadReport are optional,
 * so a host without them still compiles: Reports then says it is not available yet, Who responded is hidden, and so
 * is the Download report menu. services/li-report-api has the Reports APIs' paths, bodies and readers for a host.
 */
interface LiPlayHost {
    /** the form with its questions; the coordinator needs it before launch */
    getQuestionGroup(programId: string, groupId: string): Observable<LiQuestionGroupDetail>;
    /** the join code for this batch session's form (B1) */
    getRtsCode(ctx: LiContext): Observable<string>;
    /**
     * A single-use pass (pass mode: RTS protocol §1.1 validate); called before every connect and reconnect. options
     * says who is joining (the screen's role and view), so the host can send validate's action (LAUNCH for the
     * coordinator's deck, JOIN otherwise) and view.
     */
    join(rtsCode: string, options?: LiJoinOptions): Observable<RtsJoinResult>;
    /** the QR image for the code (B23) */
    getQrImageUrl(rtsCode: string): Observable<string>;
    /** the finished run's results, question by question (B16); roomId names the run when the page knows it */
    getReport?(ctx: LiContext, roomId?: string): Observable<LiReport>;
    /**
     * who responded to a question (B8): with optionId, the people who chose that option; without it, everyone who
     * responded (word cloud, open-ended)
     */
    getRespondents?(ctx: LiContext, questionIndex: number, optionId?: string): Observable<LiPerson[]>;
    /**
     * downloads one CSV report of the ended run (the browser saves the file): RESPONDENTS or QUESTION_RESULTS.
     * Completes once the file is handed to the browser; errors with the refusal (see liReportRefusal).
     */
    downloadReport?(ctx: LiContext, type: LiReportDownloadType): Observable<void>;
}
declare const LI_PLAY_HOST: InjectionToken<LiPlayHost>;
/** who is asking for a join pass: the screen's role and view */
interface LiJoinOptions {
    role?: LiRole;
    view?: 'DECK' | 'STAGE';
    /** a learner's JOIN: the 6-digit code typed, if any; for the host only, never put in the validate request */
    rtsCode?: string;
}
/** validate's action for a screen (protocol §1.1): LAUNCH for the coordinator's deck, JOIN for the stage and learners */
declare function liValidateAction(options?: LiJoinOptions | null): 'LAUNCH' | 'JOIN';
interface LiRtsConnectionDeps {
    /** the socket only asks for join passes, so the learner's host fits too */
    host: Pick<LiPlayHost, 'join'>;
    config: LiPlayConfig;
    /** the screen's role (query mode puts it in the socket URL): COORDINATOR for the deck and stage, PARTICIPANT for learners */
    role?: LiRole;
    /** STAGE for the read-only stage view */
    view?: 'DECK' | 'STAGE';
    /** the signed-in user, read at each connect (query mode puts userId and name in the socket URL) */
    user?: () => {
        userId: string;
        name?: string;
    } | null;
}
/** Makes the connection a container owns. One call per container instance. */
type LiRtsConnectionFactory = (deps: LiRtsConnectionDeps) => RtsConnection;
/**
 * Optional. Swaps the real socket (the default, RtsSocketConnection) for another connection, e.g.
 * `{ provide: LI_RTS_CONNECTION_FACTORY, useValue: () => new FakeRtsConnection({ autoJoin: {} }) }`.
 */
declare const LI_RTS_CONNECTION_FACTORY: InjectionToken<LiRtsConnectionFactory>;

type LiPlayHeaderLabels = Pick<LiPlayLabels, 'back' | 'coordinatorView' | 'stageView' | 'questions' | 'question' | 'createdOn'>;
/**
 * The page header (screens spec §2.1): back arrow and form title, "14 Questions · Created On Nov 09, 2024", and the
 * Coordinator | Stage View switch. Clicking the other side emits viewChange; the host opens that view.
 */
declare class LiPlayHeaderComponent {
    title: string;
    questionCount: number | null;
    /** ISO date-time */
    createdOn: string | null;
    view: LiPlayView;
    showBack: boolean;
    /** the Coordinator | Stage View switch; the hosts turn it off once the session has ended */
    showViewSwitch: boolean;
    labels: LiPlayHeaderLabels;
    back: EventEmitter<void>;
    viewChange: EventEmitter<LiPlayView>;
    get questionsText(): string;
    /** createdOn as epoch ms; null when missing or not a date, so the created part is left out */
    get createdAt(): number | null;
    select(view: LiPlayView): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiPlayHeaderComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiPlayHeaderComponent, "sb-uic-li-play-header", never, { "title": { "alias": "title"; "required": false; }; "questionCount": { "alias": "questionCount"; "required": false; }; "createdOn": { "alias": "createdOn"; "required": false; }; "view": { "alias": "view"; "required": false; }; "showBack": { "alias": "showBack"; "required": false; }; "showViewSwitch": { "alias": "showViewSwitch"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; }, { "back": "back"; "viewChange": "viewChange"; }, never, never, false, never>;
}

/**
 * 'present': the coordinator's deck and the stage; 'answer' / 'review': the learner (its answer input comes with the
 * learner container).
 */
type LiQuestionCardMode = 'present' | 'answer' | 'review';
/**
 * One question (screens spec §3.3): the Q badge, a meta line ("Single choice · 34 answered · 30s timer"), a slot on
 * the right for the countdown ([liCardAside]), the question's rich text (sanitized) and, below it, the projected
 * results or answer area. The text fades in when the question changes.
 */
declare class LiQuestionCardComponent {
    question: LiPlayQuestion | null;
    mode: LiQuestionCardMode;
    /** 0-based; the question's own index when null */
    index: number | null;
    meta: string;
    /** projector sizes (stage) */
    large: boolean;
    get badge(): string;
    /** a list of one, keyed by the question, so the text is re-created (and fades in) when the question changes */
    get shown(): LiPlayQuestion[];
    trackByQuestion(_index: number, question: LiPlayQuestion): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiQuestionCardComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiQuestionCardComponent, "sb-uic-li-question-card", never, { "question": { "alias": "question"; "required": false; }; "mode": { "alias": "mode"; "required": false; }; "index": { "alias": "index"; "required": false; }; "meta": { "alias": "meta"; "required": false; }; "large": { "alias": "large"; "required": false; }; }, {}, never, ["[liCardAside]", "*"], false, never>;
}

/** leader: the most chosen (live); other: the rest (live); correct / muted: after reveal; report: a report bar */
type LiBarTone = 'leader' | 'other' | 'correct' | 'muted' | 'report' | 'empty';
interface LiBarRow {
    id: string;
    /** rich text, shown sanitized */
    text: string;
    /** an image option */
    imageUrl?: string | null;
    count: number;
    /** 0–100, whole */
    percent: number;
    tone: LiBarTone;
    correct: boolean;
    /** the viewer's own choice (learner) */
    mine: boolean;
}
/** the whole percentage of total, 0 without a total */
declare function liPercent(count: number, total: number): number;
/**
 * The bars' rows: percentages of the total (respondents; the sum of the counts without one), the leading option(s)
 * on a live chart, green / grey after reveal, purple / green on a report.
 */
declare function liBarRows(options: LiOption[], counts: number[], total: number | null, correctIds: string[], revealed: boolean, variant: 'live' | 'report', highlightId?: string | null): LiBarRow[];
/**
 * One bar per option (screens spec §3.3, §3.5): label, "41% (14)", and a bar that eases to its new width. Live: the
 * leader dark blue, the rest light blue; after reveal the correct option green, the others grey. Report: purple,
 * the correct option green with ✓. More than six options scroll.
 */
declare class LiOptionBarsComponent implements OnChanges {
    options: LiOption[];
    /** lined up with options */
    counts: number[];
    /** respondents; percentages are of this */
    total: number | null;
    correctIds: string[];
    revealed: boolean;
    variant: 'live' | 'report';
    /** the viewer's own choice */
    highlightId: string | null;
    /** read out for the correct option */
    correctLabel: string;
    /** an image-only option's alt; {n} is its number */
    optionImageLabel: string;
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text: string, index: number): string;
    rows: LiBarRow[];
    /** prefixes the label ids the bars' progressbars are named by */
    readonly uid: string;
    ngOnChanges(): void;
    trackById(_index: number, row: LiBarRow): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiOptionBarsComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiOptionBarsComponent, "sb-uic-li-option-bars", never, { "options": { "alias": "options"; "required": false; }; "counts": { "alias": "counts"; "required": false; }; "total": { "alias": "total"; "required": false; }; "correctIds": { "alias": "correctIds"; "required": false; }; "revealed": { "alias": "revealed"; "required": false; }; "variant": { "alias": "variant"; "required": false; }; "highlightId": { "alias": "highlightId"; "required": false; }; "correctLabel": { "alias": "correctLabel"; "required": false; }; "optionImageLabel": { "alias": "optionImageLabel"; "required": false; }; }, {}, never, never, false, never>;
}

interface LiCloudWord {
    word: string;
    count: number;
    /** px */
    size: number;
    /** 0 … LI_WORD_COLOURS − 1: a colour of the palette (li-cloud-word--c0 … c9) */
    colour: number;
}
/** How many word colours the palette has (word-1 … word-10 in the play tokens) */
declare const LI_WORD_COLOURS = 10;
/** A random-looking colour from the word itself: where a word starts looking for its colour */
declare function liWordColour(word: string): number;
/**
 * Gives each shown word that has none yet a colour: its own (liWordColour), or, when a shown word already has
 * that one, the next colour no shown word has. Colours repeat only past LI_WORD_COLOURS words. A word keeps its
 * colour for as long as `colours` lives, so it does not change as answers arrive.
 */
declare function liAssignWordColours(shown: string[], colours: Map<string, number>): void;
/**
 * The word-cloud layout (screens spec §3.5), with no library: the top `max` words by count, sized
 * min + (max − min) · log(count) / log(maxCount), placed heaviest in the middle and alternating outwards, so the
 * layout follows the counts alone and does not jump.
 */
declare function liWordCloudLayout(words: [string, number][] | null | undefined, max?: number, minSize?: number, maxSize?: number, colours?: Map<string, number>): LiCloudWord[];
/**
 * Words sized by count (screens spec §3.3, §3.5). New words fade and scale in; changed sizes ease. Words are shown
 * as text (Devanagari through the font fallback), never upper-cased.
 */
declare class LiWordCloudComponent implements OnChanges {
    words: [string, number][] | null;
    max: number;
    /** px */
    minSize: number;
    maxSize: number;
    /** shown when there are no words yet */
    emptyLabel: string | null;
    cloud: LiCloudWord[];
    /** word → colour, kept while this cloud is shown so a word does not change colour as answers arrive */
    private readonly colours;
    ngOnChanges(): void;
    trackByWord(_index: number, item: LiCloudWord): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiWordCloudComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiWordCloudComponent, "sb-uic-li-word-cloud", never, { "words": { "alias": "words"; "required": false; }; "max": { "alias": "max"; "required": false; }; "minSize": { "alias": "minSize"; "required": false; }; "maxSize": { "alias": "maxSize"; "required": false; }; "emptyLabel": { "alias": "emptyLabel"; "required": false; }; }, {}, never, never, false, never>;
}

interface LiTextAnswerCard extends LiTextAnswerItem {
    /** stable while newer answers are added at the top */
    key: string;
}
/**
 * Open-ended answers as cards (screens spec §3.3): the text, and the name and time when names are shown. Newest
 * first; a new card slides in. Every field is shown as text, never as HTML (runtime spec §6.8).
 */
declare class LiTextAnswersComponent implements OnChanges {
    /** newest first */
    items: LiTextAnswerItem[] | null;
    /** false on the stage and in reports: no names (R3) */
    showNames: boolean;
    /** 1 to 3 */
    columns: number;
    emptyLabel: string | null;
    /** in place of the name when names are hidden, e.g. "Anonymous"; nothing when null */
    anonymousLabel: string | null;
    /** at most this many cards until View more; every card when null */
    limit: number | null;
    viewMoreLabel: string | null;
    viewLessLabel: string | null;
    cards: LiTextAnswerCard[];
    /** View more was pressed */
    expanded: boolean;
    /** the limit as a whole number, or null for none */
    get max(): number | null;
    /** more cards than the limit */
    get hasMore(): boolean;
    get shown(): LiTextAnswerCard[];
    toggleMore(): void;
    get columnCount(): number;
    ngOnChanges(): void;
    who(card: LiTextAnswerCard): string | null;
    trackByKey(_index: number, card: LiTextAnswerCard): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiTextAnswersComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiTextAnswersComponent, "sb-uic-li-text-answers", never, { "items": { "alias": "items"; "required": false; }; "showNames": { "alias": "showNames"; "required": false; }; "columns": { "alias": "columns"; "required": false; }; "emptyLabel": { "alias": "emptyLabel"; "required": false; }; "anonymousLabel": { "alias": "anonymousLabel"; "required": false; }; "limit": { "alias": "limit"; "required": false; }; "viewMoreLabel": { "alias": "viewMoreLabel"; "required": false; }; "viewLessLabel": { "alias": "viewLessLabel"; "required": false; }; }, {}, never, never, false, never>;
}

/**
 * The results visual for a question's type (screens spec §3.3): option bars for single / multiple choice, the word
 * cloud, or the open-ended answer cards.
 */
declare class LiResultsComponent {
    question: LiPlayQuestion | null;
    results: LiResults | null;
    /** respondents; the bars' percentages are of this (results.total without it) */
    total: number | null;
    revealed: boolean;
    /** the answer key to colour once revealed (live) or always (report); the question's own when null */
    correctIds: string[] | null;
    variant: 'live' | 'report';
    /** open-ended answers, newest first */
    textItems: LiTextAnswerItem[] | null;
    showNames: boolean;
    columns: number;
    highlightId: string | null;
    emptyLabel: string | null;
    anonymousLabel: string | null;
    /** open-ended: cards shown before View more; all when null */
    textLimit: number | null;
    viewMoreLabel: string | null;
    viewLessLabel: string | null;
    correctLabel: string;
    get kind(): 'bars' | 'cloud' | 'text' | null;
    get counts(): number[];
    get barTotal(): number | null;
    get key(): string[];
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiResultsComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiResultsComponent, "sb-uic-li-results", never, { "question": { "alias": "question"; "required": false; }; "results": { "alias": "results"; "required": false; }; "total": { "alias": "total"; "required": false; }; "revealed": { "alias": "revealed"; "required": false; }; "correctIds": { "alias": "correctIds"; "required": false; }; "variant": { "alias": "variant"; "required": false; }; "textItems": { "alias": "textItems"; "required": false; }; "showNames": { "alias": "showNames"; "required": false; }; "columns": { "alias": "columns"; "required": false; }; "highlightId": { "alias": "highlightId"; "required": false; }; "emptyLabel": { "alias": "emptyLabel"; "required": false; }; "anonymousLabel": { "alias": "anonymousLabel"; "required": false; }; "textLimit": { "alias": "textLimit"; "required": false; }; "viewMoreLabel": { "alias": "viewMoreLabel"; "required": false; }; "viewLessLabel": { "alias": "viewLessLabel"; "required": false; }; "correctLabel": { "alias": "correctLabel"; "required": false; }; }, {}, never, never, false, never>;
}

type LiCountdownState = 'running' | 'ending-soon' | 'closed' | 'no-limit';
/**
 * The question timer (screens spec §3.3): "0:30" counting down to endsAt on the server's clock. Under
 * endingSoonSec it pulses (and says "Ending soon" when given a label); closed answers show it stopped; no endsAt
 * means no time limit.
 */
declare class LiCountdownComponent implements OnChanges, OnDestroy {
    private readonly cdr;
    private readonly zone;
    /** epoch ms or ISO, server time; null: no time limit */
    endsAt: number | string | null | undefined;
    /** server time − device time, ms (LiClock.offsetMs) */
    clockOffset: number;
    /** answers are closed: the countdown stops */
    closed: boolean;
    endingSoonSec: number;
    noLimitLabel: string;
    /** shown while ending soon (the learner); none when null */
    endingSoonLabel: string | null;
    state: LiCountdownState;
    text: string;
    private timer;
    constructor(cdr: ChangeDetectorRef, zone: NgZone);
    ngOnChanges(): void;
    ngOnDestroy(): void;
    /** ms left on the server's clock; null without a limit */
    remaining(): number | null;
    private update;
    /** ticks only while it runs; a stopped one keeps the time it stopped at */
    private schedule;
    private stop;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiCountdownComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiCountdownComponent, "sb-uic-li-countdown", never, { "endsAt": { "alias": "endsAt"; "required": false; }; "clockOffset": { "alias": "clockOffset"; "required": false; }; "closed": { "alias": "closed"; "required": false; }; "endingSoonSec": { "alias": "endingSoonSec"; "required": false; }; "noLimitLabel": { "alias": "noLimitLabel"; "required": false; }; "endingSoonLabel": { "alias": "endingSoonLabel"; "required": false; }; }, {}, never, never, false, never>;
}

interface LiTimerControlLabels {
    timer: string;
    timerInfo: string;
    timerUnit: string;
    timerDecrease: string;
    timerIncrease: string;
}
/**
 * The deck's timer setting (screens spec §2.3): a toggle (off: no time limit) and, when on, "− ⏱ 30 sec +" that
 * steps by `step` within min and max. It only emits; the container decides what a change sends.
 */
declare class LiTimerControlComponent {
    enabled: boolean;
    seconds: number;
    step: number;
    min: number;
    max: number;
    disabled: boolean;
    labels: LiTimerControlLabels;
    enabledChange: EventEmitter<boolean>;
    secondsChange: EventEmitter<number>;
    get canDecrease(): boolean;
    get canIncrease(): boolean;
    toggle(): void;
    /** one step down (−1) or up (+1), kept within min and max */
    change(direction: 1 | -1): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiTimerControlComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiTimerControlComponent, "sb-uic-li-timer-control", never, { "enabled": { "alias": "enabled"; "required": false; }; "seconds": { "alias": "seconds"; "required": false; }; "step": { "alias": "step"; "required": false; }; "min": { "alias": "min"; "required": false; }; "max": { "alias": "max"; "required": false; }; "disabled": { "alias": "disabled"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; }, { "enabledChange": "enabledChange"; "secondsChange": "secondsChange"; }, never, never, false, never>;
}

/** Everything the live results card shows; the coordinator and the stage build it from the store */
interface LiLiveResultsCardState {
    /** null: nothing to show yet */
    question: LiPlayQuestion | null;
    /** "N responded" */
    responded: number;
    status: {
        kind: LiStatusPillKind;
        label: string;
    } | null;
    /** "Single choice · 34 answered · 30s timer" */
    meta: string;
    /** the countdown shows for the live question */
    showCountdown: boolean;
    endsAt: number | string | null;
    clockOffset: number;
    /** answers are closed: the countdown stops */
    closed: boolean;
    /** the countdown reads ending soon under this many seconds */
    endingSoonSec: number;
    results: LiResults | null;
    revealed: boolean;
    /** the answer key, lined up with the question's option ids */
    correctIds: string[];
    /** open-ended answers, newest first */
    textItems: LiTextAnswerItem[];
    /** false on the stage (R3) */
    showNames: boolean;
    /** learners connected */
    joined: number;
    /** the footer's right side reads Results closed */
    resultsClosed: boolean;
}
interface LiLiveResultsCardLabels {
    liveResults: string;
    liveResultsHint: string;
    responded: string;
    learnersJoined: string;
    responsesReceived: string;
    resultsClosed: string;
    noTimeLimit: string;
    endingSoon: string;
    noResponses: string;
    anonymous: string;
    noQuestions: string;
}
/**
 * The live results card (screens spec §2.3): the header ("Live results", "● N responded", the hint, a status pill),
 * the question card with its countdown and results, and the footer ("N learners joined · N responses received",
 * Results closed). The coordinator's deck and the stage (full width) show it.
 */
declare class LiLiveResultsCardComponent {
    state: LiLiveResultsCardState | null;
    labels: LiLiveResultsCardLabels;
    /** the line under the title (coordinator only) */
    showHint: boolean;
    /** projector sizes */
    large: boolean;
    get footer(): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiLiveResultsCardComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiLiveResultsCardComponent, "sb-uic-li-live-results-card", never, { "state": { "alias": "state"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; "showHint": { "alias": "showHint"; "required": false; }; "large": { "alias": "large"; "required": false; }; }, {}, never, never, false, never>;
}

interface LiQuestionListLabels {
    /** an image-only option's alt; {n} is its number */
    optionImageAlt?: string;
    typeSingle: string;
    typeMulti: string;
    typeText: string;
    typeWordCloud: string;
    currentlyShowing: string;
    completed: string;
    showOptions: string;
    hideOptions: string;
    textAnswerHint: string;
    wordCloudHint: string;
}
/** "Single choice", "Multiple choice", "Open-ended", "Word cloud" */
declare function liQuestionTypeLabel(question: Pick<LiPlayQuestion, 'type'> | null | undefined, labels: Pick<LiQuestionListLabels, 'typeSingle' | 'typeMulti' | 'typeText' | 'typeWordCloud'>): string;
/**
 * "Questions learners will see" (screens spec §2.3): one row per question with a chevron, the Q badge (filled for
 * the cursor), the type and the question text (clamped), and a Completed / Currently Showing chip. Clicking a row
 * selects it; the chevron opens its options read-only. The answer key is not shown, as the tab may be shared.
 */
declare class LiQuestionListComponent implements OnChanges {
    questions: LiPlayQuestion[];
    /** the selected question's index */
    cursor: number | null;
    /** by question index */
    statuses: LiQuestionRunStatus[];
    expandable: boolean;
    labels: LiQuestionListLabels;
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text: string, index: number): string;
    /** a question index was clicked */
    questionSelect: EventEmitter<number>;
    readonly expanded: Set<number>;
    ngOnChanges(changes: SimpleChanges): void;
    typeLabel(question: LiPlayQuestion): string;
    statusOf(index: number): LiQuestionRunStatus;
    chipLabel(status: LiQuestionRunStatus): string;
    isExpanded(index: number): boolean;
    toggle(index: number, event?: Event): void;
    pick(index: number): void;
    trackByIndex(_index: number, question: LiPlayQuestion): number;
    trackByOption(_index: number, option: {
        id: string;
    }): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiQuestionListComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiQuestionListComponent, "sb-uic-li-question-list", never, { "questions": { "alias": "questions"; "required": false; }; "cursor": { "alias": "cursor"; "required": false; }; "statuses": { "alias": "statuses"; "required": false; }; "expandable": { "alias": "expandable"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; }, { "questionSelect": "questionSelect"; }, never, never, false, never>;
}

/** Loads who responded to a question: with optionId, who chose that option; without it, everyone (B8) */
type LiRespondentsLoader = (questionIndex: number, optionId?: string) => Observable<LiPerson[]>;
/** What a report card did, for the container's telemetry */
interface LiReportAction {
    /** open / close: Who responded; option: an answer was tapped; retry: respondents loaded again after an error */
    action: 'open' | 'close' | 'option' | 'retry';
    /** 0-based */
    questionIndex: number;
    /** the tapped option (option), or the option whose respondents are retried */
    optionId?: string;
}
/** One request's state in the respondents panel */
interface LiRespondentsState {
    status: 'loading' | 'ready' | 'error';
    people: LiPerson[];
}
/** An option in the respondents panel's left column */
interface LiReportOptionRow {
    id: string;
    /** rich text, shown sanitized */
    text: string;
    /** an image option */
    imageUrl?: string | null;
    count: number;
    correct: boolean;
}
/** how many responded, 0 when the report does not say or the question did not run */
declare function liReportTotal(report: LiReportQuestion | null | undefined): number;
/**
 * "N% correct" for a graded question: the report's correctCount over the responses; for a graded single choice
 * without it, the correct option's count over the responses. null when it is not known (poll, word cloud,
 * open-ended, multiple choice without correctCount, no responses).
 */
declare function liReportPercentCorrect(question: LiPlayQuestion | null | undefined, report: LiReportQuestion | null | undefined): number | null;
/** "Single choice · graded", "Multiple choice · graded", "Single choice · poll", "Word cloud", "Open-ended" */
declare function liReportTypeLine(question: LiPlayQuestion | null | undefined, labels: LiPlayLabels): string;
/**
 * One question of the report (screens spec §2.5, frames 13–14): purple number badge, the question, its type line,
 * "N responses" and "N% correct", the results (purple / green bars, word cloud, open-ended answer cards with
 * the learner's name, six until View more) and the coordinator-only "Who responded" drill-down (not for open-ended). Respondents load on demand through respondentsLoader, once per
 * question and option; each request has its own loading, empty and error (Retry) state. Without a loader, or with
 * no responses, the toggle is hidden.
 */
declare class LiReportQuestionComponent implements OnChanges, OnDestroy {
    question: LiPlayQuestion | null;
    /** null: the question did not run, so it has no responses */
    report: LiReportQuestion | null;
    respondentsLoader: LiRespondentsLoader | null;
    labels: LiPlayLabels;
    reportAction: EventEmitter<LiReportAction>;
    /** the Who responded panel is open */
    readonly open: _angular_core.WritableSignal<boolean>;
    /** the selected option in the panel; null for everyone (word cloud, open-ended) */
    readonly selected: _angular_core.WritableSignal<string>;
    private readonly cache;
    /** the people for the panel's selection, as far as they have loaded */
    readonly current: _angular_core.Signal<LiRespondentsState>;
    readonly uid: string;
    total: number;
    results: LiResults | null;
    textItems: LiTextAnswerItem[];
    typeLine: string;
    typeIcon: string;
    responsesText: string;
    /** "80% correct", or null */
    correctText: string | null;
    optionRows: LiReportOptionRow[];
    private readonly subs;
    get isChoice(): boolean;
    /** open-ended: each card carries its learner's name, so there is no Who responded */
    get isText(): boolean;
    get number(): number;
    ngOnChanges(): void;
    ngOnDestroy(): void;
    /** Who responded / Hide respondents (only with responses, never open-ended); the panel opens on the first option */
    toggle(): void;
    /** an answer was tapped: its people show, loaded once */
    selectOption(optionId: string): void;
    /** Retry after the selection's respondents failed to load */
    retry(): void;
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text: string, index: number): string;
    trackByOption(_index: number, row: LiReportOptionRow): string;
    trackByUser(index: number, person: LiPerson): string;
    /** loads the selection's people unless they are loaded, loading or failed (a failure waits for Retry) */
    private ensure;
    private load;
    private setState;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiReportQuestionComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiReportQuestionComponent, "sb-uic-li-report-question", never, { "question": { "alias": "question"; "required": false; }; "report": { "alias": "report"; "required": false; }; "respondentsLoader": { "alias": "respondentsLoader"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; }, { "reportAction": "reportAction"; }, never, never, false, never>;
}

/** the namespace of the icons below: `<mat-icon svgIcon="li:timer">` */
declare const LI_ICON_NAMESPACE = "li";
/**
 * The Material icons of the learner's Live Interaction screens (learner Figma), as SVG: Material Icons outlined
 * (@material-design-icons/svg), Material Symbols Rounded (@material-symbols/svg-400), both Apache 2.0, and the Figma's
 * own export where the design has one. They ship with the library because the portals load an old
 * Material Icons font (material-icons 0.3.1) that lacks several of them (emoji_events, co_present, pending_actions,
 * wifi_off, logout) and has no outlined style.
 */
declare const LI_ICONS: {
    [name: string]: string;
};
/**
 * an icon's whole SVG document, in the text colour. An entry is the paths of a 24 x 24 icon, or a whole `<svg>` with
 * its own viewBox (icons exported from Figma or Material Symbols).
 */
declare function liIconSvg(name: string): string;
/**
 * Registers LI_ICONS with MatIconRegistry once per app. A screen that uses `li:` icons injects it; the SVGs are this
 * file's constants, never user input, so they are marked trusted.
 */
declare class LiIcons {
    constructor(registry: MatIconRegistry, sanitizer: DomSanitizer);
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiIcons, never>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiIcons>;
}

/** What the Reports tab shows */
type LiReportsView = 'waiting' | 'live' | 'unavailable' | 'loading' | 'error' | 'report';
/**
 * The Reports tab (screens spec §2.5). The server decides whether a run has ended (the store's status can lag, as
 * on a fresh page load), so the report loads whenever the tab opens outside a live run, and the view follows the
 * load: while live, a pointer to the Question Deck; then loading, the report, or its error; a load refused as
 * "not ended yet" (notEnded) shows the empty state. With nothing loaded: ENDED offers Retry, any other status the
 * empty state. Without a report API: "not available" once ENDED, else the empty state.
 */
declare function liReportsView(status: LiRunStatus | null | undefined, available: boolean, loading: boolean, error: boolean, report: LiReport | null | undefined, notEnded?: boolean): LiReportsView;
/**
 * The Reports tab body (screens spec §2.5): "QUESTION BY QUESTION" and one sb-uic-li-report-question per form
 * question, in form order; a question the report lacks shows 0 responses. The coordinator owns the loading and
 * passes its state in; this piece only shows it.
 */
declare class LiReportsComponent implements OnChanges {
    status: LiRunStatus | null;
    /** the host can load a report (LI_PLAY_HOST.getReport) */
    available: boolean;
    loading: boolean;
    error: boolean;
    report: LiReport | null;
    /** the form's questions, in form order */
    questions: LiPlayQuestion[];
    /** null: Who responded is hidden */
    respondentsLoader: LiRespondentsLoader | null;
    labels: LiPlayLabels;
    /** the load error's own text (a refusal such as "too many requests"); null: labels.reportsFailed */
    errorText: string | null;
    /** the last load was refused because the run has not ended: shows the empty state, not an error */
    notEnded: boolean;
    /** why the last download (the tab row's Download report) failed; null: it did not */
    downloadError: string | null;
    /** Retry after "Couldn't load the report" */
    retry: EventEmitter<void>;
    /** the Question Deck link while the run is live */
    openDeck: EventEmitter<void>;
    /** a card's drill-down action, for telemetry */
    reportAction: EventEmitter<LiReportAction>;
    view: LiReportsView;
    /** "Live now: see {deck}" around its link */
    liveHint: {
        before: string;
        after: string;
    };
    private byIndex;
    constructor(_icons: LiIcons);
    ngOnChanges(): void;
    /** the report's numbers for a form question; null when it did not run */
    reportFor(index: number): LiReportQuestion | null;
    trackByIndex(_index: number, question: LiPlayQuestion): number;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiReportsComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiReportsComponent, "sb-uic-li-reports", never, { "status": { "alias": "status"; "required": false; }; "available": { "alias": "available"; "required": false; }; "loading": { "alias": "loading"; "required": false; }; "error": { "alias": "error"; "required": false; }; "report": { "alias": "report"; "required": false; }; "questions": { "alias": "questions"; "required": false; }; "respondentsLoader": { "alias": "respondentsLoader"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; "errorText": { "alias": "errorText"; "required": false; }; "notEnded": { "alias": "notEnded"; "required": false; }; "downloadError": { "alias": "downloadError"; "required": false; }; }, { "retry": "retry"; "openDeck": "openDeck"; "reportAction": "reportAction"; }, never, never, false, never>;
}

/**
 * "Download report": a button that opens a menu of the two CSV reports (Respondents, Question results); picking
 * one emits its type. The coordinator shows it in the tab row while Reports is open and does the download.
 */
declare class LiReportDownloadComponent implements OnChanges {
    private readonly host;
    private readonly cdr;
    labels: LiPlayLabels;
    /** the report being downloaded; the button waits meanwhile */
    downloading: LiReportDownloadType | null;
    /** no download now (the run is live) */
    disabled: boolean;
    /** a menu option */
    download: EventEmitter<LiReportDownloadType>;
    /** the menu is open */
    menuOpen: boolean;
    readonly downloadTypes: LiReportDownloadType[];
    constructor(host: ElementRef<HTMLElement>, cdr: ChangeDetectorRef, _icons: LiIcons);
    ngOnChanges(): void;
    /** an option's label */
    downloadLabel(type: LiReportDownloadType): string;
    toggleMenu(): void;
    pick(type: LiReportDownloadType): void;
    /** arrows move between the options; Escape closes the menu and gives the focus back to its button */
    onMenuKey(event: KeyboardEvent): void;
    onDocumentClick(event: Event): void;
    onEscape(): void;
    private closeMenu;
    private menuItems;
    private focusItem;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiReportDownloadComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiReportDownloadComponent, "sb-uic-li-report-download", never, { "labels": { "alias": "labels"; "required": false; }; "downloading": { "alias": "downloading"; "required": false; }; "disabled": { "alias": "disabled"; "required": false; }; }, { "download": "download"; }, never, never, false, never>;
}

/**
 * What the learner's stage shows (§3.3). One value at a time; the PAUSED banner is separate (it shows over a
 * question). 'idle': nothing opened; 'connecting': the status lookup or the first connect is under way.
 */
type LiLearnerScreen = 'idle' | 'connecting' | 'not-started' | 'started' | 'waiting' | 'question' | 'recorded' | 'results' | 'revealed' | 'times-up' | 'ended' | 'reconnecting' | 'lost' | 'not-enrolled' | 'full';
/** The PiP's body (§3.4, states 1–7) plus the 5-second "Session ended" */
type LiPipView = 'generic' | 'not-started' | 'question' | 'answered' | 'times-up' | 'reconnecting' | 'lost' | 'ended';
/** The learner's answer to the live question. Only the field of the question's type is set. */
interface LiAnswerValue {
    /** SINGLE (one) / MULTI (one or more): option ids as the push gives them */
    choice?: string[];
    /** WORD_CLOUD: one word, no spaces */
    words?: string[];
    /** TEXT */
    text?: string;
}
/** SENDING until SUBMIT_ANSWER_RESULT; then RECORDED, or NOT_RECORDED with the server's reason */
type LiSubmissionStatus = 'SENDING' | 'RECORDED' | 'NOT_RECORDED';
/** This learner's answer to one push, kept by LiLearnerSession (so it survives a reconnect without B11) */
interface LiSubmission {
    pushId: string;
    status: LiSubmissionStatus;
    /** NOT_RECORDED: ALREADY_ANSWERED, ANSWERS_STOPPED, PAUSED, NOT_CURRENT_QUESTION, TIMEOUT, … */
    reason?: string;
    answer: LiAnswerValue;
}
/** Why the learner could not get in, beyond what the socket reports */
type LiJoinProblem = 'NOT_ENROLLED' | 'UNREACHABLE';
/** a Join refused for its code: a wrong code (400 RTS_INVALID_CODE), or too many tries (429) */
type LiJoinCodeProblem = 'INVALID_CODE' | 'TOO_MANY' | 'NOT_LIVE';
/** The PiP's Expand: which Live Interaction, and where the host said to return to (e.g. the player URL) */
interface LiExpandRequest {
    context: LiContext;
    /** what the host passed to open(); null when it passed nothing */
    returnTo: any;
}
/** The program card on "Waiting for the session to start" (learner Figma 02): what the host knows of the program */
interface LiProgramInfo {
    /** e.g. "Blended Program" */
    category?: string;
    title?: string;
    /** the session's facilitator */
    facilitator?: string;
}
/**
 * The offline session's day against the server's date: today offers Join, upcoming shows Join greyed out, past shows
 * Session over. Null (no date) leaves Join as it was.
 */
type LiSessionDay = 'today' | 'upcoming' | 'past';
/** What open() did: a new context, the one already open, or refused because another one is joined */
type LiOpenResult = 'opened' | 'same' | 'busy';
/**
 * The learner portal's data source. Only what a learner needs: the join code (B1), the join pass (B2), and the run's
 * status without joining (B10). Without getStatus the stage cannot tell Not started from Started before Join, so it
 * offers Join, and shows Not started after joining if the coordinator has not begun.
 */
interface LiLearnerHost extends Pick<LiPlayHost, 'getRtsCode' | 'join'> {
    getStatus?(ctx: LiContext): Observable<LiRunStatus>;
}
declare const LI_LEARNER_HOST: InjectionToken<LiLearnerHost>;

type LiAnswerInputLabels = Pick<LiPlayLabels, 'answerPickOne' | 'answerPickMany' | 'answerTextPlaceholder' | 'answerCharCount' | 'answerWordPlaceholder' | 'answerWordNoSpaces' | 'answerWordHintOne' | 'answerSubmit' | 'answerSending' | 'answerYours' | 'answerNotCorrect' | 'correctAnswer' | 'optionImageAlt'>;
/** 'answer': the form; 'review': the learner's answer, read-only (recorded, results, revealed) */
type LiAnswerInputMode = 'answer' | 'review';
/** How an option shows in review */
interface LiAnswerOptionView {
    option: LiOption;
    mine: boolean;
    correct: boolean;
    /** mine, and the answer key says otherwise */
    wrong: boolean;
}
/**
 * The learner's answer form (learner spec §3.3, "Question open"): radio buttons for Single choice, checkboxes for
 * Multiple choice, a textarea with a counter for Open-ended, and one field for Word cloud: exactly one word, no
 * spaces (a space shows an error and keeps Submit off). Submit, or Enter in the word field, sends at once. Many
 * options scroll inside a fixed area. In review it shows the learner's answer read-only and, once the
 * answer key is revealed, marks the correct options and a wrong pick.
 *
 * The form resets when the push changes (pushId), so the same question pushed again starts empty.
 */
declare class LiAnswerInputComponent implements OnChanges {
    question: LiPlayQuestion | null;
    /** the push being answered; a new one empties the form */
    pushId: string | null;
    mode: LiAnswerInputMode;
    /** the form is off (paused, closed) */
    disabled: boolean;
    /** the answer is on its way */
    sending: boolean;
    /** review: the learner's answer */
    value: LiAnswerValue | null;
    /** review, after the reveal: the correct option ids */
    correctIds: string[] | null;
    labels: LiAnswerInputLabels;
    /** the button's text instead of answerSubmit, e.g. "Retry submit" or "Waiting for connection…" */
    submitLabel: string | null;
    readonly submitted: EventEmitter<LiAnswerValue>;
    /** unique per instance, for the radio group name and the ids */
    readonly uid: string;
    selected: string[];
    text: string;
    /** Word cloud: the typed word, as typed */
    draft: string;
    private formKey;
    ngOnChanges(changes: SimpleChanges): void;
    get type(): string;
    get isChoice(): boolean;
    get maxChars(): number | null;
    /** under the word field: one word, how long */
    get wordsHint(): string;
    /** Word cloud: the typed answer has a space (or any blank) in it */
    get wordError(): string | null;
    get locked(): boolean;
    /** what Submit would send: the field of the question's type */
    get answer(): LiAnswerValue;
    get canSubmit(): boolean;
    get charCount(): string;
    /** review: each option with whether it was mine, correct, or a wrong pick */
    get optionViews(): LiAnswerOptionView[];
    /** review: the learner's words, or their text */
    get reviewWords(): string[];
    get reviewText(): string;
    isSelected(id: string): boolean;
    pick(id: string): void;
    toggle(id: string): void;
    setText(value: string): void;
    setDraft(value: string): void;
    /** Enter in the word field submits a valid word */
    onDraftKey(event: KeyboardEvent): void;
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text: string, index: number): string;
    submit(): void;
    trackByOption(_index: number, view: LiAnswerOptionView | LiOption): string;
    private keyOf;
    private clear;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiAnswerInputComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiAnswerInputComponent, "sb-uic-li-answer-input", never, { "question": { "alias": "question"; "required": false; }; "pushId": { "alias": "pushId"; "required": false; }; "mode": { "alias": "mode"; "required": false; }; "disabled": { "alias": "disabled"; "required": false; }; "sending": { "alias": "sending"; "required": false; }; "value": { "alias": "value"; "required": false; }; "correctIds": { "alias": "correctIds"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; "submitLabel": { "alias": "submitLabel"; "required": false; }; }, { "submitted": "submitted"; }, never, never, false, never>;
}

type LiLeaveDialogLabels = Pick<LiPlayLabels, 'leaveDialogTitle' | 'leaveDialogBody' | 'leaveDialogLeave' | 'leaveDialogStay' | 'leaveDialogClose'>;
interface LiLeaveDialogData {
    labels?: LiLeaveDialogLabels;
}
/**
 * The learner's "Leave the live session?" (learner spec §3.5): opened from the stage's Leave session, the PiP's ×, and
 * by the host for back / logout while joined. Closes with true for Leave session; Stay in session, × and Escape close
 * with false.
 */
declare class LiLeaveDialogComponent {
    private readonly dialogRef;
    readonly labels: LiLeaveDialogLabels;
    constructor(dialogRef: MatDialogRef<LiLeaveDialogComponent, boolean>, data: LiLeaveDialogData | null);
    close(leave: boolean): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiLeaveDialogComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiLeaveDialogComponent, "sb-uic-li-leave-dialog", never, {}, {}, never, never, false, never>;
}
/** Opens the leave dialog; emits once: true to leave, false to stay (however it was closed) */
declare function liAskToLeave(dialog: MatDialog, labels?: LiLeaveDialogLabels): Observable<boolean>;

type LiPipCardLabels = Pick<LiPlayLabels, 'pipLive' | 'pipNotStarted' | 'pipReconnecting' | 'pipOffline' | 'pipEnded' | 'pipDefaultTitle' | 'pipGenericTitle' | 'pipNotStartedTitle' | 'pipNotStartedBody' | 'pipQuestionTitle' | 'pipQuestionOpen' | 'pipQuestionBody' | 'pipTimeLeft' | 'pipEndedTitle' | 'pipExpand' | 'pipClose' | 'pipMove' | 'pipRegion' | 'learnerRecordedTitle' | 'learnerRecordedBody' | 'learnerTimesUpTitle' | 'learnerTimesUp' | 'learnerTimesUpBody' | 'learnerReconnecting' | 'learnerLostTitle' | 'learnerRejoin'>;
/** where the PiP sits: its top-left corner in the window, px */
interface LiPipPosition {
    x: number;
    y: number;
}
/** the status pill in the header */
type LiPipPill = 'live' | 'not-started' | 'reconnecting' | 'offline' | 'ended';
/** the body's icon in a soft circle */
type LiPipIcon = 'people' | 'hourglass' | 'timer' | 'done' | 'sync' | 'offline' | 'ended';
/** an arrow key moves the PiP this far; with Shift, four times as far */
declare const LI_PIP_KEY_STEP = 16;
/**
 * The PiP (learner spec §3.4, states 1–7): a dark navy header (drag handle, status pill, the form's title, Expand,
 * Close) over a white body (an icon in a soft circle, a title, a line, and Rejoin when the connection is lost). While
 * a question is open an orange bar under the header counts down. Notifier only: nothing can be answered here.
 *
 * Presentational: the container (sb-uic-li-pip) gives it the state and handles expand, close, rejoin and moved. It
 * can be dragged by the handle, or moved with the arrow keys on it; on phone widths it is a full-width bottom bar.
 */
declare class LiPipCardComponent implements OnChanges, OnDestroy {
    private readonly cdr;
    private readonly zone;
    view: LiPipView;
    /** the form's title; "Live session" without one */
    title: string;
    /** 1-based, when the push says which question it is */
    questionNumber: number | null;
    /** the open question's end, server time (epoch ms or ISO); null: no time limit */
    endsAt: number | string | null | undefined;
    /** the question's time limit, for the bar */
    timerSec: number | null | undefined;
    /** server time − device time, ms */
    clockOffset: number;
    /** null: the default corner (bottom right) */
    position: LiPipPosition | null;
    labels: LiPipCardLabels;
    readonly expand: EventEmitter<void>;
    readonly closed: EventEmitter<void>;
    readonly rejoin: EventEmitter<void>;
    readonly moved: EventEmitter<LiPipPosition>;
    /** the card itself (the host has no box: display contents) */
    pip: ElementRef<HTMLElement>;
    /** ms left on the open question; null without a limit */
    remainingMs: number | null;
    /** where it is while being dragged; the input otherwise */
    livePosition: LiPipPosition | null;
    private timer;
    private drag;
    constructor(cdr: ChangeDetectorRef, zone: NgZone);
    ngOnChanges(): void;
    ngOnDestroy(): void;
    get pill(): LiPipPill;
    get pillText(): string;
    get icon(): LiPipIcon;
    get heading(): string;
    get bodyTitle(): string;
    get bodyLine(): string;
    /** 0 to 1: the share of the question's time left, for the bar; null: no bar */
    get progress(): number | null;
    get positioned(): boolean;
    onPointerDown(event: PointerEvent): void;
    onPointerMove(event: PointerEvent): void;
    onPointerUp(event: PointerEvent): void;
    /** the arrow keys move it too (accessibility) */
    onHandleKey(event: KeyboardEvent): void;
    /** inside the window, with a small margin */
    private clamp;
    private updateRemaining;
    private schedule;
    private stopTimer;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiPipCardComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiPipCardComponent, "sb-uic-li-pip-card", never, { "view": { "alias": "view"; "required": false; }; "title": { "alias": "title"; "required": false; }; "questionNumber": { "alias": "questionNumber"; "required": false; }; "endsAt": { "alias": "endsAt"; "required": false; }; "timerSec": { "alias": "timerSec"; "required": false; }; "clockOffset": { "alias": "clockOffset"; "required": false; }; "position": { "alias": "position"; "required": false; }; "labels": { "alias": "labels"; "required": false; }; }, { "expand": "expand"; "closed": "closed"; "rejoin": "rejoin"; "moved": "moved"; }, never, never, false, never>;
}

/** epoch ms from a number or an ISO date-time; null when there is none */
declare function liToMillis(value: number | string | null | undefined): number | null;
/**
 * The server clock (runtime spec §6.4): offset = ts − Date.now() on every frame, so countdowns and "1 min ago"
 * follow the server's time and not the device's.
 */
declare class LiClock {
    offsetMs: number;
    /** from a frame's ts */
    update(ts: number | string | null | undefined): void;
    /** the server's time now */
    now(): number;
    /** ms left until endsAt, never below 0; null when there is no limit */
    remaining(endsAt: number | string | null | undefined, now?: number): number | null;
    /** "just now", "3 min ago", "2 hr ago", "1 d ago"; '' without a time */
    relative(time: number | string | null | undefined, labels: Pick<LiPlayLabels, 'justNow' | 'minutesAgo' | 'hoursAgo' | 'daysAgo'>, now?: number): string;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiClock, never>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiClock>;
}

/** The signed-in user, as the run-time screens show them */
interface LiPlayUser {
    userId: string;
    /** first + last name; else givenName; else userName */
    name: string;
    /** the profile image, when there is one */
    avatarUrl?: string;
}
/** the user from a utils-v2 profile; null without one, or without a userId */
declare function liPlayUserFrom(profile: NsUser.IUserProfile | null | undefined): LiPlayUser | null;
/**
 * The current user, read from utils-v2's root ConfigurationsService.userProfile. Provided by each container.
 * null when there is no profile (or it has no userId), or no ConfigurationsService to read it from.
 */
declare class LiCurrentUser {
    private readonly injector;
    constructor(injector: Injector);
    get(): LiPlayUser | null;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiCurrentUser, never>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiCurrentUser>;
}

/** The channel name for a join code */
declare function liStageChannelName(rtsCode: string): string;
/**
 * BroadcastChannel('li-<rtsCode>') between the coordinator and stage tabs of one browser (screens spec §3.4).
 * View-only commands (SHOW_QR, SHOW_LIVE) that do not belong on the server. Without BroadcastChannel it does
 * nothing, and post() says so.
 */
declare class LiStageChannel implements OnDestroy {
    private channel;
    private rtsCode;
    private readonly messagesSubject;
    /** commands from the other tab */
    readonly messages$: Observable<LiStageMessage>;
    get isOpen(): boolean;
    /** true when the browser has BroadcastChannel */
    open(rtsCode: string): boolean;
    /** false when there is no channel to post on */
    post(type: LiStageMessage['type']): boolean;
    close(): void;
    ngOnDestroy(): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiStageChannel, never>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiStageChannel>;
}

/**
 * What the coordinator's tab remembers of a run across a page refresh. The server's SESSION_STATE is a snapshot of
 * the current question only (protocol §6.1), so without this a refresh forgets the completed questions and that the
 * run was launched.
 */
interface LiRunMemoryEntry {
    /** SESSION_STATE's roomId, so the pushes are kept only for the same room */
    roomId: string | null;
    /** this tab launched (or rejoined) the run and has not left it: a refresh rejoins at once */
    launched: boolean;
    /** the completed questions this tab saw */
    pushes: LiPushSummary[];
}
interface LiRunMemoryStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
/**
 * The run memory in the tab's sessionStorage, by connect key: it outlives a refresh, not the tab. A storage that is
 * missing, full or blocked just remembers nothing.
 */
declare class LiRunMemory {
    private readonly storage;
    constructor(storage?: LiRunMemoryStorage | null);
    read(key: string | null): LiRunMemoryEntry | null;
    write(key: string | null, entry: LiRunMemoryEntry): void;
    clear(key: string | null): void;
}
/** Optional: the coordinator's run memory; without it, the tab's sessionStorage */
declare const LI_RUN_MEMORY: InjectionToken<LiRunMemory>;

declare const LI_PLAY_INITIAL_STATE: LiPlayState;
/** A participant from SESSION_STATE.participants[] or PARTICIPANT_JOINED; null without a userId */
declare function liPersonFrom(raw: any, connectedByDefault?: boolean): LiPerson | null;
/** One RTS event applied to the state (screens spec §4.3). Unknown events leave it as it is. */
declare function liPlayReducer(state: LiPlayState, frame: RtsFrame): LiPlayState;
/**
 * The play state of one container (screens spec §4.3), as signals. The screens read only this. Provided by the
 * container, never at root.
 */
declare class RtsSessionStore implements OnDestroy {
    private readonly clock;
    private readonly stateSignal;
    private readonly errorsSubject;
    private readonly attemptSignal;
    /** the form's question ids in order, when the container has the form (bindQuestionIds) */
    private readonly formIdsSource;
    private sub;
    readonly state: _angular_core.Signal<LiPlayState>;
    /** the reconnect attempt under way (1, 2, …) since the socket dropped; 0 while connected */
    readonly reconnectAttempt: _angular_core.Signal<number>;
    readonly connection: _angular_core.Signal<LiConnectionState>;
    readonly connectionProblem: _angular_core.Signal<_sunbird_cb_live_interaction.LiConnectionProblem>;
    readonly role: _angular_core.Signal<_sunbird_cb_live_interaction.LiRole>;
    readonly status: _angular_core.Signal<LiRunStatus>;
    readonly connected: _angular_core.Signal<number>;
    readonly participants: _angular_core.Signal<LiPerson[]>;
    readonly error: _angular_core.Signal<LiPlayError>;
    /** launched and not ended */
    readonly isRunning: _angular_core.Signal<boolean>;
    /** the live (or last) question, null before the first push */
    readonly push: _angular_core.Signal<LiPush>;
    /** the form's question ids in order (stored ids, else 'Q<n>'); empty without the form */
    readonly formQuestionIds: _angular_core.Signal<string[]>;
    /** the live question's 0-based position in the form, when known */
    readonly pushIndex: _angular_core.Signal<number>;
    readonly pushes: _angular_core.Signal<LiPushSummary[]>;
    readonly answersOpen: _angular_core.Signal<boolean>;
    readonly results: _angular_core.Signal<_sunbird_cb_live_interaction.LiResults>;
    readonly responded: _angular_core.Signal<number>;
    readonly respondents: _angular_core.Signal<LiPerson[]>;
    readonly textAnswers: _angular_core.Signal<LiTextAnswer[]>;
    readonly resultsShown: _angular_core.Signal<boolean>;
    readonly revealed: _angular_core.Signal<boolean>;
    readonly correct: _angular_core.Signal<string[]>;
    /** the positions of the completed questions (B14 pushes[], or what this client saw) */
    readonly completedIndexes: _angular_core.Signal<number[]>;
    /** an ERROR event that is not the reply to a request (a request's caller reports its own failure) */
    readonly errors$: Observable<LiPlayError>;
    constructor(clock: LiClock | null);
    /** follow a connection; the previous one is let go */
    attach(connection: RtsConnection): void;
    /**
     * The container that has the form (coordinator, stage): its question ids in order, so a question id the server
     * sends (a UUID) gives the question's position. Read lazily, so a later form is seen too.
     */
    bindQuestionIds(source: () => string[]): void;
    detach(): void;
    apply(frame: RtsFrame): void;
    setConnection(connection: LiConnectionState): void;
    onClosed(info: RtsCloseInfo): void;
    /**
     * The pushing socket knows what it sent: fill in what PUSH_QUESTION_RESULT leaves out (questionId, the question)
     * on the live push with this pushId. What the server sent wins.
     */
    /**
     * Before the first SESSION_STATE (a page refresh): the completed questions this tab remembers of the room. The next
     * SESSION_STATE for that roomId keeps them, as it does across a reconnect; another room drops them.
     */
    restorePushes(roomId: string | null, pushes: LiPushSummary[]): void;
    annotatePush(pushId: string, fields: Partial<LiPush>): void;
    /**
     * The live push's timer is now what this socket asked for (RESUME_ANSWERS / UPDATE_TIMER succeeded); null is no
     * limit, which also drops the deadline at once (the countdown and the timer's STOP_ANSWERS stop). Unlike
     * annotatePush, it overwrites.
     */
    setPushTimer(pushId: string, timerSec: number | null): void;
    /** back to the initial state, e.g. before following another room */
    reset(): void;
    /** a request's own error, e.g. for a toast; kept until the next one */
    setError(error: LiPlayError | null): void;
    ngOnDestroy(): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<RtsSessionStore, [{ optional: true; }]>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<RtsSessionStore>;
}

/** the screen an action is on: edata.subType */
type LiTelemetryScreen = 'lobby' | 'question-deck' | 'stage' | 'leave-dialog' | 'header' | 'reports' | 'learner' | 'pip';
/** pageContext.module of every Live Interaction event */
declare const LI_TELEMETRY_MODULE = "Live Interaction";
/** object.type of every Live Interaction event */
declare const LI_TELEMETRY_OBJECT_TYPE = "LiveInteraction";
/** The interact action ids (edata.id): stable, raised when the user acts, not when a reply arrives */
declare const LI_TELEMETRY_ACTIONS: {
    readonly launch: "li-launch";
    readonly displayQrStage: "li-display-qr-stage";
    readonly pushQuestion: "li-push-question";
    readonly stopAnswers: "li-stop-answers";
    readonly resumeAnswers: "li-resume-answers";
    readonly next: "li-next";
    readonly prev: "li-prev";
    readonly selectQuestion: "li-select-question";
    readonly revealAnswer: "li-reveal-answer";
    readonly showResults: "li-show-results";
    readonly hideResults: "li-hide-results";
    readonly timerOn: "li-timer-on";
    readonly timerOff: "li-timer-off";
    readonly timerChange: "li-timer-change";
    readonly closeSession: "li-close-session";
    readonly reportRespondentsOpen: "li-report-respondents-open";
    readonly reportRespondentsClose: "li-report-respondents-close";
    /** pageid: the option id */
    readonly reportOption: "li-report-option";
    /** the report, or one question's respondents (with its target, and pageid: the option id when there is one) */
    readonly reportRetry: "li-report-retry";
    /** the Download report menu's option; pageid is the report type */
    readonly reportDownload: "li-report-download";
    readonly leaveStay: "li-leave-stay";
    readonly leave: "li-leave";
    readonly leaveEndAll: "li-leave-end-all";
    readonly viewStage: "li-view-stage";
    readonly viewCoordinator: "li-view-coordinator";
    readonly tabLobby: "li-tab-lobby";
    readonly tabDeck: "li-tab-deck";
    readonly tabReports: "li-tab-reports";
    readonly learnerJoin: "li-learner-join";
    /** target: the question, 'Q2' */
    readonly learnerSubmit: "li-learner-submit";
    readonly learnerLeave: "li-learner-leave";
    readonly learnerStay: "li-learner-stay";
    readonly learnerRejoin: "li-learner-rejoin";
    /** leave the joined one to open another */
    readonly learnerSwitch: "li-learner-switch";
    readonly learnerFullscreen: "li-learner-fullscreen";
    readonly learnerMinimize: "li-learner-minimize";
    readonly learnerRestore: "li-learner-restore";
    readonly learnerBackToProgram: "li-learner-back-to-program";
    readonly learnerBackToHome: "li-learner-back-to-home";
    readonly pipExpand: "li-pip-expand";
    readonly pipClose: "li-pip-close";
    readonly pipRejoin: "li-pip-rejoin";
};
type LiTelemetryAction = typeof LI_TELEMETRY_ACTIONS[keyof typeof LI_TELEMETRY_ACTIONS];
/** li-tab-lobby | li-tab-deck | li-tab-reports */
declare function liTabAction(tab: LiCoordinatorTab): LiTelemetryAction;
/** edata.target for a question (0-based index): 'Q1', 'Q2', … */
declare function liQuestionTarget(index: number): string;
/** what an action adds to edata */
interface LiTelemetryExtra {
    /** the question acted on, e.g. 'Q3' */
    target?: string;
    /** a free string, e.g. the new timer seconds */
    pageid?: string;
}
/**
 * Interact telemetry for the run-time screens, through utils-v2's root EventService. Every event has
 * edata { type: 'click', subType: <screen>, id: <action>, target? / pageid? }, object { id: groupId,
 * type: 'LiveInteraction', rollup: { l1: programId, l2: batchId, l3: sessionId } } and pageContext
 * { module: 'Live Interaction' }. Provided by each container, which sets its context.
 * It never throws: a missing or failing EventService is ignored, so telemetry never breaks a feature.
 */
declare class LiTelemetry {
    private readonly injector;
    private context;
    constructor(injector: Injector);
    /** which Live Interaction of which batch session the events are about */
    setContext(context: LiContext | null): void;
    /** raises one interact event */
    interact(screen: LiTelemetryScreen, action: LiTelemetryAction, extra?: LiTelemetryExtra): void;
    private object;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiTelemetry, never>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiTelemetry>;
}

interface LiLobbyRow {
    person: LiPerson;
    /** "1 min ago"; '' without a join time (B9) */
    time: string;
    chip: LiStatusPillKind;
    chipLabel: string;
}
interface LiCoordinatorBanner {
    tone: LiBannerTone;
    text: string;
    /** Retry, when there is something to retry */
    action: string | null;
}
/** One respondent in the deck's participants panel (B8) */
interface LiRespondentRow {
    person: LiPerson;
    /** "00:12 ago"; '' without a time */
    time: string;
}
/** What the deck's Start button does now: push the cursor question, or stop / resume the live one's answers */
interface LiDeckPrimary {
    action: 'start' | 'stop' | 'resume';
    label: string;
    disabled: boolean;
}
/** true when both name the same Live Interaction of the same batch session */
declare function liSameContext(a: LiContext | null | undefined, b: LiContext | null | undefined): boolean;
/**
 * The Program Coordinator's run-time page (screens spec §2, §3.4): header with the Coordinator | Stage View
 * switch, the View Lobby | Question Deck | Reports tabs, the View Lobby (QR panel, launch, people joining) and the
 * Question Deck (control bar, show results, live results, the question list and the participants panel), and
 * Reports (sb-uic-li-reports), whose report this container loads through LI_PLAY_HOST.getReport whenever the tab
 * opens outside a live run (the server answers "not ended yet" until it has one), with the Download report menu
 * (sb-uic-li-report-download) beside the tabs.
 * The deck keeps a cursor, separate from the live question: Prev / Next / a list row move it, Start pushes it.
 * It owns its connection and store. Nothing connects on init: Launch validates (LAUNCH, DECK) through the host, opens
 * the socket with that pass, then sends START_SESSION if the room is still WAITING. On destroy it sends LEAVE and
 * closes.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
declare class LiCoordinatorComponent implements OnInit, OnChanges, OnDestroy {
    readonly store: RtsSessionStore;
    private readonly clock;
    private readonly stageChannel;
    private readonly dialog;
    private readonly snackBar;
    private readonly zone;
    private readonly telemetry;
    private readonly user;
    private readonly host;
    /** which Live Interaction of which batch session */
    context: LiContext | null;
    /** the open tab, e.g. from ?tab=; anything else opens the lobby */
    set tab(value: LiCoordinatorTab | string | null);
    /** a tab was picked; the host may sync ?tab= */
    tabChange: EventEmitter<LiCoordinatorTab>;
    /** back was confirmed (or nothing was running); the host navigates away */
    back: EventEmitter<void>;
    /** open or focus the stage tab: the header switch, or Display QR in Stage View */
    openStage: EventEmitter<LiOpenStage>;
    readonly config: LiPlayConfig;
    readonly labels: LiPlayConfig['labels'];
    readonly connection: RtsConnection;
    readonly activeTab: _angular_core.WritableSignal<LiCoordinatorTab>;
    readonly group: _angular_core.WritableSignal<LiQuestionGroupDetail>;
    /** the read says this form's run in this batch session has ended */
    readonly groupEnded: _angular_core.Signal<boolean>;
    /** the connect key (getRtsCode): the socket's and the stage channel's; not shown */
    readonly rtsCode: _angular_core.WritableSignal<string>;
    /** the batch session's 6-digit join code from validate, shown under the QR */
    readonly joinCode: _angular_core.WritableSignal<string>;
    readonly qrUrl: _angular_core.WritableSignal<string>;
    /** Launch in flight: validate, the socket, then START_SESSION, until its reply */
    readonly launching: _angular_core.WritableSignal<boolean>;
    /** a refresh found this tab's launched run and is rejoining it (no Launch, no START_SESSION) */
    readonly rejoining: _angular_core.WritableSignal<boolean>;
    /** what this tab remembers of the run across a refresh */
    private readonly runMemory;
    /** the join code could not be read */
    readonly setupFailed: _angular_core.WritableSignal<boolean>;
    private readonly tick;
    private readonly deckTick;
    readonly tabs: {
        key: LiCoordinatorTab;
        label: string;
    }[];
    /** the selected question (0-based): "Question n of N", the filled badge */
    readonly cursor: _angular_core.WritableSignal<number>;
    readonly timerOn: _angular_core.WritableSignal<boolean>;
    readonly timerSec: _angular_core.WritableSignal<number>;
    /** the deck request in flight (its button stays disabled until the reply) */
    readonly pending: _angular_core.WritableSignal<string>;
    /** getReport is in flight */
    readonly reportLoading: _angular_core.WritableSignal<boolean>;
    /** the last getReport failed */
    readonly reportError: _angular_core.WritableSignal<boolean>;
    /** the ended run's report, once loaded */
    readonly report: _angular_core.WritableSignal<LiReport>;
    /** the last getReport's refusal in words (too many requests); null: "Couldn't load the report" */
    readonly reportErrorText: _angular_core.WritableSignal<string>;
    /** the last getReport was refused because the run has not ended: Reports shows its empty state */
    readonly reportNotEnded: _angular_core.WritableSignal<boolean>;
    /** the host has a report API (getReport); without it, ENDED shows "Reports aren't available yet" */
    readonly reportsAvailable: boolean;
    /** the host can download the CSV reports (downloadReport): the tab row shows Download report on Reports */
    readonly downloadAvailable: boolean;
    /** the CSV report being downloaded */
    readonly reportDownloading: _angular_core.WritableSignal<LiReportDownloadType>;
    /** why the last download failed */
    readonly reportDownloadError: _angular_core.WritableSignal<string>;
    /** who responded, through the host (getRespondents); null hides Who responded */
    readonly respondentsLoader: LiRespondentsLoader | null;
    /** the form's questions as the deck shows them */
    readonly questions: _angular_core.Signal<LiPlayQuestion[]>;
    /** the run is (or was) on this socket: the deck's controls, results and respondents show */
    readonly launched: _angular_core.Signal<boolean>;
    /**
     * "Live interaction is yet to be launched": before Launch (no socket yet) and while the room is WAITING; not for a
     * run the read says has ended
     */
    readonly deckNotLaunched: _angular_core.Signal<boolean>;
    /** the not-launched hint around its View Lobby link */
    readonly lobbyHint: _angular_core.Signal<{
        before: string;
        after: string;
    }>;
    /** by question index: Currently Showing (the live one), Completed, or nothing */
    readonly statuses: _angular_core.Signal<LiQuestionRunStatus[]>;
    /** the cursor is on the live (or, once ended, the last) question */
    readonly cursorIsLive: _angular_core.Signal<boolean>;
    /** what this page saw of the cursor question when it ran before (B14 / client memory) */
    readonly cursorSummary: _angular_core.Signal<LiPushSummary>;
    readonly cursorQuestion: _angular_core.Signal<LiPlayQuestion>;
    readonly questionOfText: _angular_core.Signal<string>;
    readonly canPrev: _angular_core.Signal<boolean>;
    readonly canNext: _angular_core.Signal<boolean>;
    readonly primary: _angular_core.Signal<LiDeckPrimary>;
    /**
     * graded single / multiple choice, live, not yet revealed (R9), and no longer taking answers: the coordinator
     * stopped them or the time ran out (closeOnTimer stops them at 0), so the key never shows while learners can answer
     */
    readonly canReveal: _angular_core.Signal<boolean>;
    /** Close Session shows on the last question (R14, frame 9) */
    readonly showCloseSession: _angular_core.Signal<boolean>;
    /** Show live results applies to the live question */
    readonly resultsToggleDisabled: _angular_core.Signal<boolean>;
    /** once shown, results cannot be hidden again without B12 */
    readonly resultsOneWay: _angular_core.Signal<boolean>;
    /** the respondents of the cursor question, with "00:12 ago" (B8) */
    readonly respondentRows: _angular_core.Signal<LiRespondentRow[]>;
    /** "{n} learners responded", without respondents (B8 off) */
    readonly respondedCountText: _angular_core.Signal<string>;
    private readonly cardCounts;
    /** the live results card for the cursor question: live, completed (read-only) or not run yet (empty bars) */
    readonly card: _angular_core.Signal<LiLiveResultsCardState>;
    /**
     * When the selected question is not the one learners see: "Learners still see Q1. Press Start to show Q2." for a
     * question not run yet, "Q1 is completed. Learners still see Q3." for a completed one; null otherwise
     */
    readonly cursorHint: _angular_core.Signal<string>;
    readonly questionCount: _angular_core.Signal<number>;
    /** the QR is sharp only while the run is LIVE or PAUSED */
    readonly qrBlurred: _angular_core.Signal<boolean>;
    /**
     * The run has ended: SESSION_ENDED on the socket, or the question group read says ENDED (a run that ended before
     * this page opened, which LAUNCH would only be refused for), unless this socket has it running
     */
    readonly ended: _angular_core.Signal<boolean>;
    /**
     * Launch is offered before any socket (it validates, then connects) and on an open room still WAITING (a START_SESSION
     * that failed); not while connecting, once running, or after the socket gave up (the banner's Retry reconnects)
     */
    readonly canLaunch: _angular_core.Signal<boolean>;
    readonly statusPill: _angular_core.Signal<{
        kind: LiStatusPillKind;
        label: string;
    }>;
    readonly banner: _angular_core.Signal<LiCoordinatorBanner>;
    readonly rows: _angular_core.Signal<LiLobbyRow[]>;
    private started;
    /** a tab was asked for (?tab=) or picked: a run that has ended then does not switch to Reports by itself */
    private tabGiven;
    private destroyed;
    private readonly subs;
    /** the work for the current context; dropped when the context changes */
    private runSubs;
    /** bumped when the context changes, so replies for the old room are ignored */
    private run;
    /** Launch opened the socket: on its SESSION_STATE, START_SESSION if the room is WAITING */
    private startOnOpen;
    /** the coordinator agreed to leave (or ended the run): later asks, e.g. the host's route guard, say yes at once */
    private leaveApproved;
    private tickTimer;
    private lastPushId;
    private deckTimer;
    /** the push and deadline this page last closed with reason TIMER */
    private timerStoppedKey;
    /**
     * The deadline this page last asked for on the open push (a timer change while answers are open), so quick +10s add
     * up before the server's new endsAt comes back. Dropped on a new push, a resume, a stop or a failed change.
     */
    private extendedEnd;
    /** Reports is open outside a live run: the report loads when this turns true */
    private reportWanted;
    /** the run status syncReport last saw, to load again when the run ends with Reports open */
    private reportStatus;
    private reportSub;
    private downloadSub;
    constructor(store: RtsSessionStore, clock: LiClock, stageChannel: LiStageChannel, dialog: MatDialog, snackBar: MatSnackBar, zone: NgZone, telemetry: LiTelemetry, user: LiCurrentUser, host: LiPlayHost, configInput: LiPlayConfigInput | null, connectionFactory: LiRtsConnectionFactory | null, runMemory: LiRunMemory | null);
    ngOnChanges(changes: SimpleChanges): void;
    ngOnInit(): void;
    ngOnDestroy(): void;
    /** a tab was picked: the header's tabs, or a link to one from the lobby or the deck (`from`, for telemetry) */
    /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
    currentUser(): LiPlayUser | null;
    selectTab(tab: LiCoordinatorTab, from?: LiTelemetryScreen): void;
    onViewChange(view: LiPlayView): void;
    /** Display QR in Stage View: the host opens or focuses the stage tab, which is told to show the QR */
    displayQrInStage(): void;
    /** Back asks first while the run is live (R12); leaving sends LEAVE when the page is destroyed */
    onBack(): void;
    /**
     * Whether leaving now would drop a live run (LIVE, PAUSED, or a launch in flight) that the coordinator has not
     * agreed to leave. A host reads it for the browser's own refresh / close prompt (beforeunload).
     */
    get leaveNeedsConfirm(): boolean;
    /**
     * Asks before leaving a live run (R12), for Back and for a host's route guard (browser back, other navigation):
     * Stay; Leave (the run carries on while another coordinator is in it, otherwise it ends); or End for everyone
     * (END_SESSION). Emits true when the page may go. Without a live run, or once agreed, it says yes at once.
     */
    confirmLeave(): Observable<boolean>;
    /**
     * Launch Live Interaction: confirm, then validate (LAUNCH, DECK), open the socket with its pass and START_SESSION;
     * the button spins until the reply. On an open room still WAITING, only START_SESSION is sent again.
     */
    launch(): void;
    viewReport(): void;
    /** Download report waits while the run is live: the server refuses then */
    downloadDisabled(): boolean;
    /** Retry after "Couldn't load the report" */
    retryReport(): void;
    /** a Download report option: the host fetches the CSV and the browser saves it; one download at a time */
    downloadReport(type: LiReportDownloadType): void;
    /** a report card's Who responded drill-down: telemetry only, the card loads its own respondents */
    onReportAction(event: LiReportAction): void;
    /** Retry after "Can't reach live service" */
    retry(): void;
    prev(): void;
    next(): void;
    /** moves the cursor only; nothing is sent */
    selectQuestion(index: number): void;
    /** Start pushes the cursor question; on the live question the same button stops and resumes its answers */
    onPrimary(): void;
    /** Reveal Answer: the correct option turns green on every screen */
    reveal(): void;
    /** Show live results on learners' device: on → SHOW_RESULTS; off → HIDE_RESULTS (B12 only) */
    toggleResults(): void;
    onTimerEnabled(enabled: boolean): void;
    onTimerSeconds(seconds: number): void;
    /** Close Session: confirm, then END_SESSION for everyone */
    closeSession(): void;
    trackByRespondent(_index: number, row: LiRespondentRow): string;
    trackByTab(_index: number, tab: {
        key: LiCoordinatorTab;
    }): string;
    trackByUser(_index: number, row: LiLobbyRow): string;
    private start;
    /** the form from the read; a run it says has ended opens on Reports, unless a tab was asked for */
    private onGroup;
    private onRtsCode;
    /**
     * After a refresh: the completed questions this tab saw come back (SESSION_STATE carries only the current one), and
     * a run this tab launched is rejoined at once, as the server waits for its coordinator (PAUSED) and resumes the
     * room when the deck reconnects. The room's state then comes from SESSION_STATE: LIVE / PAUSED carry on, ENDED
     * shows the end.
     */
    private resumeFromMemory;
    /**
     * Keeps the tab's memory of the run in step: launched while it is LIVE or PAUSED, with the completed questions;
     * forgotten once it has ended
     */
    private rememberRun;
    /** Launch's validate (LAUNCH, DECK); on success the join code and QR, then the socket with that pass */
    private validateAndConnect;
    /** the socket Launch opened is in: start the room if it is still WAITING (another coordinator may have) */
    private onLaunchConnected;
    /** the socket Launch opened could not get in (gave up, or a stop code): Launch is offered again */
    private onLaunchClosed;
    private launchFailed;
    /** another room: leave this one, clear what belongs to it, and start again */
    private resetRun;
    /**
     * The report loads each time Reports opens, unless the run is LIVE or PAUSED (the server always refuses then).
     * The store's status is not trusted beyond that: on a fresh page nothing has connected, so the run may well have
     * ended; the server answers, and "not ended yet" shows the empty state. With the tab open, the report loads again
     * when the run turns ENDED and none is shown yet.
     */
    private syncReport;
    /** getReport for this run; a newer load replaces one in flight */
    private loadReport;
    /** a Reports call's refusal in the screen's words: not ended yet, or too many requests; null for any other error */
    private reportRefusalText;
    private dropDownload;
    private dropReportLoad;
    /** the host's respondents for this run's context */
    private loadRespondents;
    /** PUSH_QUESTION for the cursor question, with the timer when it is on */
    private startQuestion;
    /** Prev / Next / a list row: the cursor moves (nothing is sent), and the move is raised with its new question */
    private moveCursor;
    /**
     * A timer change while answers are open applies to the live question at once, on every screen: +10 with 5 s left
     * leaves 15 s. deltaSec is the change in seconds; null when the timer was turned on (the full time from now), 0 when
     * it was turned off (no limit). The server has no UPDATE_TIMER (protocol §8), so it is RESUME_ANSWERS on the open
     * push, which sets endsAt and keeps the answers (ANSWERS_RESUMED to all); UPDATE_TIMER only with B7.
     */
    private timerChanged;
    /** one deck request at a time: its button is disabled until the reply; a failure toasts and enables it again */
    /**
     * The server keeps no question timer (cb-ext-rts-service protocol §8): when the countdown reaches 0 the coordinator
     * closes answers with STOP_ANSWERS reason TIMER, once per push and deadline (a resume with a new timer closes again).
     * Any tab; another coordinator's stop first is fine (the first close wins).
     */
    closeOnTimer(): void;
    private deckRequest;
    /**
     * The cursor follows a new live question (another coordinator's push), and jumps to the live one whenever
     * SESSION_STATE rebuilds the page (a reconnect or a refresh)
     */
    private followLivePush;
    private startSession;
    private confirm;
    /** the confirmation dialog; Escape or a backdrop click closes it with undefined */
    private openDialog;
    private toast;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiCoordinatorComponent, [null, null, null, null, null, null, null, null, null, { optional: true; }, { optional: true; }, { optional: true; }]>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiCoordinatorComponent, "sb-uic-li-coordinator", never, { "context": { "alias": "context"; "required": false; }; "tab": { "alias": "tab"; "required": false; }; }, { "tabChange": "tabChange"; "back": "back"; "openStage": "openStage"; }, never, never, false, never>;
}

/** the stage shows only the newest open-ended answers, so the projector page does not grow past the screen */
declare const LI_STAGE_MAX_TEXT_ANSWERS = 12;
/**
 * The Stage View (screens spec §2.4, frames 10–11): the projector tab. The header with the Coordinator | Stage View
 * switch and, below it at full width, one screen: Waiting (blurred QR) before launch; the QR with the join code
 * before the first question or after Display QR in Stage View; the live results card for the live question, large
 * and without names; the end screen once the run ends.
 * It is read-only: its own coordinator socket sends no requests, and it closes the socket on destroy without LEAVE.
 * It never shows names, the participant list or respondents (R3). Its only telemetry is the switch to the
 * coordinator. It listens on LiStageChannel for SHOW_QR (the QR until the next question is pushed) and SHOW_LIVE
 * (back at once).
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
declare class LiStageComponent implements OnInit, OnChanges, OnDestroy {
    readonly store: RtsSessionStore;
    private readonly clock;
    private readonly stageChannel;
    private readonly zone;
    private readonly telemetry;
    private readonly user;
    private readonly host;
    /** which Live Interaction of which batch session */
    context: LiContext | null;
    /**
     * Start on the QR screen (?show=qr: a tab opened from Display QR in Stage View, which the channel's SHOW_QR cannot
     * reach before the tab exists). It stays until the next question is pushed.
     */
    set showQr(value: boolean | null | undefined);
    /** the switch's Coordinator side: the host focuses or opens the coordinator tab */
    openCoordinator: EventEmitter<LiOpenCoordinator>;
    readonly config: LiPlayConfig;
    readonly labels: LiPlayConfig['labels'];
    readonly connection: RtsConnection;
    readonly group: _angular_core.WritableSignal<LiQuestionGroupDetail>;
    readonly rtsCode: _angular_core.WritableSignal<string>;
    readonly qrUrl: _angular_core.WritableSignal<string>;
    /**
     * The 6-digit code learners type, from validate (given to coordinators once the session is launched). Never the
     * room key or validate path that rtsCode holds in pass mode: those are not for people to read.
     */
    readonly joinCode: _angular_core.WritableSignal<string>;
    /** the join code could not be read */
    readonly setupFailed: _angular_core.WritableSignal<boolean>;
    /** Display QR in Stage View: the QR shows until a new question is pushed */
    readonly qrMode: _angular_core.WritableSignal<boolean>;
    /** reconnecting to read a question the server did not send the stage; no "Connecting" banner meanwhile */
    readonly resyncing: _angular_core.WritableSignal<boolean>;
    private readonly tick;
    readonly questions: _angular_core.Signal<LiPlayQuestion[]>;
    readonly questionCount: _angular_core.Signal<number>;
    /** the live question: the form's, by its position; else what the push carries */
    readonly liveQuestion: _angular_core.Signal<LiPlayQuestion>;
    readonly screen: _angular_core.Signal<LiStageScreen>;
    /** the live results card for the live question, as the deck builds it, without names (R3) */
    readonly card: _angular_core.Signal<LiLiveResultsCardState>;
    /** "Waiting for the coordinator to launch" only once the room says WAITING; nothing while there is no status yet */
    readonly waitingCaption: _angular_core.Signal<string>;
    /** "N joined" on the QR screen */
    readonly joinedText: _angular_core.Signal<string>;
    /** the questions this tab saw run, the last live one included */
    readonly questionsRun: _angular_core.Signal<number>;
    readonly questionsRunText: _angular_core.Signal<string>;
    /** a tab opened after the run ended saw nothing: no "0 questions run" */
    readonly hasStats: _angular_core.Signal<boolean>;
    /** the roster's size: everyone who joined, left or not */
    readonly learnersJoinedText: _angular_core.Signal<string>;
    readonly banner: _angular_core.Signal<LiCoordinatorBanner>;
    private started;
    private destroyed;
    private readonly subs;
    /** the work for the current context; dropped when the context changes */
    private runSubs;
    private tickTimer;
    /**
     * The push that was live when the QR was asked for; a different one returns to Live. undefined: the room's state
     * has not arrived yet, so the first state sets it.
     */
    private qrBaseline;
    /** the code was read again once the room went live (a stage opened before Launch gets none); once per run */
    private codeReread;
    /** what the stage already reconnected for (a pushId, or the push a next question closed): each once */
    private resyncedFor;
    /** connection states seen since the resync began: the first is the resync itself, a second means it failed */
    private resyncStates;
    constructor(store: RtsSessionStore, clock: LiClock, stageChannel: LiStageChannel, zone: NgZone, telemetry: LiTelemetry, user: LiCurrentUser, host: LiPlayHost, configInput: LiPlayConfigInput | null, connectionFactory: LiRtsConnectionFactory | null);
    ngOnChanges(changes: SimpleChanges): void;
    ngOnInit(): void;
    /** the stage sends nothing, LEAVE included: it only closes its socket */
    ngOnDestroy(): void;
    /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
    currentUser(): LiPlayUser | null;
    onViewChange(view: LiPlayView): void;
    /** Retry after "Can't reach live service" */
    retry(): void;
    private start;
    private onRtsCode;
    /** the join code and QR from a validate; a result without a code (not launched yet) changes nothing */
    private readCode;
    private loadQr;
    /** opened before Launch, the stage has no code: read it once the room is live (its pass is left unused) */
    private followCode;
    /** another room: close this one, clear what belongs to it, and start again */
    private resetRun;
    private onStageMessage;
    /** the QR until a question other than the one live now is pushed */
    private enterQr;
    /**
     * The server sends QUESTION_PUSHED to learners only, and the stage is a coordinator socket: it hears of a new
     * question from SESSION_STATE alone, sent on each connect. So when a frame shows the room moved on (the last
     * question closed for the next one, or numbers for a push it does not have), the stage reconnects once for it.
     */
    private followQuestion;
    /** after every frame: a new push ends Display QR */
    private followPush;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiStageComponent, [null, null, null, null, null, null, null, { optional: true; }, { optional: true; }]>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiStageComponent, "sb-uic-li-stage", never, { "context": { "alias": "context"; "required": false; }; "showQr": { "alias": "showQr"; "required": false; }; }, { "openCoordinator": "openCoordinator"; }, never, never, false, never>;
}

/**
 * The learner's one Live Interaction connection (LEARNER_OFFLINE_SESSION_SPEC.md §5.2). Provided once at the portal's
 * root, so it outlives the player route: the stage (sb-uic-li-participant) and the PiP (sb-uic-li-pip) read it; neither
 * owns the socket. One Live Interaction at a time.
 *
 * Before Join it asks the host for the run's status (B10) every statusPollMs; Join gets the join code, opens the socket
 * and follows it in its own RtsSessionStore. The learner's answers are kept here, so "Response recorded" survives a
 * reconnect even though the server's myAnswer is only {status} (B11).
 */
declare class LiLearnerSession implements OnDestroy {
    readonly config: LiPlayConfig;
    readonly clock: LiClock;
    readonly store: RtsSessionStore;
    private readonly contextSignal;
    private readonly titleSignal;
    private readonly joinedSignal;
    private readonly onStageSignal;
    private readonly minimizedSignal;
    private readonly preStatusSignal;
    private readonly joinProblemSignal;
    private readonly codeProblemSignal;
    private readonly submissionSignal;
    private readonly expandSubject;
    /** where Expand goes back to, as the host gave it */
    private returnTo;
    /** the open Live Interaction, null when none */
    readonly context: _angular_core.Signal<LiContext>;
    /** the form's title, for the PiP header */
    readonly title: _angular_core.Signal<string>;
    readonly joined: _angular_core.Signal<boolean>;
    /** the stage is on screen (the PiP hides, unless minimized) */
    readonly onStage: _angular_core.Signal<boolean>;
    /** the learner minimized the stage: the PiP shows even on the player */
    readonly minimized: _angular_core.Signal<boolean>;
    /** the status lookup's answer before Join (B10) */
    readonly preStatus: _angular_core.Signal<LiRunStatus>;
    readonly joinProblem: _angular_core.Signal<LiJoinProblem>;
    /** the last Join's code was refused (wrong code, or too many tries); cleared by the next Join */
    readonly codeProblem: _angular_core.Signal<LiJoinCodeProblem>;
    /** this learner's answer to the live (or last) push */
    readonly submission: _angular_core.Signal<LiSubmission>;
    /** the host can tell the status before Join */
    readonly statusLookup: boolean;
    /** the live push as a question, without the answer key */
    readonly question: _angular_core.Signal<_sunbird_cb_live_interaction.LiPlayQuestion>;
    readonly screen: _angular_core.Signal<_sunbird_cb_live_interaction.LiLearnerScreen>;
    /** the coordinator dropped: the banner shows and the form is off */
    readonly paused: _angular_core.Signal<boolean>;
    readonly canAnswer: _angular_core.Signal<boolean>;
    /**
     * Before Join only a status lookup knows the run is live; without one (the learner portal calls nothing before Join)
     * an opened, not joined Live Interaction has no PiP, so leaving its page shows nothing until the learner joins.
     */
    readonly pipView: _angular_core.Signal<_sunbird_cb_live_interaction.LiPipView>;
    /** the PiP shows: a Live Interaction is open, it has something to say, and its stage is off screen or minimized */
    readonly pipVisible: _angular_core.Signal<boolean>;
    /**
     * The learner is in a live room: refresh or closing the tab would drop them, so the host warns (beforeunload).
     * Not after the end, nor when the connection is lost, refused or full.
     */
    readonly warnOnUnload: _angular_core.Signal<boolean>;
    /** Expand: the host navigates back to the player at this Live Interaction (returnTo, or a route of its own) */
    readonly expand$: Observable<LiExpandRequest>;
    private readonly host;
    /** the signed-in user, for query mode's socket URL */
    private readonly user;
    private readonly connectionFactory;
    private connection;
    private pollTimer;
    private statusSub;
    private codeSub;
    /** the 6-digit code the learner joined with; sent with every JOIN of this run (reconnects too) */
    private joinCode;
    constructor(host: LiLearnerHost, configInput: LiPlayConfigInput | null, connectionFactory: LiRtsConnectionFactory | null, injector?: Injector | null);
    /**
     * Open a Live Interaction on the stage. The same one again changes nothing; another one replaces it unless the
     * learner is joined to the current one ('busy': the stage asks first, then calls switchTo). returnTo is anything
     * the host wants back on Expand, e.g. the player URL at this resource.
     */
    open(ctx: LiContext, title?: string, returnTo?: any): LiOpenResult;
    /** leave the joined one, then open this one (after the learner confirmed) */
    switchTo(ctx: LiContext, title?: string, returnTo?: any): void;
    /**
     * Join: the join code, then the socket. The stage shows connecting until SESSION_STATE. rtsCode is the coordinator's
     * 6-digit code (config.learnerJoinCode), sent with JOIN; a wrong one brings the learner back to Started with
     * codeProblem set.
     */
    join(rtsCode?: string | null): void;
    /**
     * Send the answer to the live question. Resolves with what the server said; a second submit for the same push, or
     * one the form would not allow, resolves with what is on record without sending.
     */
    submit(answer: LiAnswerValue): Promise<LiSubmission | null>;
    /**
     * Leave (confirmed): LEAVE, close the socket. The stage goes back to Started → Join; forget (the PiP's ×, logout)
     * also closes the Live Interaction, so the PiP goes away.
     */
    leave(forget?: boolean): void;
    /**
     * The page is going (pagehide: the learner confirmed leaving, logged out, or closed the tab): send LEAVE while the
     * socket is still there. Best effort; a LEAVE that does not get out counts as a drop, which the server accepts.
     */
    leaveOnUnload(): void;
    /** Rejoin after "Connection lost" */
    rejoin(): void;
    /** the stage is on screen (true) or gone (false); the PiP hides while it is */
    setOnStage(onStage: boolean): void;
    /** the stage's Minimize: the run goes to the PiP while the learner stays on the page */
    minimize(): void;
    /** back to the full stage (the stage's Restore, or a stage opened again) */
    restore(): void;
    /**
     * The PiP's Expand: back to the full stage. On the player (stage on screen, minimized) that is all; elsewhere the
     * host also navigates back (expand$).
     */
    expand(): void;
    /** the ended run has been shown long enough: close it, so the PiP goes away */
    dismiss(): void;
    ngOnDestroy(): void;
    private settle;
    private connectWithCode;
    private openConnection;
    /** the join options with this run's code, when the learner gave one */
    private withJoinCode;
    /**
     * validate said no: not enrolled stays on screen; a wrong code (or too many tries) goes back to Started to enter it
     * again; not live / over goes back to the status before Join
     */
    private onJoinRefused;
    private dropConnection;
    private startPolling;
    private lookUpStatus;
    private stopPolling;
    private cancelCode;
    /** nothing open: no socket, no polling, no answers */
    private reset;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiLearnerSession, [null, { optional: true; }, { optional: true; }, { optional: true; }]>;
    static ɵprov: _angular_core.ɵɵInjectableDeclaration<LiLearnerSession>;
}

/** the coordinator's join code: 6 digits */
declare const LI_JOIN_CODE_LENGTH = 6;
/** The stage bar's status chip (the learner Figma's header pill) */
interface LiStageChip {
    kind: 'waiting' | 'live' | 'reconnecting' | 'offline';
    label: string;
}
/** one line of the learner's answer on Response recorded: an option (its HTML) or the learner's own words (text) */
interface LiAnswerItem {
    html: string | null;
    text: string;
}
/**
 * The learner's Live Interaction on the offline session player's stage (learner spec §3.3): every state from Not
 * started to Ended, with Join, the answer form, results, the reveal, the coordinator-away banner, reconnecting,
 * Connection lost (Rejoin), not enrolled and full.
 *
 * It owns nothing: LiLearnerSession (provided once at the portal's root) holds the connection, so the run carries on
 * in the PiP when the learner picks another resource or leaves the player. While the stage shows the session's own
 * Live Interaction, the PiP hides. If the learner is joined to another one, it asks to leave that one first.
 */
declare class LiParticipantComponent implements OnInit, OnChanges, OnDestroy {
    readonly session: LiLearnerSession;
    private readonly dialog;
    private readonly host;
    private readonly telemetry;
    /** which Live Interaction of which batch session */
    context: LiContext | null;
    /** the form's (resource's) title, for the PiP */
    title: string;
    /** handed back on the PiP's Expand, e.g. the player URL at this resource */
    returnTo: any;
    /** the program card while the learner waits for the coordinator; none without a title */
    program: LiProgramInfo | null;
    /**
     * The offline session's day by the server's clock (the host works it out): upcoming shows Join greyed out, past shows
     * Session over; today or null offers Join as before
     */
    sessionDay: LiSessionDay | null;
    /** Session complete's "Back to Program"; the button shows only when the host listens */
    readonly backToProgram: EventEmitter<void>;
    /** Connection lost's "Back to Home"; the link shows only when the host listens */
    readonly backToHome: EventEmitter<void>;
    readonly labels: _sunbird_cb_live_interaction.LiPlayLabels;
    readonly endingSoonSec: number;
    /** Join asks for the coordinator's 6-digit code */
    readonly askCode: boolean;
    readonly codeLength = 6;
    /** the join code as typed: digits only, at most 6 */
    readonly code: _angular_core.WritableSignal<string>;
    readonly codeComplete: _angular_core.Signal<boolean>;
    /** Join is on: the code is complete when one is asked for */
    readonly canJoin: _angular_core.Signal<boolean>;
    /** under the code field: the last Join's code was refused */
    readonly codeProblem: _angular_core.Signal<string>;
    /** the context this stage was given, as a signal for the computeds */
    private readonly contextSignal;
    /** the sessionDay input, as a signal for the computeds */
    private readonly daySignal;
    /** the session holds this stage's Live Interaction (not another one the learner is joined to) */
    readonly mine: _angular_core.Signal<boolean>;
    /** another Live Interaction is joined: the stage asks before switching */
    readonly busy: _angular_core.Signal<boolean>;
    /**
     * Not the session's day: 'upcoming' (Join greyed out) or 'past' (Session over), and the stage does not open the Live
     * Interaction. A run the learner already joined here carries on.
     */
    readonly dayGate: _angular_core.Signal<"upcoming" | "past">;
    readonly screen: _angular_core.Signal<LiLearnerScreen>;
    /**
     * Reconnecting while an open question is unanswered (Figma 08): the question stays on screen with the learner's
     * pick, and the button waits for the connection.
     */
    readonly holdQuestion: _angular_core.Signal<boolean>;
    /** the screen the stage shows: the question while holdQuestion, else the session's screen */
    readonly stageScreen: _angular_core.Signal<LiLearnerScreen>;
    /** the status chip: NOT STARTED, LIVE, RECONNECTING, OFFLINE; none before Join (unknown) or after the end */
    readonly statusChip: _angular_core.Signal<LiStageChip>;
    /**
     * Started: a status lookup said LIVE, so the stage can say the coordinator has started. Without one (the learner
     * portal has no lookup) the stage only offers Join; validate then says whether the run is live.
     */
    readonly startedKnown: _angular_core.Signal<boolean>;
    /** minimized to the PiP: the stage shows a strip with Restore */
    readonly minimized: _angular_core.Signal<boolean>;
    /**
     * Minimize is offered while there is a run to follow in the PiP; not once it has ended (the PiP would only say
     * "Session ended" and close itself)
     */
    readonly canMinimize: _angular_core.Signal<boolean>;
    /** the browser lets the stage go full screen */
    readonly canFullscreen: boolean;
    /** the stage is the full-screen element */
    readonly fullscreen: _angular_core.WritableSignal<boolean>;
    readonly question: _angular_core.Signal<LiPlayQuestion>;
    readonly push: _angular_core.Signal<_sunbird_cb_live_interaction.LiPush>;
    readonly paused: _angular_core.Signal<boolean>;
    readonly joined: _angular_core.Signal<boolean>;
    /** 1-based number of the live question, when the push says which it is */
    readonly questionNumber: _angular_core.Signal<number>;
    /** the form's number of questions, when the push says */
    readonly questionTotal: _angular_core.Signal<number>;
    /** the live question is the form's last (known only when the push carries the total) */
    readonly lastQuestion: _angular_core.Signal<boolean>;
    /**
     * The pill after an answer or time's up: "Waiting for the next question" only when there is one; after the last
     * question, that the coordinator will wrap up; when the total is not known, the coordinator, without promising more
     */
    readonly afterQuestionPill: _angular_core.Signal<string>;
    /** the card's meta line: the type, and "Question n" (or "Question n of t") when known */
    readonly meta: _angular_core.Signal<string>;
    /** this learner's answer to the live push, for review */
    readonly myAnswer: _angular_core.Signal<LiAnswerValue>;
    readonly answered: _angular_core.Signal<boolean>;
    readonly sending: _angular_core.Signal<boolean>;
    /** under the form: the answer did not go through (try again), or it came too late */
    readonly submitProblem: _angular_core.Signal<string>;
    /** the form's button: "Waiting for connection…" while reconnecting, "Retry submit" after a failed send */
    readonly submitLabel: _angular_core.Signal<string>;
    /** the question text, as a list of one keyed by the question, so it is re-created (and fades in) on a new one */
    readonly shownQuestion: _angular_core.Signal<LiPlayQuestion[]>;
    /** Response recorded: "Your answer · Question n" */
    readonly yourAnswerLabel: _angular_core.Signal<string>;
    /** Response recorded: the picked options (their HTML), the words or the text */
    readonly answerItems: _angular_core.Signal<LiAnswerItem[]>;
    /** G1: "Reconnecting… attempt n" */
    readonly attemptLabel: _angular_core.Signal<string>;
    /** the program card: "{n} participants have joined", while anyone is connected */
    readonly participantsLabel: _angular_core.Signal<string>;
    /** results: open-ended answers without names (R3) */
    readonly textItems: _angular_core.Signal<LiTextAnswerItem[]>;
    readonly results: _angular_core.Signal<_sunbird_cb_live_interaction.LiResults>;
    readonly correct: _angular_core.Signal<string[]>;
    readonly revealed: _angular_core.Signal<boolean>;
    /** my first choice, highlighted in the bars */
    readonly highlightId: _angular_core.Signal<string>;
    readonly clockOffset: _angular_core.Signal<number>;
    private readonly subs;
    /**
     * The Live Interaction was closed elsewhere (the PiP's ×, the end dismissed) while this stage still shows it: open it
     * again, so the stage offers Join instead of going blank.
     */
    private readonly reopen;
    /** the PiP hides only while this stage shows the session's own Live Interaction */
    private readonly onStage;
    constructor(session: LiLearnerSession, dialog: MatDialog, host: ElementRef<HTMLElement>, telemetry: LiTelemetry, _icons: LiIcons);
    ngOnInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    /** keeps the field to digits, at most 6 (a pasted "054 105" becomes 054105) */
    onCodeInput(event: Event): void;
    join(): void;
    submit(answer: LiAnswerValue): void;
    rejoin(): void;
    /** Minimize: the run goes to the PiP; the learner stays on the page */
    minimize(): void;
    restore(): void;
    /** Full screen: the stage fills the screen; Esc or the button again leaves it */
    toggleFullscreen(): void;
    /** follows the browser: Esc, the button, or another element taking over */
    onFullscreenChange(): void;
    private exitFullscreen;
    /** Leave session: ask first (§3.5) */
    leave(): void;
    /** Session complete → the program */
    goBackToProgram(): void;
    /** Connection lost → home */
    goBackToHome(): void;
    /** the host listens to this output (rxjs 7's observed, or rxjs 6's observers) */
    listening(emitter: EventEmitter<any>): boolean;
    /** the facilitator's avatar: up to two initials */
    initials(name: string | null | undefined): string;
    trackByQuestion(_index: number, question: LiPlayQuestion): string;
    /** leave the other joined Live Interaction and open this one */
    switchHere(): void;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiParticipantComponent, never>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiParticipantComponent, "sb-uic-li-participant", never, { "context": { "alias": "context"; "required": false; }; "title": { "alias": "title"; "required": false; }; "returnTo": { "alias": "returnTo"; "required": false; }; "program": { "alias": "program"; "required": false; }; "sessionDay": { "alias": "sessionDay"; "required": false; }; }, { "backToProgram": "backToProgram"; "backToHome": "backToHome"; }, never, never, false, never>;
}

/** sessionStorage key of the PiP's position */
declare const LI_PIP_POSITION_KEY = "li-pip-position";
/** "Session ended" shows this long, then the PiP goes */
declare const LI_PIP_ENDED_MS = 5000;
/** the kept position, or null; bad or missing data is ignored */
declare function liReadPipPosition(storage: Pick<Storage, 'getItem'> | null): LiPipPosition | null;
/**
 * The learner's PiP (learner spec §3.4): mounted once in the portal's app shell. It follows LiLearnerSession and shows
 * while a Live Interaction is open and its stage is not on screen — on another resource, the program page, or any
 * other page — so the learner sees the run's state without the player.
 *
 * Expand asks the host to go back (LiLearnerSession.expand$, and the expand output here); × asks to leave (§3.5) and
 * then closes the Live Interaction; Rejoin reconnects after "Connection lost". "Session ended" shows for 5 s. The
 * position is kept for the browser session. Without LiLearnerSession (the app did not provide it) it renders nothing.
 */
declare class LiPipComponent implements OnDestroy {
    readonly session: LiLearnerSession | null;
    private readonly dialog;
    private readonly telemetry;
    /** Expand: where to go back to, as the host gave it to the stage */
    readonly expand: EventEmitter<LiExpandRequest>;
    readonly labels: _sunbird_cb_live_interaction.LiPlayLabels;
    readonly position: _angular_core.WritableSignal<LiPipPosition>;
    readonly visible: _angular_core.Signal<boolean>;
    readonly view: _angular_core.Signal<_sunbird_cb_live_interaction.LiPipView>;
    readonly title: _angular_core.Signal<string>;
    readonly questionNumber: _angular_core.Signal<number>;
    readonly endsAt: _angular_core.Signal<string | number>;
    /**
     * The question's time limit, for the bar. A learner's QUESTION_PUSHED has endsAt but not timerSec (runtime spec
     * §4.9), so without it the time left when this push was first seen stands in (exact: the PiP lives in the shell and
     * sees every push arrive).
     */
    readonly timerSec: _angular_core.Signal<number>;
    readonly clockOffset: _angular_core.Signal<number>;
    /** the time left on each push and deadline when it was first seen */
    private firstSeen;
    private endedTimer;
    private readonly subs;
    /** "Session ended" for 5 s while shown, then the Live Interaction is closed */
    private readonly endedEffect;
    /** the telemetry object follows the open Live Interaction */
    private readonly contextEffect;
    constructor(session: LiLearnerSession | null, dialog: MatDialog, telemetry: LiTelemetry);
    ngOnDestroy(): void;
    onExpand(): void;
    /** ×: ask (§3.5); Leave closes the Live Interaction, so the PiP goes */
    onClose(): void;
    onRejoin(): void;
    onMoved(position: LiPipPosition): void;
    private clearEnded;
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiPipComponent, [{ optional: true; }, null, null]>;
    static ɵcmp: _angular_core.ɵɵComponentDeclaration<LiPipComponent, "sb-uic-li-pip", never, {}, { "expand": "expand"; }, never, never, false, never>;
}

/**
 * Live Interaction run time (screens spec §3): the shared presentational pieces, the socket state layer and the
 * containers, for the Program Coordinator page and the learner player. Independent of the consumption library: the
 * authoring question types it reads are copied into models/li-question.model.ts.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
declare class LiveInteractionPlayModule {
    static ɵfac: _angular_core.ɵɵFactoryDeclaration<LiveInteractionPlayModule, never>;
    static ɵmod: _angular_core.ɵɵNgModuleDeclaration<LiveInteractionPlayModule, [typeof LiCountUpDirective, typeof LiStatusPillComponent, typeof LiPersonRowComponent, typeof LiQrPanelComponent, typeof LiBannerComponent, typeof LiConfirmDialogComponent, typeof LiPlayHeaderComponent, typeof LiQuestionCardComponent, typeof LiOptionBarsComponent, typeof LiWordCloudComponent, typeof LiTextAnswersComponent, typeof LiResultsComponent, typeof LiCountdownComponent, typeof LiTimerControlComponent, typeof LiLiveResultsCardComponent, typeof LiQuestionListComponent, typeof LiReportQuestionComponent, typeof LiReportsComponent, typeof LiReportDownloadComponent, typeof LiAnswerInputComponent, typeof LiLeaveDialogComponent, typeof LiPipCardComponent, typeof LiCoordinatorComponent, typeof LiStageComponent, typeof LiParticipantComponent, typeof LiPipComponent], [typeof i27.CommonModule, typeof i28.MatDialogModule, typeof i29.MatIconModule, typeof i30.MatSnackBarModule], [typeof LiCountUpDirective, typeof LiStatusPillComponent, typeof LiPersonRowComponent, typeof LiQrPanelComponent, typeof LiBannerComponent, typeof LiConfirmDialogComponent, typeof LiPlayHeaderComponent, typeof LiQuestionCardComponent, typeof LiOptionBarsComponent, typeof LiWordCloudComponent, typeof LiTextAnswersComponent, typeof LiResultsComponent, typeof LiCountdownComponent, typeof LiTimerControlComponent, typeof LiLiveResultsCardComponent, typeof LiQuestionListComponent, typeof LiReportQuestionComponent, typeof LiReportsComponent, typeof LiReportDownloadComponent, typeof LiAnswerInputComponent, typeof LiLeaveDialogComponent, typeof LiPipCardComponent, typeof LiCoordinatorComponent, typeof LiStageComponent, typeof LiParticipantComponent, typeof LiPipComponent]>;
    static ɵinj: _angular_core.ɵɵInjectorDeclaration<LiveInteractionPlayModule>;
}

interface FakeRtsAutoJoin {
    /** a demo learner joins this often once the session is LIVE; default 3000 */
    everyMs?: number;
    /** stop after this many; default 12 */
    max?: number;
    /** names to use, in order; defaults to a built-in list */
    names?: string[];
}
interface FakeRtsSimulateAnswers {
    /** one connected learner answers this often while answers are open; default 1500 */
    everyMs?: number;
    /** 0 to 1, for a choice or a word; default a seeded generator, so a run repeats */
    random?: () => number;
}
/**
 * Demo tabs linked over a BroadcastChannel (one browser): the source is a full fake and posts every frame it emits;
 * a follower simulates nothing, says hello on connect (the source answers with its SESSION_STATE) and then emits
 * what it receives. The PC page makes the coordinator the source and the stage a follower.
 */
interface FakeRtsMirror {
    /** the BroadcastChannel name, e.g. 'li-demo-<rtsCode>' */
    channel: string;
    role: 'source' | 'follower';
}
/** what the linked demo tabs post to each other */
type FakeRtsMirrorMessage = {
    kind: 'li-fake-hello';
} | {
    kind: 'li-fake-frame';
    frame: RtsFrame;
};
interface FakeRtsOptions {
    role?: LiRole;
    roomId?: string;
    /** the first SESSION_STATE; default WAITING */
    status?: LiRunStatus;
    /** people already in the room, newest first */
    participants?: LiPerson[];
    /** frames and replies arrive after this many ms; 0 (default) delivers them synchronously */
    latencyMs?: number;
    /** requests never get a reply, so they time out (requestTimeoutMs) */
    holdRequests?: boolean;
    requestTimeoutMs?: number;
    /** a request for this event gets an ERROR reply with the code, e.g. { START_SESSION: 'NOT_LIVE' } */
    failWith?: Record<string, string>;
    /**
     * B5: also send coordinator sockets SESSION_STARTED and QUESTION_PUSHED (the RTS doc sends them to participants
     * only; the _RESULT tells the socket that asked)
     */
    coordinatorEvents?: boolean;
    /** demo mode: learners keep joining after launch (and some leave) */
    autoJoin?: FakeRtsAutoJoin | boolean;
    /** the controls the RTS doc lacks (B7, B8, B12, B14); a request for one that is off gets UNKNOWN_EVENT */
    features?: Partial<LiPlayFeatures>;
    /** after a push, the connected learners answer one by one, by question type, until answers close */
    simulateAnswers?: FakeRtsSimulateAnswers | boolean;
    /** PUSH_QUESTION_RESULT carries only {pushId, endsAt}, as the RTS doc has it (no questionId / questionIndex) */
    bareReplies?: boolean;
    /** link demo tabs: a source posts its frames, a follower plays them (see FakeRtsMirror) */
    mirror?: FakeRtsMirror;
    /** role PARTICIPANT: this socket's learner, for SUBMIT_ANSWER and myAnswer; default 'me' */
    selfUserId?: string;
    /**
     * The fake closes a timed question itself when its time runs out (default true), standing in for the coordinator's
     * STOP_ANSWERS TIMER. false behaves like the real server, which keeps no timer (protocol §8).
     */
    runTimer?: boolean;
    /**
     * the form's question ids in order (the stored UUIDs), to tell where a pushed questionId sits; without them a 'Q<n>' id
     * gives its place, and any other id the order it was first pushed in
     */
    questionIds?: string[];
}
/**
 * A scripted RTS connection that follows the RTS doc's rules without a backend (screens spec §4.4):
 * every connect counts a new pass and sends SESSION_STATE; START_SESSION, PUSH_QUESTION, STOP_ANSWERS,
 * RESUME_ANSWERS, SHOW_RESULTS, REVEAL_ANSWER and END_SESSION are answered, and HIDE_RESULTS / UPDATE_TIMER when
 * their feature is on; the timer closes answers; simulateAnswers plays the learners. emit() and simulateClose()
 * drive the rest. Swap it in with LI_RTS_CONNECTION_FACTORY. With mirror, demo tabs share one simulated room.
 *
 * With role PARTICIPANT it is a learner's socket in a simulated room: SUBMIT_ANSWER is answered (RECORDED or
 * NOT_RECORDED with the reason), SESSION_STATE carries myAnswer, and drive() plays the coordinator (START_SESSION,
 * PUSH_QUESTION, …), sending the learner the events the RTS doc sends participants. The room outlives the socket:
 * close() (Leave) keeps it running, frames are only delivered while connected, and destroy() stops it.
 */
declare class FakeRtsConnection implements RtsConnection {
    private readonly options;
    private readonly eventsSubject;
    private readonly stateSubject;
    private readonly closedSubject;
    readonly events$: rxjs.Observable<RtsFrame<any>>;
    readonly state$: rxjs.Observable<LiConnectionState>;
    readonly closed$: rxjs.Observable<RtsCloseInfo>;
    role: LiRole | null;
    rtsCode: string | null;
    /** the pass handed to the last connect, if any */
    connectJoin: RtsJoinResult | null;
    /** one per connect and reconnect */
    passCount: number;
    /** every request sent, LEAVE included */
    readonly sent: {
        event: string;
        requestId: string;
        data: any;
    }[];
    status: LiRunStatus;
    participants: LiPerson[];
    readonly roomId: string;
    /** role PARTICIPANT: who this socket is */
    readonly selfUserId: string;
    readonly features: LiPlayFeatures;
    private seq;
    private pushSeq;
    /** questionIds in the order they were first pushed, for ids the form list and 'Q<n>' cannot place */
    private readonly pushedIds;
    private autoJoinTimer;
    private autoJoined;
    private current;
    /** every pushed question, oldest first, kept with its answers after it closes and after END_SESSION (report) */
    private readonly runs;
    /** when END_SESSION ended the run */
    private endedAt;
    /** the questions that closed, oldest first (B14) */
    private readonly done;
    private expiryTimer;
    private answerTimer;
    private readonly random;
    private readonly timers;
    private readonly held;
    private mirrorChannel;
    constructor(options?: FakeRtsOptions);
    get state(): LiConnectionState;
    /** who is connected right now */
    get connected(): number;
    /** a mirror follower: it only plays what the source tab posts */
    get isFollower(): boolean;
    /** a learner's socket */
    get isParticipant(): boolean;
    /** the live question's id, or null */
    get currentPushId(): string | null;
    connect(rtsCode: string, join?: RtsJoinResult | null): void;
    retry(): void;
    request<T = any>(event: string, data?: any): Promise<RtsFrame<T>>;
    leave(): void;
    close(): void;
    /** stop the simulated room for good: every timer, and the socket */
    destroy(): void;
    /**
     * Play the coordinator in this room: the request runs as if a coordinator sent it (START_SESSION, PUSH_QUESTION,
     * STOP_ANSWERS, RESUME_ANSWERS, SHOW_RESULTS, REVEAL_ANSWER, END_SESSION, …) and this socket gets the events, not the
     * _RESULT. Returns the refusal code, or null when it went ahead.
     */
    drive(event: string, data?: any): string | null;
    /** the coordinator drops: PAUSED, COORDINATOR_AWAY */
    coordinatorAway(): void;
    /** the coordinator is back: LIVE, COORDINATOR_BACK */
    coordinatorBack(): void;
    /** role PARTICIPANT: this learner has an answer for the live question */
    get selfAnswered(): boolean;
    /** send any server frame as it is (ts and roomId filled in) */
    emit(frame: RtsFrame): void;
    /** a learner joins: PARTICIPANT_JOINED with the new connected count */
    addParticipant(person: Partial<LiPerson> & {
        userId: string;
        name: string;
    }): void;
    /** a learner leaves: PARTICIPANT_LEFT with the new connected count */
    removeParticipant(userId: string): void;
    /**
     * A learner answers the live question, as the server would see it: the counts, LIVE_STATS, LIVE_RESULTS,
     * LIVE_TEXT_ANSWERS for open-ended, and ANSWER_RECEIVED with the respondents feature. Ignored when answers are
     * closed or the learner already answered. choice: option positions; words: up to 3; text: open-ended.
     */
    submitAnswer(userId: string, answer: {
        choice?: number[];
        words?: string[];
        text?: string;
    }): boolean;
    /** the live timer runs out now: ANSWERS_STOPPED {reason: TIMER} */
    expireTimer(): void;
    /** the socket closes with this code; the fake reconnects (new pass, SESSION_STATE) like the real one */
    simulateClose(code: number): void;
    /** the run is over (SESSION_ENDED seen, or validate refused with RTS_RUN_ENDED): closed for good, no reconnect */
    simulateRunEnded(code?: number): void;
    /** the socket closes and every reconnect attempt fails, so the screen offers Retry */
    simulateUnreachable(code?: number): void;
    /** answer a held request (holdRequests) as the server would */
    releaseRequests(): void;
    /**
     * The run's report (B16), as the demo host serves it: one entry per pushed question (the latest push of a
     * question), in form order, with the responses, the counts / top 30 words / open-ended answers (no names), and for
     * a graded choice question how many answered correctly by the answer key (MULTI: exactly the correct set).
     */
    report(): LiReport;
    /**
     * Who responded to a question (B8), in answer order: with optionPosition, only who chose that option (choice
     * questions); without it, everyone. Empty for a question that was not pushed.
     */
    respondents(questionIndex: number, optionPosition?: number): LiPerson[];
    /** the full state, as sent after every connect */
    sessionState(): RtsFrame;
    private currentPushState;
    /** where a questionId sits in the form: the form's ids, then 'Q<n>', then the order it was first pushed in */
    private indexOfQuestion;
    /** by question index, the latest push of each question */
    private latestRuns;
    private reportQuestion;
    /** the push as QUESTION_PUSHED carries it; the answer key only for a coordinator */
    private pushPayload;
    private resultsOf;
    /** the answer key as option ids */
    private keyIds;
    private open;
    /** an error code for a request the fake refuses, or null to go ahead */
    private refusal;
    /** a request answered as the server would; sendReply false (drive): no _RESULT is sent. The refusal code, or null. */
    private answer;
    /**
     * This learner's SUBMIT_ANSWER: RECORDED, or NOT_RECORDED with the reason. choice holds option ids, which are the
     * positions here (the fake pushes plain texts).
     */
    private submitSelf;
    /** a valid timer in seconds from a request, or the fallback; null means no limit */
    private timerFrom;
    /** a new live question; the previous one closes (NEXT_QUESTION) */
    private push;
    /** set the timer from now; it closes answers when it runs out. paused: only remember the time */
    private setTimer;
    private stopAnswers;
    /** the live question closes for good: it goes to the completed list (B14) */
    private closeCurrent;
    /** simulateAnswers: the next connected learner who has not answered does, every everyMs, while answers are open */
    private startAnswering;
    /** a plausible answer: one option is the favourite, so a leader shows; words and texts from the demo lists */
    private simulatedAnswer;
    private stopAnswering;
    private clearExpiry;
    private startAutoJoin;
    private stopAutoJoin;
    /** a frame to this connection's listeners; a mirror source also posts it to the follower tabs */
    private send;
    /** the mirror's BroadcastChannel; nothing without a mirror or without BroadcastChannel */
    private openMirror;
    private closeMirror;
    private postMirror;
    /** source: a follower's hello gets the room as it is now; follower: the source's frames are played */
    private onMirrorMessage;
    private deliver;
    private later;
    private stopTimers;
    private rejectHeld;
    private nextRequestId;
}

interface LiLearnerScreenInput {
    /** a Live Interaction is open (LiLearnerSession.open) */
    open: boolean;
    joined: boolean;
    /** the host can look the status up before Join (B10) */
    statusLookup: boolean;
    /** from the lookup; null until it answers */
    preStatus: LiRunStatus | null;
    joinProblem: LiJoinProblem | null;
    /** the socket's state (RtsSessionStore) */
    state: Pick<LiPlayState, 'connection' | 'connectionProblem' | 'status' | 'push' | 'resultsShown' | 'revealed' | 'myAnswer'>;
    /** this learner's answer, as LiLearnerSession keeps it */
    submission: LiSubmission | null;
}
/** this learner has an answer on record for the live push */
declare function liHasAnswered(push: LiPush | null, submission: LiSubmission | null, myAnswer: LiPlayState['myAnswer']): boolean;
/** The stage's screen for the current state (§3.3 table, §5.3 machine) */
declare function liLearnerScreen(input: LiLearnerScreenInput): LiLearnerScreen;
/** The PiP's body for a stage screen (§3.4); null: no PiP for it */
declare function liPipView(screen: LiLearnerScreen, joined: boolean): LiPipView | null;
/** The answer form takes input: a question is open, the run is not paused and nothing is being sent */
declare function liCanAnswer(screen: LiLearnerScreen, status: LiRunStatus | null, submission: LiSubmission | null, pushId: string | null): boolean;
/** an answer worth sending for this question: the right field, within its limits */
declare function liAnswerValid(question: LiPlayQuestion | null, answer: LiAnswerValue | null): boolean;
/**
 * The SUBMIT_ANSWER data (cb-ext-rts-service RTS-WebSocket-Protocol.md §5.6): pushId plus choice (option ids, not
 * positions), words (one word) or text, by the question's type.
 */
declare function liSubmitAnswerBody(push: LiPush, answer: LiAnswerValue): any;
/**
 * SUBMIT_ANSWER_RESULT → RECORDED, or NOT_RECORDED with the reason. The protocol (§3.2, §5.6) puts the status on the
 * frame (status: RECORDED / NOT_RECORDED) and the reason in error.code; older shapes kept both in data.
 */
declare function liSubmissionResult(frame: any): {
    status: 'RECORDED' | 'NOT_RECORDED';
    reason?: string;
};
/** the error code of a failed validate / join call, wherever the platform envelope put it */
declare function liJoinErrorCode(error: any): string;
/** a refused join's reason (liJoinRefusal) */
type LiJoinRefusal = 'NOT_ENROLLED' | 'NOT_LIVE' | 'ENDED' | 'INVALID_CODE' | 'TOO_MANY';
/**
 * What a refused validate / join means for the learner (§1.2): not enrolled (403 RTS_NOT_ENROLLED / RTS_FORBIDDEN),
 * not started yet (409 RTS_SESSION_NOT_LIVE), over (409 RTS_RUN_ENDED / RTS_BATCH_CLOSED), a wrong join code (400
 * RTS_INVALID_CODE) or too many tries (429 RTS_TOO_MANY_REQUESTS); null: a passing problem (5xx, network) worth
 * retrying.
 */
declare function liJoinRefusal(error: any): LiJoinRefusal | null;
/** a join failure that means "not enrolled in this batch" */
declare function liIsNotEnrolled(error: any): boolean;

/**
 * The room key of a Live Interaction of a batch session, as the RTS service makes it (cb-ext-rts-service
 * RTS-WebSocket-Protocol.md §2): the first 22 characters of base64url(SHA-256("programId|batchId|sessionId|groupId")).
 * The coordinator, the stage and every learner get the same key, so they meet in one room. Uses the browser's
 * crypto.subtle, which needs a secure context (https, or localhost).
 */
declare function liRoomKey(ctx: LiContext): Promise<string>;
/** Who opens a query-mode socket: the signed-in user and the screen's fixed role */
interface LiQuerySocketIdentity {
    roomKey: string;
    userId: string;
    /** the user's name, from their profile */
    name?: string;
    role: LiRole;
    /** STAGE: the read-only stage view of a coordinator */
    view?: 'DECK' | 'STAGE';
}
/**
 * The socket URL with the room and the user in the query (RTS protocol §1.3):
 * `wss://<domain>/rts/ws?roomKey=…&userId=…&name=…&role=COORDINATOR|PARTICIPANT[&view=STAGE]`. No join pass.
 */
declare function liQuerySocketUrl(base: string, identity: LiQuerySocketIdentity): string;
/**
 * The learner host for query mode (socketMode 'query'): the "join code" is the room key, made from the context; there
 * is no join call and no status lookup (Join is offered, and Not started shows after joining if the coordinator has
 * not begun). A portal provides it as LI_LEARNER_HOST with LIVE_INTERACTION_PLAY_CONFIG { socketMode: 'query' }.
 */
declare function liQueryLearnerHost(): LiLearnerHost;

/**
 * The context as validate's path: `program/{programId}/batch/{batchId}/session/{sessionId}/groups/{groupId}`. A host
 * hands it out as the "join code" (getRtsCode) and posts to `<base>/<path>/validate`.
 */
declare function liValidatePath(ctx: LiContext): string;
/** the context back from liValidatePath; null when the string is not one */
declare function liContextFromValidatePath(path: string): LiContext | null;
/** The validate API's own path (ids in the body), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
declare const LI_VALIDATE_BODY_PATH = "/rts/v1/live-interaction/connect";
/**
 * The body of POST /rts/v1/live-interaction/connect: where it runs, the form (rtsQuestionGroupId) and the action; the
 * coordinator's calls also say the view, a learner's JOIN says the 6-digit code instead.
 */
interface LiValidateRequestBody {
    request: {
        programId: string;
        batchId: string;
        sessionId: string;
        rtsQuestionGroupId: string;
        action: 'LAUNCH' | 'JOIN';
        /** the coordinator's deck or stage view; not sent with a learner's JOIN */
        view?: 'DECK' | 'STAGE';
    };
}
/**
 * validate's body with the ids (LI_VALIDATE_BODY_PATH); action and view as liValidateBody, the view only for the
 * coordinator (a learner's JOIN has none). No rtsCode: the ids name the session, and a join code in the options
 * is never sent.
 */
declare function liValidateRequestBody(ctx: LiContext, options?: LiJoinOptions | null): LiValidateRequestBody;
/** validate's body: the action (LAUNCH for the coordinator's deck, JOIN otherwise) and the view */
declare function liValidateBody(options?: LiJoinOptions | null): {
    request: {
        action: 'LAUNCH' | 'JOIN';
        view: 'DECK' | 'STAGE';
    };
};
/** validate's response (the platform envelope, or its result) as the join result */
declare function liJoinResultFrom(body: any): RtsJoinResult;
/** a refused validate's message from the platform envelope (params.errmsg), or '' */
declare function liValidateErrorMessage(error: any): string;
/** the run's status from a successful validate: liveStatus, LIVE when it does not say (validate let the user in) */
declare function liRunStatusFromJoin(join: RtsJoinResult | null | undefined): LiRunStatus;
/**
 * The run's status from a refused validate: 409 RTS_SESSION_NOT_LIVE → WAITING, RTS_RUN_ENDED / RTS_BATCH_CLOSED →
 * ENDED, 400 RTS_INVALID_CODE → LIVE (a learner's status lookup sends no code, and the code is checked only once the
 * run is live); null when the refusal says nothing about the status (not enrolled, a passing failure).
 */
declare function liRunStatusFromRefusal(error: any): LiRunStatus | null;

/**
 * The body of PUSH_QUESTION (cb-ext-rts-service docs/RTS-WebSocket-Protocol.md §5.2): the question snapshot with
 * option objects and the answer key as option ids. The server derives GRADED / POLL from correctOptionIds and rejects
 * a mode that disagrees, so mode is sent to match.
 */
interface RtsPushQuestionBody {
    /** the question's stored id (a UUID), else 'Q<n>' (n its 1-based position); also in question.questionId */
    questionId: string;
    /** absent: no time limit (the server keeps no timer: the coordinator sends STOP_ANSWERS TIMER at 0) */
    timerSec?: number;
    /** the form's number of questions, so learners can tell the last one (passed on once the server supports it) */
    questionCount?: number;
    question: {
        questionId: string;
        type: LiQuestionType;
        /** choice questions only */
        mode?: 'GRADED' | 'POLL';
        text: string;
        /** SINGLE / MULTI only: 2 to 8, unique non-blank ids, each with text or an imageUrl */
        options?: {
            id: string;
            text: string;
            imageUrl?: string;
        }[];
        /** a graded choice question only; SINGLE has exactly one */
        correctOptionIds?: string[];
        /** TEXT: 1–100; WORD_CLOUD: 1–20 per word */
        maxChars?: number;
        /** WORD_CLOUD: words per answer; the learner form takes one word */
        maxWords?: number;
    };
}
/**
 * maxChars per free-text type: the question-group API's limits (rtsapi.limits.max-chars-by-type: TEXT 100,
 * WORD_CLOUD 20 per word), also the push's default when a question has none
 */
declare const LI_MAX_CHARS_LIMIT: Partial<Record<LiQuestionType, number>>;
/** a word-cloud answer is one word, with no spaces (the server's MAX_WORDS is 3; one is within it) */
declare const LI_MAX_WORDS = 1;
/** a question's words per answer: its maxWords within 1 – LI_MAX_WORDS, else LI_MAX_WORDS */
declare function liMaxWords(question: {
    maxWords?: number | null;
} | null | undefined): number;
/** 'Q3' for the third question (index 2): the id of a question that has no stored id */
declare function liQuestionId(index: number): string;
/** the question's id on the socket (protocol §5.2): its stored id (a UUID), else 'Q<n>' */
declare function liFormQuestionId(question: LiQuestion | null | undefined, index: number): string;
/**
 * The 0-based position of a question id: its place in the form's ids, when given, else from 'Q<n>' (2 for 'Q3');
 * null when unknown
 */
declare function liQuestionIndexFromId(questionId: string | null | undefined, formIds?: string[] | null): number | null;
/**
 * The push's 0-based position in the form: questionIndex (B14), else its questionId looked up in the form's ids
 * (or read from 'Q<n>'); null when unknown
 */
declare function liPushIndex(push: LiPush | null | undefined, formIds?: string[] | null): number | null;
/**
 * LiQuestion → PUSH_QUESTION (§5.2): option objects with the form's ids, the answer key as ids, questionId the
 * question's stored id (or 'Q<n>' when it has none)
 */
declare function liPushQuestionBody(question: LiQuestion, index: number, timerSec?: number | null, questionCount?: number | null): RtsPushQuestionBody;
/** an option image's URL when it is http(s) or a same-site path; null otherwise (javascript:, data:, …) */
declare function liSafeImageUrl(url: any): string | null;
/** rich text as plain text, e.g. for an image's alt */
declare function liPlainText(html: string | null | undefined): string;
/** an option image's alt: the option's text, or "Option {n}" for an image-only option (index 0-based) */
declare function liOptionImageAlt(text: string | null | undefined, index: number, label?: string): string;
/** options as {id, text, imageUrl?}: the form's own, or the position as the id for plain texts */
declare function liOptionsFrom(options: (LiOption | string)[] | null | undefined): LiOption[];
/** the answer key as option ids; numbers (and numeric strings that are not ids) are positions in options */
declare function liCorrectIds(options: LiOption[], correct: (number | string)[] | null | undefined): string[];
/** a question of the form, as the play screens show it */
declare function liPlayQuestionFrom(question: LiQuestion, index: number): LiPlayQuestion;
/**
 * A push as a question, for when the form does not have it (the learner, or a form that changed). Graded when the
 * push carries an answer key or says so.
 */
declare function liPlayQuestionFromPush(push: LiPush): LiPlayQuestion | null;
/** LIVE_RESULTS / RESULTS_SHOWN / currentPush.results → LiResults: counts per option, or the top words */
declare function liResultsFrom(raw: any): LiResults | null;
/** the counts lined up with the options: an array by position, or a map by option id or position */
declare function liOptionCounts(options: LiOption[], counts: LiResults['counts'] | null | undefined): number[];
/** LIVE_TEXT_ANSWERS.items[] / currentPush.textAnswers[] → LiTextAnswer, in the order given; null without text */
declare function liTextAnswerFrom(raw: any): LiTextAnswer | null;
/** a push frame's data → LiPush; null without a pushId */
declare function liPushFrom(raw: any): LiPush | null;
/** "00:12": elapsed time as mm:ss (hours roll into minutes) */
declare function liFormatElapsed(ms: number): string;
/** "0:30": a countdown as m:ss, rounded up so it reads 0:00 only at the end */
declare function liFormatCountdown(ms: number): string;

/** What the card reads from the store for the live question */
interface LiLiveCardValues {
    /** the live (or last) push; null before the first one */
    push: LiPush | null;
    /** LIVE or PAUSED */
    running: boolean;
    answersOpen: boolean;
    responded: number;
    /** learners connected */
    connected: number;
    results: LiResults | null;
    revealed: boolean;
    correct: string[] | null;
    /** newest first */
    textAnswers: LiTextAnswer[];
}
/** Everything else the card needs */
interface LiLiveCardOptions {
    labels: LiPlayLabels;
    endingSoonSec: number;
    /** the server clock's offset (LiClock.offsetMs) */
    clockOffset: number;
    /** the server's time now (LiClock.now()), for "00:12 ago" */
    now: number;
    /** false on the stage (R3): open-ended answers carry no names */
    showNames: boolean;
}
/** the store's values for the card; read inside a computed, so the card follows them */
declare function liLiveCardValues(store: RtsSessionStore): LiLiveCardValues;
/** "00:12 ago"; '' without a time */
declare function liElapsedAgo(time: number | string | null | undefined, now: number, labels: Pick<LiPlayLabels, 'elapsedAgo'>): string;
/** open-ended answers as cards: text, name (only with showNames), "00:12 ago" */
declare function liTextAnswerItems(answers: LiTextAnswer[], now: number, labels: Pick<LiPlayLabels, 'elapsedAgo'>, showNames?: boolean): LiTextAnswerItem[];
/** "Single choice · graded · 34 answered · 30s timer"; timerSec undefined leaves the timer out */
declare function liCardMeta(question: LiPlayQuestion | null, responded: number, timerSec: number | null | undefined, labels: LiPlayLabels): string;
/** the card with nothing run yet: empty bars, no status, no countdown; meta left empty */
declare function liEmptyCardState(question: LiPlayQuestion | null, joined: number, options: LiLiveCardOptions): LiLiveResultsCardState;
/**
 * The card for the live question: Live / Closed / Completed (after the end), the countdown, the results, the answer
 * key once revealed, the open-ended answers, and the meta line. Without a push, the empty card.
 */
declare function liLiveCardState(question: LiPlayQuestion | null, values: LiLiveCardValues, options: LiLiveCardOptions): LiLiveResultsCardState;

export { FakeRtsConnection, LIVE_INTERACTION_PLAY_CONFIG, LI_ICONS, LI_ICON_NAMESPACE, LI_JOIN_CODE_LENGTH, LI_LEARNER_HOST, LI_MAX_CHARS_LIMIT, LI_MAX_WORDS, LI_PIP_ENDED_MS, LI_PIP_KEY_STEP, LI_PIP_POSITION_KEY, LI_PLAY_DEFAULT_CONFIG, LI_PLAY_DEFAULT_ENDING_SOON_SEC, LI_PLAY_DEFAULT_FEATURES, LI_PLAY_DEFAULT_HEARTBEAT_MS, LI_PLAY_DEFAULT_LABELS, LI_PLAY_DEFAULT_RECONNECT, LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS, LI_PLAY_DEFAULT_STATUS_POLL_MS, LI_PLAY_DEFAULT_TIMER, LI_PLAY_HOST, LI_PLAY_INITIAL_STATE, LI_REPORT_DOWNLOAD_BODY_PATH, LI_REPORT_DOWNLOAD_TYPES, LI_REPORT_RESPONDENTS_BODY_PATH, LI_REPORT_SUMMARY_BODY_PATH, LI_RTS_CONNECTION_FACTORY, LI_RUN_MEMORY, LI_STAGE_MAX_TEXT_ANSWERS, LI_STATUS_PILL_TEXT, LI_TELEMETRY_ACTIONS, LI_TELEMETRY_MODULE, LI_TELEMETRY_OBJECT_TYPE, LI_VALIDATE_BODY_PATH, LI_WORD_COLOURS, LiAnswerInputComponent, LiBannerComponent, LiClock, LiConfirmDialogComponent, LiCoordinatorComponent, LiCountUpDirective, LiCountdownComponent, LiCurrentUser, LiIcons, LiLearnerSession, LiLeaveDialogComponent, LiLiveResultsCardComponent, LiOptionBarsComponent, LiParticipantComponent, LiPersonRowComponent, LiPipCardComponent, LiPipComponent, LiPlayHeaderComponent, LiQrPanelComponent, LiQuestionCardComponent, LiQuestionListComponent, LiReportDownloadComponent, LiReportQuestionComponent, LiReportsComponent, LiResultsComponent, LiRunMemory, LiStageChannel, LiStageComponent, LiStatusPillComponent, LiTelemetry, LiTextAnswersComponent, LiTimerControlComponent, LiWordCloudComponent, LiveInteractionPlayModule, RTS_CLOSE_ABNORMAL, RTS_CLOSE_FULL, RTS_CLOSE_GOING_AWAY, RTS_CLOSE_NORMAL, RTS_CLOSE_UNAUTHORIZED, RTS_ERROR_CLOSED, RTS_ERROR_NOT_CONNECTED, RTS_ERROR_TIMEOUT, RTS_STOP_CLOSE_CODES, RtsRequestError, RtsSessionStore, RtsSocketConnection, isRtsErrorFrame, liAnswerValid, liAskToLeave, liAssignWordColours, liBarRows, liCanAnswer, liCardMeta, liContextFromValidatePath, liCorrectIds, liElapsedAgo, liEmptyCardState, liFormQuestionId, liFormatCountdown, liFormatElapsed, liHasAnswered, liIconSvg, liInitials, liIsNotEnrolled, liJoinErrorCode, liJoinRefusal, liJoinResultFrom, liLearnerScreen, liLiveCardState, liLiveCardValues, liMaxWords, liMotionAllowed, liOptionCounts, liOptionImageAlt, liOptionsFrom, liPercent, liPersonFrom, liPipView, liPlainText, liPlayQuestionFrom, liPlayQuestionFromPush, liPlayReducer, liPlayUserFrom, liPushFrom, liPushIndex, liPushQuestionBody, liQueryLearnerHost, liQuerySocketUrl, liQuestionId, liQuestionIndexFromId, liQuestionTarget, liQuestionTypeLabel, liReadPipPosition, liReportDownloadBody, liReportErrorCode, liReportErrorMessage, liReportErrorWithBody, liReportFileName, liReportFromSummary, liReportPercentCorrect, liReportRefusal, liReportRespondentsBody, liReportSummaryBody, liReportTotal, liReportTypeLine, liReportsView, liRespondentsFrom, liResultsFrom, liRoomKey, liRunStatusFromJoin, liRunStatusFromRefusal, liSafeImageUrl, liSameContext, liSaveBlob, liSocketConnectionFactory, liSocketUrl, liSocketUrlWithPass, liStageChannelName, liSubmissionResult, liSubmitAnswerBody, liTabAction, liTextAnswerFrom, liTextAnswerItems, liToMillis, liValidateAction, liValidateBody, liValidateErrorMessage, liValidatePath, liValidateRequestBody, liWordCloudLayout, liWordColour, resolveLiPlayConfig, resolveLiPlayLabels, rtsFrameError };
export type { FakeRtsAutoJoin, FakeRtsMirror, FakeRtsMirrorMessage, FakeRtsOptions, FakeRtsSimulateAnswers, LiAnswerInputLabels, LiAnswerInputMode, LiAnswerItem, LiAnswerOptionView, LiAnswerValue, LiBannerTone, LiBarRow, LiBarTone, LiCloudWord, LiConfirmDialogData, LiConfirmDialogResult, LiConfirmDialogType, LiConnectionProblem, LiConnectionState, LiContext, LiCoordinatorBanner, LiCoordinatorTab, LiCountdownState, LiDeckPrimary, LiExpandRequest, LiGroupLiveStatus, LiJoinCodeProblem, LiJoinOptions, LiJoinProblem, LiJoinRefusal, LiLabelSource, LiLearnerHost, LiLearnerScreen, LiLearnerScreenInput, LiLeaveDialogData, LiLeaveDialogLabels, LiLiveCardOptions, LiLiveCardValues, LiLiveResultsCardLabels, LiLiveResultsCardState, LiLobbyRow, LiMyAnswer, LiNetworkEvents, LiOpenCoordinator, LiOpenResult, LiOpenStage, LiOption, LiPerson, LiPipCardLabels, LiPipPill, LiPipPosition, LiPipView, LiPlayConfig, LiPlayConfigInput, LiPlayError, LiPlayFeatures, LiPlayHeaderLabels, LiPlayHost, LiPlayLabels, LiPlayQuestion, LiPlayReconnectConfig, LiPlayState, LiPlayTimerConfig, LiPlayUser, LiPlayView, LiProgramInfo, LiPush, LiPushSummary, LiQuerySocketIdentity, LiQuestion, LiQuestionCardMode, LiQuestionGroupDetail, LiQuestionListLabels, LiQuestionMode, LiQuestionRunStatus, LiQuestionType, LiReport, LiReportAction, LiReportDownloadType, LiReportOptionRow, LiReportQuestion, LiReportRefusal, LiReportRunIds, LiReportsView, LiRespondentRow, LiRespondentsFilter, LiRespondentsLoader, LiRespondentsState, LiResults, LiRole, LiRtsConnectionDeps, LiRtsConnectionFactory, LiRunMemoryEntry, LiRunMemoryStorage, LiRunStatus, LiSessionDay, LiSocketMode, LiStageChip, LiStageMessage, LiStageScreen, LiStatusPillKind, LiSubmission, LiSubmissionStatus, LiTelemetryAction, LiTelemetryExtra, LiTelemetryScreen, LiTextAnswer, LiTextAnswerItem, LiTimerControlLabels, LiValidateRequestBody, RtsCloseInfo, RtsConnection, RtsFrame, RtsJoinResult, RtsPushQuestionBody, RtsSocketOptions, WebSocketLike };
