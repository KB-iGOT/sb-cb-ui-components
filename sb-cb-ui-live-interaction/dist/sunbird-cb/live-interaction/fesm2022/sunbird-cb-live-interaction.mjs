import * as i0 from '@angular/core';
import { Injectable, Input, ChangeDetectionStrategy, Component, EventEmitter, Output, InjectionToken, signal, computed, Optional, Inject, Directive, HostListener, effect, untracked, ViewChild, NgModule } from '@angular/core';
import * as i1 from '@angular/common';
import { CommonModule } from '@angular/common';
import * as i1$1 from '@angular/material/dialog';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import * as i2 from '@angular/material/icon';
import { MatIconModule } from '@angular/material/icon';
import * as i5 from '@angular/material/snack-bar';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { Subject, throwError, from, BehaviorSubject, Subscription, of, Observable } from 'rxjs';
import { distinctUntilChanged, take, map, catchError } from 'rxjs/operators';
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2';
import * as i2$1 from '@angular/platform-browser';

/** epoch ms from a number or an ISO date-time; null when there is none */
function liToMillis(value) {
    if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
        return null;
    }
    if (typeof value === 'number') {
        return isFinite(value) ? value : null;
    }
    const numeric = Number(value);
    if (isFinite(numeric)) {
        return numeric;
    }
    const parsed = Date.parse(value);
    return isNaN(parsed) ? null : parsed;
}
const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/**
 * The server clock (runtime spec §6.4): offset = ts − Date.now() on every frame, so countdowns and "1 min ago"
 * follow the server's time and not the device's.
 */
class LiClock {
    constructor() {
        this.offsetMs = 0;
    }
    /** from a frame's ts */
    update(ts) {
        const serverTime = liToMillis(ts);
        if (serverTime !== null) {
            this.offsetMs = serverTime - Date.now();
        }
    }
    /** the server's time now */
    now() {
        return Date.now() + this.offsetMs;
    }
    /** ms left until endsAt, never below 0; null when there is no limit */
    remaining(endsAt, now = this.now()) {
        const end = liToMillis(endsAt);
        return end === null ? null : Math.max(0, end - now);
    }
    /** "just now", "3 min ago", "2 hr ago", "1 d ago"; '' without a time */
    relative(time, labels, now = this.now()) {
        const at = liToMillis(time);
        if (at === null) {
            return '';
        }
        const elapsed = now - at;
        if (elapsed < MINUTE) {
            return labels.justNow;
        }
        if (elapsed < HOUR) {
            return labels.minutesAgo.replace('{n}', String(Math.floor(elapsed / MINUTE)));
        }
        if (elapsed < DAY) {
            return labels.hoursAgo.replace('{n}', String(Math.floor(elapsed / HOUR)));
        }
        return labels.daysAgo.replace('{n}', String(Math.floor(elapsed / DAY)));
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiClock, deps: [], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiClock }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiClock, decorators: [{
            type: Injectable
        }] });

function trimmed(value) {
    return typeof value === 'string' ? value.trim() : '';
}
/** the user from a utils-v2 profile; null without one, or without a userId */
function liPlayUserFrom(profile) {
    if (!profile || !profile.userId) {
        return null;
    }
    const fullName = [trimmed(profile.firstName), trimmed(profile.lastName)].filter(part => !!part).join(' ');
    const user = {
        userId: profile.userId,
        name: fullName || trimmed(profile.givenName) || trimmed(profile.userName),
    };
    const avatarUrl = trimmed(profile.profileImage);
    if (avatarUrl) {
        user.avatarUrl = avatarUrl;
    }
    return user;
}
/**
 * The current user, read from utils-v2's root ConfigurationsService.userProfile. Provided by each container.
 * null when there is no profile (or it has no userId), or no ConfigurationsService to read it from.
 */
class LiCurrentUser {
    constructor(injector) {
        this.injector = injector;
    }
    get() {
        try {
            const configurations = this.injector.get(ConfigurationsService, null);
            return liPlayUserFrom(configurations ? configurations.userProfile : null);
        }
        catch {
            return null;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCurrentUser, deps: [{ token: i0.Injector }], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCurrentUser }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCurrentUser, decorators: [{
            type: Injectable
        }], ctorParameters: () => [{ type: i0.Injector }] });

const QUESTION_TYPES = ['SINGLE', 'MULTI', 'TEXT', 'WORD_CLOUD'];
/**
 * maxChars per free-text type: the question-group API's limits (rtsapi.limits.max-chars-by-type: TEXT 100,
 * WORD_CLOUD 20 per word), also the push's default when a question has none
 */
const LI_MAX_CHARS_LIMIT = { TEXT: 100, WORD_CLOUD: 20 };
/** a word-cloud answer is one word, with no spaces (the server's MAX_WORDS is 3; one is within it) */
const LI_MAX_WORDS = 1;
/** a question's words per answer: its maxWords within 1 – LI_MAX_WORDS, else LI_MAX_WORDS */
function liMaxWords(question) {
    const words = question ? Number(question.maxWords) : NaN;
    return isFinite(words) && words >= 1 ? Math.min(Math.floor(words), LI_MAX_WORDS) : LI_MAX_WORDS;
}
function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
}
function isCount$1(value) {
    return isFiniteNumber(value) && value >= 0;
}
function isChoice(type) {
    return type === 'SINGLE' || type === 'MULTI';
}
/** 'Q3' for the third question (index 2): the id of a question that has no stored id */
function liQuestionId(index) {
    return `Q${index + 1}`;
}
/** the question's id on the socket (protocol §5.2): its stored id (a UUID), else 'Q<n>' */
function liFormQuestionId(question, index) {
    const id = question && typeof question.questionId === 'string' ? question.questionId.trim() : '';
    return id || liQuestionId(index);
}
/**
 * The 0-based position of a question id: its place in the form's ids, when given, else from 'Q<n>' (2 for 'Q3');
 * null when unknown
 */
function liQuestionIndexFromId(questionId, formIds) {
    const id = String(questionId || '').trim();
    if (id && formIds && formIds.length) {
        const found = formIds.indexOf(id);
        if (found >= 0) {
            return found;
        }
    }
    const match = /^Q(\d+)$/i.exec(id);
    if (!match) {
        return null;
    }
    const position = Number(match[1]);
    return position >= 1 ? position - 1 : null;
}
/**
 * The push's 0-based position in the form: questionIndex (B14), else its questionId looked up in the form's ids
 * (or read from 'Q<n>'); null when unknown
 */
function liPushIndex(push, formIds) {
    if (!push) {
        return null;
    }
    if (isCount$1(push.questionIndex)) {
        return Math.floor(push.questionIndex);
    }
    return liQuestionIndexFromId(push.questionId, formIds);
}
/** a timer in whole seconds, or undefined for no limit */
function timerSeconds(timerSec) {
    return isFiniteNumber(timerSec) && timerSec > 0 ? Math.round(timerSec) : undefined;
}
/**
 * LiQuestion → PUSH_QUESTION (§5.2): option objects with the form's ids, the answer key as ids, questionId the
 * question's stored id (or 'Q<n>' when it has none)
 */
function liPushQuestionBody(question, index, timerSec, questionCount) {
    const questionId = liFormQuestionId(question, index);
    const body = {
        questionId,
        question: { questionId, type: question.type, text: question.text || '' },
    };
    if (isCount$1(questionCount) && questionCount > 0) {
        body.questionCount = questionCount;
    }
    const seconds = timerSeconds(timerSec);
    if (seconds !== undefined) {
        body.timerSec = seconds;
    }
    if (isChoice(question.type)) {
        const options = liOptionsFrom(question.options);
        body.question.options = options.map(option => option.imageUrl
            ? { id: option.id, text: option.text, imageUrl: option.imageUrl }
            : { id: option.id, text: option.text });
        const correct = question.mode === 'POLL' ? [] : liCorrectIds(options, question.correctOptionIds || []);
        if (correct.length) {
            body.question.correctOptionIds = correct;
            body.question.mode = 'GRADED';
        }
        else {
            body.question.mode = 'POLL';
        }
    }
    else {
        // the creator's limit, within the type's; without one, the type's (the server's own default is higher)
        const limit = LI_MAX_CHARS_LIMIT[question.type];
        const given = isCount$1(question.maxChars) && question.maxChars > 0 ? Math.round(question.maxChars) : null;
        const maxChars = limit ? Math.min(limit, given || limit) : given;
        if (maxChars) {
            body.question.maxChars = maxChars;
        }
        if (question.type === 'WORD_CLOUD' && isCount$1(question.maxWords) && question.maxWords > 0) {
            body.question.maxWords = liMaxWords(question);
        }
    }
    return body;
}
/** an option image's URL when it is http(s) or a same-site path; null otherwise (javascript:, data:, …) */
function liSafeImageUrl(url) {
    const value = typeof url === 'string' ? url.trim() : '';
    return /^https?:\/\//i.test(value) || /^\/(?!\/)/.test(value) ? value : null;
}
/** rich text as plain text, e.g. for an image's alt */
function liPlainText(html) {
    return String(html || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}
/** an option image's alt: the option's text, or "Option {n}" for an image-only option (index 0-based) */
function liOptionImageAlt(text, index, label = 'Option {n}') {
    return liPlainText(text) || label.replace('{n}', String(index + 1));
}
/** options as {id, text, imageUrl?}: the form's own, or the position as the id for plain texts */
function liOptionsFrom(options) {
    return (Array.isArray(options) ? options : []).map((option, index) => {
        if (option && typeof option === 'object') {
            const view = { id: String(option.id !== undefined && option.id !== null ? option.id : index), text: option.text || '' };
            const imageUrl = liSafeImageUrl(option.imageUrl);
            if (imageUrl) {
                view.imageUrl = imageUrl;
            }
            return view;
        }
        return { id: String(index), text: option === undefined || option === null ? '' : String(option) };
    });
}
/** the answer key as option ids; numbers (and numeric strings that are not ids) are positions in options */
function liCorrectIds(options, correct) {
    if (!Array.isArray(correct)) {
        return [];
    }
    const ids = [];
    correct.forEach(value => {
        const text = String(value);
        let id = null;
        if (options.some(option => option.id === text)) {
            id = text;
        }
        else if (/^\d+$/.test(text) && Number(text) < options.length) {
            id = options[Number(text)].id;
        }
        else if (!options.length) {
            id = text;
        }
        if (id !== null && ids.indexOf(id) < 0) {
            ids.push(id);
        }
    });
    return ids;
}
/** a question of the form, as the play screens show it */
function liPlayQuestionFrom(question, index) {
    const options = isChoice(question.type) ? liOptionsFrom(question.options) : [];
    const correctIds = question.mode === 'POLL' ? [] : liCorrectIds(options, question.correctOptionIds || []);
    const view = {
        index,
        questionId: liFormQuestionId(question, index),
        type: question.type,
        text: question.text || '',
        options,
        correctIds,
        graded: isChoice(question.type) && question.mode !== 'POLL' && correctIds.length > 0,
    };
    if (question.mode) {
        view.mode = question.mode;
    }
    if (isCount$1(question.maxChars)) {
        view.maxChars = question.maxChars;
    }
    if (isCount$1(question.maxWords) && question.maxWords > 0) {
        view.maxWords = liMaxWords(question);
    }
    return view;
}
/**
 * A push as a question, for when the form does not have it (the learner, or a form that changed). Graded when the
 * push carries an answer key or says so.
 */
function liPlayQuestionFromPush(push) {
    const type = QUESTION_TYPES.indexOf(push.type) >= 0 ? push.type : null;
    if (!type) {
        return null;
    }
    const index = liPushIndex(push);
    const options = isChoice(type) ? liOptionsFrom(push.options) : [];
    // the protocol's correctOptionIds (§6.1, after the reveal or for a coordinator); correct from older shapes
    const key = Array.isArray(push.correctOptionIds) ? push.correctOptionIds : Array.isArray(push.correct) ? push.correct : [];
    const correctIds = liCorrectIds(options, key);
    const graded = isChoice(type) && push.mode !== 'POLL' && (push.graded === true || correctIds.length > 0);
    const view = {
        index: index === null ? -1 : index,
        questionId: push.questionId || (index === null ? '' : liQuestionId(index)),
        type,
        text: push.text || '',
        options,
        correctIds,
        graded,
    };
    if (push.mode) {
        view.mode = push.mode;
    }
    if (isCount$1(push.maxChars)) {
        view.maxChars = push.maxChars;
    }
    if (isCount$1(push.maxWords) && push.maxWords > 0) {
        view.maxWords = liMaxWords(push);
    }
    return view;
}
/** a word-cloud entry from [word, count], {word, count} or {text, count} */
function wordEntry(raw) {
    if (Array.isArray(raw) && raw.length >= 2 && isCount$1(Number(raw[1]))) {
        return [String(raw[0]), Number(raw[1])];
    }
    if (raw && typeof raw === 'object') {
        const word = raw.word !== undefined ? raw.word : raw.text;
        const count = Number(raw.count !== undefined ? raw.count : raw.value);
        if (word !== undefined && word !== null && isCount$1(count)) {
            return [String(word), count];
        }
    }
    return null;
}
/** {word: count} or a list of entries */
function wordsFrom(raw) {
    if (Array.isArray(raw)) {
        return raw.map(wordEntry).filter((entry) => !!entry && !!entry[0]);
    }
    if (raw && typeof raw === 'object') {
        return Object.keys(raw).filter(word => isCount$1(Number(raw[word]))).map(word => [word, Number(raw[word])]);
    }
    return null;
}
/** LIVE_RESULTS / RESULTS_SHOWN / currentPush.results → LiResults: counts per option, or the top words */
function liResultsFrom(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const source = raw.results && typeof raw.results === 'object' && !Array.isArray(raw.results) ? raw.results : raw;
    const results = {};
    if (isCount$1(source.total)) {
        results.total = source.total;
    }
    if (Array.isArray(source.counts)) {
        results.counts = source.counts.map((count) => isCount$1(Number(count)) ? Number(count) : 0);
    }
    else if (source.counts && typeof source.counts === 'object') {
        const counts = {};
        Object.keys(source.counts).forEach(key => {
            counts[key] = isCount$1(Number(source.counts[key])) ? Number(source.counts[key]) : 0;
        });
        results.counts = counts;
    }
    const words = wordsFrom(source.top !== undefined ? source.top : source.words);
    if (words) {
        results.words = words;
    }
    return results.total === undefined && results.counts === undefined && results.words === undefined ? null : results;
}
/** the counts lined up with the options: an array by position, or a map by option id or position */
function liOptionCounts(options, counts) {
    if (Array.isArray(counts)) {
        return options.map((_option, index) => isCount$1(counts[index]) ? counts[index] : 0);
    }
    if (counts && typeof counts === 'object') {
        return options.map((option, index) => {
            const value = counts[option.id] !== undefined ? counts[option.id] : counts[String(index)];
            return isCount$1(value) ? value : 0;
        });
    }
    return options.map(() => 0);
}
/** LIVE_TEXT_ANSWERS.items[] / currentPush.textAnswers[] → LiTextAnswer, in the order given; null without text */
function liTextAnswerFrom(raw) {
    if (!raw || typeof raw !== 'object' || raw.text === undefined || raw.text === null) {
        return null;
    }
    const answer = { text: String(raw.text) };
    if (raw.userId !== undefined && raw.userId !== null) {
        answer.userId = String(raw.userId);
    }
    if (typeof raw.name === 'string' && raw.name) {
        answer.name = raw.name;
    }
    if (raw.answeredAt !== undefined && raw.answeredAt !== null && raw.answeredAt !== '') {
        answer.answeredAt = raw.answeredAt;
    }
    return answer;
}
/** a push frame's data → LiPush; null without a pushId */
function liPushFrom(raw) {
    if (!raw || typeof raw !== 'object' || raw.pushId === undefined || raw.pushId === null) {
        return null;
    }
    const question = raw.question && typeof raw.question === 'object' ? raw.question : {};
    const push = {
        ...question,
        ...raw,
        pushId: String(raw.pushId),
        answersOpen: raw.answersOpen !== false,
    };
    delete push.question;
    if (!isCount$1(push.questionIndex)) {
        const index = liQuestionIndexFromId(push.questionId);
        if (index !== null) {
            push.questionIndex = index;
        }
        else {
            delete push.questionIndex;
        }
    }
    return push;
}
/** "00:12": elapsed time as mm:ss (hours roll into minutes) */
function liFormatElapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes < 10 ? '0' : ''}${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}
/** "0:30": a countdown as m:ss, rounded up so it reads 0:00 only at the end */
function liFormatCountdown(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

/** default text; a host's labels come in through the label input */
const LI_STATUS_PILL_TEXT = {
    live: 'Live',
    paused: 'Paused',
    ended: 'Ended',
    waiting: 'Not started',
    completed: 'Completed',
    showing: 'Currently Showing',
    joined: 'Joined',
    left: 'Left',
    responded: 'responded',
};
/** A status chip (screens spec §3.3): Live, Paused, Ended, Completed, Currently Showing, Joined, Left, N responded */
class LiStatusPillComponent {
    constructor() {
        this.kind = 'live';
        /** overrides the default text */
        this.label = null;
        /** 'responded' only: "N responded" */
        this.count = null;
    }
    get text() {
        const label = this.label || LI_STATUS_PILL_TEXT[this.kind] || '';
        return this.kind === 'responded' ? `${this.count || 0} ${label}` : label;
    }
    get dot() {
        return this.kind === 'live' || this.kind === 'responded';
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStatusPillComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiStatusPillComponent, isStandalone: false, selector: "sb-uic-li-status-pill", inputs: { kind: "kind", label: "label", count: "count" }, ngImport: i0, template: "<span class=\"li-pill\" [ngClass]=\"'li-pill--' + kind\">\n  <span *ngIf=\"dot\" class=\"li-pill-dot\" aria-hidden=\"true\"></span>{{ text }}\n</span>\n", styles: [":host{display:inline-flex}.li-pill{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:600;line-height:1;white-space:nowrap;transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-pill{animation:none!important;transition:none!important}}.li-pill-dot{width:6px;height:6px;border-radius:50%;background:currentColor}.li-pill--live,.li-pill--responded{color:var(--li-live, #d93025);background:var(--li-live-bg, #fdecea)}.li-pill--paused{color:var(--li-paused, #b26a00);background:var(--li-paused-bg, #fff4e5)}.li-pill--ended,.li-pill--waiting{color:var(--li-ended, #4d4d4d);background:var(--li-ended-bg, #ededed)}.li-pill--completed{color:var(--li-completed, #1e8a2e);background:var(--li-completed-bg, #e8f5e9)}.li-pill--showing{color:var(--li-showing, #f29100);background:var(--li-showing-bg, #fff4e5)}.li-pill--joined{color:var(--li-joined, #1e8a2e);background:var(--li-joined-bg, #e8f5e9)}.li-pill--left{color:var(--li-left, #6b6b6b);background:var(--li-left-bg, #ededed)}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStatusPillComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-status-pill', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<span class=\"li-pill\" [ngClass]=\"'li-pill--' + kind\">\n  <span *ngIf=\"dot\" class=\"li-pill-dot\" aria-hidden=\"true\"></span>{{ text }}\n</span>\n", styles: [":host{display:inline-flex}.li-pill{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:600;line-height:1;white-space:nowrap;transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-pill{animation:none!important;transition:none!important}}.li-pill-dot{width:6px;height:6px;border-radius:50%;background:currentColor}.li-pill--live,.li-pill--responded{color:var(--li-live, #d93025);background:var(--li-live-bg, #fdecea)}.li-pill--paused{color:var(--li-paused, #b26a00);background:var(--li-paused-bg, #fff4e5)}.li-pill--ended,.li-pill--waiting{color:var(--li-ended, #4d4d4d);background:var(--li-ended-bg, #ededed)}.li-pill--completed{color:var(--li-completed, #1e8a2e);background:var(--li-completed-bg, #e8f5e9)}.li-pill--showing{color:var(--li-showing, #f29100);background:var(--li-showing-bg, #fff4e5)}.li-pill--joined{color:var(--li-joined, #1e8a2e);background:var(--li-joined-bg, #e8f5e9)}.li-pill--left{color:var(--li-left, #6b6b6b);background:var(--li-left-bg, #ededed)}\n"] }]
        }], propDecorators: { kind: [{
                type: Input
            }], label: [{
                type: Input
            }], count: [{
                type: Input
            }] } });

/** "Single choice", "Multiple choice", "Open-ended", "Word cloud" */
function liQuestionTypeLabel(question, labels) {
    switch (question ? question.type : null) {
        case 'SINGLE': return labels.typeSingle;
        case 'MULTI': return labels.typeMulti;
        case 'TEXT': return labels.typeText;
        case 'WORD_CLOUD': return labels.typeWordCloud;
        default: return '';
    }
}
/**
 * "Questions learners will see" (screens spec §2.3): one row per question with a chevron, the Q badge (filled for
 * the cursor), the type and the question text (clamped), and a Completed / Currently Showing chip. Clicking a row
 * selects it; the chevron opens its options read-only. The answer key is not shown, as the tab may be shared.
 */
class LiQuestionListComponent {
    constructor() {
        this.questions = [];
        /** the selected question's index */
        this.cursor = null;
        /** by question index */
        this.statuses = [];
        this.expandable = true;
        this.labels = {
            typeSingle: 'Single choice',
            typeMulti: 'Multiple choice',
            typeText: 'Open-ended',
            typeWordCloud: 'Word cloud',
            currentlyShowing: 'Currently Showing',
            completed: 'Completed',
            showOptions: 'Show options',
            hideOptions: 'Hide options',
            textAnswerHint: 'Learners type their answer',
            wordCloudHint: 'Learners answer in one word',
        };
        /** a question index was clicked */
        this.questionSelect = new EventEmitter();
        this.expanded = new Set();
    }
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text, index) {
        return liOptionImageAlt(text, index, this.labels.optionImageAlt || 'Option {n}');
    }
    ngOnChanges(changes) {
        if (changes['questions'] && !changes['questions'].firstChange) {
            const size = (this.questions || []).length;
            Array.from(this.expanded).filter(index => index >= size).forEach(index => this.expanded.delete(index));
        }
    }
    typeLabel(question) {
        return liQuestionTypeLabel(question, this.labels);
    }
    statusOf(index) {
        return (this.statuses || [])[index] || null;
    }
    chipLabel(status) {
        return status === 'showing' ? this.labels.currentlyShowing : this.labels.completed;
    }
    isExpanded(index) {
        return this.expanded.has(index);
    }
    toggle(index, event) {
        if (event) {
            event.stopPropagation();
        }
        if (this.expanded.has(index)) {
            this.expanded.delete(index);
        }
        else {
            this.expanded.add(index);
        }
    }
    pick(index) {
        this.questionSelect.emit(index);
    }
    trackByIndex(_index, question) {
        return question.index;
    }
    trackByOption(_index, option) {
        return option.id;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQuestionListComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiQuestionListComponent, isStandalone: false, selector: "sb-uic-li-question-list", inputs: { questions: "questions", cursor: "cursor", statuses: "statuses", expandable: "expandable", labels: "labels" }, outputs: { questionSelect: "questionSelect" }, usesOnChanges: true, ngImport: i0, template: "<ol class=\"li-qlist\">\n  <li *ngFor=\"let question of questions; trackBy: trackByIndex\" class=\"li-qrow\"\n    [class.li-qrow--cursor]=\"question.index === cursor\" [class.li-qrow--open]=\"isExpanded(question.index)\"\n    [attr.data-index]=\"question.index\">\n    <div class=\"li-qrow-head\" role=\"button\" tabindex=\"0\" [attr.aria-current]=\"question.index === cursor ? 'true' : null\"\n      (click)=\"pick(question.index)\" (keydown.enter)=\"pick(question.index)\" (keydown.space)=\"$event.preventDefault(); pick(question.index)\">\n      <button *ngIf=\"expandable\" type=\"button\" class=\"li-icon-btn li-qrow-toggle\"\n        [attr.aria-expanded]=\"isExpanded(question.index)\"\n        [attr.aria-label]=\"isExpanded(question.index) ? labels.hideOptions : labels.showOptions\"\n        (click)=\"toggle(question.index, $event)\" (keydown.enter)=\"$event.stopPropagation()\"\n        (keydown.space)=\"$event.stopPropagation()\">\n        <mat-icon aria-hidden=\"true\">{{ isExpanded(question.index) ? 'expand_less' : 'expand_more' }}</mat-icon>\n      </button>\n      <span class=\"li-qbadge\" [class.li-qbadge--filled]=\"question.index === cursor\">Q{{ question.index + 1 }}</span>\n      <span class=\"li-qrow-main\">\n        <span class=\"li-qrow-type\">{{ typeLabel(question) }}</span>\n        <span class=\"li-qrow-text\" [innerHTML]=\"question.text\"></span>\n      </span>\n      <sb-uic-li-status-pill *ngIf=\"statusOf(question.index) as status\" class=\"li-qrow-chip\" [kind]=\"status\"\n        [label]=\"chipLabel(status)\">\n      </sb-uic-li-status-pill>\n    </div>\n    <div *ngIf=\"isExpanded(question.index)\" class=\"li-qrow-body\">\n      <ng-container *ngIf=\"question.type === 'SINGLE' || question.type === 'MULTI'; else freeText\">\n        <label *ngFor=\"let option of question.options; let i = index; trackBy: trackByOption\" class=\"li-choice li-qrow-option\">\n          <input [type]=\"question.type === 'SINGLE' ? 'radio' : 'checkbox'\" disabled\n            [attr.name]=\"'li-q-' + question.index\">\n          <span class=\"li-qrow-option-body\">\n            <span [innerHTML]=\"option.text\"></span>\n            <img *ngIf=\"option.imageUrl\" class=\"li-option-img\" [src]=\"option.imageUrl\" [alt]=\"imageAlt(option.text, i)\" loading=\"lazy\" />\n          </span>\n        </label>\n      </ng-container>\n      <ng-template #freeText>\n        <p class=\"li-qrow-hint\">{{ question.type === 'WORD_CLOUD' ? labels.wordCloudHint : labels.textAnswerHint }}</p>\n      </ng-template>\n    </div>\n  </li>\n</ol>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-qlist{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-qrow{border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);transition-property:border-color,box-shadow;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qrow{animation:none!important;transition:none!important}}.li-qrow.li-qrow--cursor{border-color:var(--li-primary, #1b4ca1);box-shadow:0 0 0 1px var(--li-primary, #1b4ca1)}.li-qrow-head{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;cursor:pointer;outline:none}.li-qrow-head:focus-visible{box-shadow:inset 0 0 0 2px var(--li-primary, #1b4ca1);border-radius:8px}.li-qbadge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:24px;padding:0 6px;border:1px solid var(--li-primary, #1b4ca1);border-radius:6px;background:var(--li-surface, #ffffff);font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qbadge{animation:none!important;transition:none!important}}.li-qbadge.li-qbadge--filled{background:var(--li-primary, #1b4ca1);color:#fff}.li-qbadge{margin-top:2px}.li-qrow-main{display:flex;flex:1 1 auto;flex-direction:column;gap:2px;min-width:0}.li-qrow-type{font-size:11px;font-weight:600;line-height:14px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qrow-text{font-size:14px;font-weight:600;line-height:20px;display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow-wrap:anywhere}.li-qrow-text ::ng-deep p{margin:0}.li-qrow-text ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-qrow-chip{flex:0 0 auto;margin-top:2px}.li-qrow-body{display:flex;flex-direction:column;gap:8px;padding:0 12px 12px 86px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qrow-body{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qrow-option span{overflow-wrap:anywhere}.li-qrow-option span ::ng-deep p{margin:0}.li-qrow-option span ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-qrow-hint{margin:0;font-size:12px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qrow-option-body{display:flex;flex-direction:column;min-width:0}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;max-height:80px}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiStatusPillComponent, selector: "sb-uic-li-status-pill", inputs: ["kind", "label", "count"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQuestionListComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-question-list', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<ol class=\"li-qlist\">\n  <li *ngFor=\"let question of questions; trackBy: trackByIndex\" class=\"li-qrow\"\n    [class.li-qrow--cursor]=\"question.index === cursor\" [class.li-qrow--open]=\"isExpanded(question.index)\"\n    [attr.data-index]=\"question.index\">\n    <div class=\"li-qrow-head\" role=\"button\" tabindex=\"0\" [attr.aria-current]=\"question.index === cursor ? 'true' : null\"\n      (click)=\"pick(question.index)\" (keydown.enter)=\"pick(question.index)\" (keydown.space)=\"$event.preventDefault(); pick(question.index)\">\n      <button *ngIf=\"expandable\" type=\"button\" class=\"li-icon-btn li-qrow-toggle\"\n        [attr.aria-expanded]=\"isExpanded(question.index)\"\n        [attr.aria-label]=\"isExpanded(question.index) ? labels.hideOptions : labels.showOptions\"\n        (click)=\"toggle(question.index, $event)\" (keydown.enter)=\"$event.stopPropagation()\"\n        (keydown.space)=\"$event.stopPropagation()\">\n        <mat-icon aria-hidden=\"true\">{{ isExpanded(question.index) ? 'expand_less' : 'expand_more' }}</mat-icon>\n      </button>\n      <span class=\"li-qbadge\" [class.li-qbadge--filled]=\"question.index === cursor\">Q{{ question.index + 1 }}</span>\n      <span class=\"li-qrow-main\">\n        <span class=\"li-qrow-type\">{{ typeLabel(question) }}</span>\n        <span class=\"li-qrow-text\" [innerHTML]=\"question.text\"></span>\n      </span>\n      <sb-uic-li-status-pill *ngIf=\"statusOf(question.index) as status\" class=\"li-qrow-chip\" [kind]=\"status\"\n        [label]=\"chipLabel(status)\">\n      </sb-uic-li-status-pill>\n    </div>\n    <div *ngIf=\"isExpanded(question.index)\" class=\"li-qrow-body\">\n      <ng-container *ngIf=\"question.type === 'SINGLE' || question.type === 'MULTI'; else freeText\">\n        <label *ngFor=\"let option of question.options; let i = index; trackBy: trackByOption\" class=\"li-choice li-qrow-option\">\n          <input [type]=\"question.type === 'SINGLE' ? 'radio' : 'checkbox'\" disabled\n            [attr.name]=\"'li-q-' + question.index\">\n          <span class=\"li-qrow-option-body\">\n            <span [innerHTML]=\"option.text\"></span>\n            <img *ngIf=\"option.imageUrl\" class=\"li-option-img\" [src]=\"option.imageUrl\" [alt]=\"imageAlt(option.text, i)\" loading=\"lazy\" />\n          </span>\n        </label>\n      </ng-container>\n      <ng-template #freeText>\n        <p class=\"li-qrow-hint\">{{ question.type === 'WORD_CLOUD' ? labels.wordCloudHint : labels.textAnswerHint }}</p>\n      </ng-template>\n    </div>\n  </li>\n</ol>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-qlist{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-qrow{border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);transition-property:border-color,box-shadow;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qrow{animation:none!important;transition:none!important}}.li-qrow.li-qrow--cursor{border-color:var(--li-primary, #1b4ca1);box-shadow:0 0 0 1px var(--li-primary, #1b4ca1)}.li-qrow-head{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;cursor:pointer;outline:none}.li-qrow-head:focus-visible{box-shadow:inset 0 0 0 2px var(--li-primary, #1b4ca1);border-radius:8px}.li-qbadge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:24px;padding:0 6px;border:1px solid var(--li-primary, #1b4ca1);border-radius:6px;background:var(--li-surface, #ffffff);font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qbadge{animation:none!important;transition:none!important}}.li-qbadge.li-qbadge--filled{background:var(--li-primary, #1b4ca1);color:#fff}.li-qbadge{margin-top:2px}.li-qrow-main{display:flex;flex:1 1 auto;flex-direction:column;gap:2px;min-width:0}.li-qrow-type{font-size:11px;font-weight:600;line-height:14px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qrow-text{font-size:14px;font-weight:600;line-height:20px;display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow-wrap:anywhere}.li-qrow-text ::ng-deep p{margin:0}.li-qrow-text ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-qrow-chip{flex:0 0 auto;margin-top:2px}.li-qrow-body{display:flex;flex-direction:column;gap:8px;padding:0 12px 12px 86px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qrow-body{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qrow-option span{overflow-wrap:anywhere}.li-qrow-option span ::ng-deep p{margin:0}.li-qrow-option span ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-qrow-hint{margin:0;font-size:12px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qrow-option-body{display:flex;flex-direction:column;min-width:0}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;max-height:80px}\n"] }]
        }], propDecorators: { questions: [{
                type: Input
            }], cursor: [{
                type: Input
            }], statuses: [{
                type: Input
            }], expandable: [{
                type: Input
            }], labels: [{
                type: Input
            }], questionSelect: [{
                type: Output
            }] } });

/** the store's values for the card; read inside a computed, so the card follows them */
function liLiveCardValues(store) {
    return {
        push: store.push(),
        running: store.isRunning(),
        answersOpen: store.answersOpen(),
        responded: store.responded(),
        connected: store.connected(),
        results: store.results(),
        revealed: store.revealed(),
        correct: store.correct(),
        textAnswers: store.textAnswers(),
    };
}
/** "00:12 ago"; '' without a time */
function liElapsedAgo(time, now, labels) {
    const at = liToMillis(time);
    return at === null ? '' : labels.elapsedAgo.replace('{t}', liFormatElapsed(now - at));
}
/** open-ended answers as cards: text, name (only with showNames), "00:12 ago" */
function liTextAnswerItems(answers, now, labels, showNames = true) {
    return answers.map(answer => ({
        text: answer.text,
        name: showNames ? answer.name || null : null,
        at: liElapsedAgo(answer.answeredAt, now, labels) || null,
    }));
}
/** "Single choice · graded · 34 answered · 30s timer"; timerSec undefined leaves the timer out */
function liCardMeta(question, responded, timerSec, labels) {
    if (!question) {
        return '';
    }
    const parts = [liQuestionTypeLabel(question, labels)];
    if (question.type === 'SINGLE' || question.type === 'MULTI') {
        parts[0] = `${parts[0]} · ${question.graded ? labels.graded : labels.poll}`;
    }
    parts.push(`${responded} ${labels.answered}`);
    if (timerSec !== undefined) {
        parts.push(timerSec ? labels.timerMeta.replace('{n}', String(timerSec)) : labels.noTimeLimit);
    }
    return parts.filter(Boolean).join(' · ');
}
/** the card with nothing run yet: empty bars, no status, no countdown; meta left empty */
function liEmptyCardState(question, joined, options) {
    return {
        question,
        responded: 0,
        status: null,
        meta: '',
        showCountdown: false,
        endsAt: null,
        clockOffset: options.clockOffset,
        closed: true,
        endingSoonSec: options.endingSoonSec,
        results: null,
        revealed: false,
        correctIds: question ? question.correctIds : [],
        textItems: [],
        showNames: options.showNames,
        joined,
        resultsClosed: false,
    };
}
/**
 * The card for the live question: Live / Closed / Completed (after the end), the countdown, the results, the answer
 * key once revealed, the open-ended answers, and the meta line. Without a push, the empty card.
 */
function liLiveCardState(question, values, options) {
    const labels = options.labels;
    const state = liEmptyCardState(question, values.connected, options);
    if (!values.push) {
        return state;
    }
    const push = values.push;
    const open = values.answersOpen;
    const correct = liCorrectIds(question ? question.options : [], values.correct);
    Object.assign(state, {
        responded: values.responded,
        status: !values.running ? { kind: 'completed', label: labels.completed }
            : open ? { kind: 'live', label: labels.live }
                : { kind: 'ended', label: labels.answersClosed },
        showCountdown: true,
        endsAt: push.endsAt === undefined ? null : push.endsAt,
        closed: !open,
        results: values.results,
        revealed: values.revealed,
        correctIds: correct.length ? correct : state.correctIds,
        textItems: liTextAnswerItems(values.textAnswers, options.now, labels, options.showNames),
        resultsClosed: !open,
    });
    state.meta = liCardMeta(question, state.responded, push.timerSec, labels);
    return state;
}

/** The channel name for a join code */
function liStageChannelName(rtsCode) {
    return `li-${rtsCode}`;
}
/**
 * BroadcastChannel('li-<rtsCode>') between the coordinator and stage tabs of one browser (screens spec §3.4).
 * View-only commands (SHOW_QR, SHOW_LIVE) that do not belong on the server. Without BroadcastChannel it does
 * nothing, and post() says so.
 */
class LiStageChannel {
    constructor() {
        this.channel = null;
        this.rtsCode = null;
        this.messagesSubject = new Subject();
        /** commands from the other tab */
        this.messages$ = this.messagesSubject.asObservable();
    }
    get isOpen() {
        return !!this.channel;
    }
    /** true when the browser has BroadcastChannel */
    open(rtsCode) {
        if (this.channel && this.rtsCode === rtsCode) {
            return true;
        }
        this.close();
        const Channel = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null;
        if (!Channel || !rtsCode) {
            return false;
        }
        try {
            const channel = new Channel(liStageChannelName(rtsCode));
            channel.onmessage = event => {
                const message = event && event.data;
                if (message && (message.type === 'SHOW_QR' || message.type === 'SHOW_LIVE')) {
                    this.messagesSubject.next(message);
                }
            };
            this.channel = channel;
            this.rtsCode = rtsCode;
            return true;
        }
        catch {
            return false;
        }
    }
    /** false when there is no channel to post on */
    post(type) {
        if (!this.channel || !this.rtsCode) {
            return false;
        }
        try {
            this.channel.postMessage({ type, rtsCode: this.rtsCode });
            return true;
        }
        catch {
            return false;
        }
    }
    close() {
        if (this.channel) {
            this.channel.onmessage = null;
            try {
                this.channel.close();
            }
            catch {
                // already closed
            }
        }
        this.channel = null;
        this.rtsCode = null;
    }
    ngOnDestroy() {
        this.close();
        this.messagesSubject.complete();
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStageChannel, deps: [], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStageChannel }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStageChannel, decorators: [{
            type: Injectable
        }] });

const PREFIX = 'li-run:';
function defaultStorage() {
    try {
        return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    }
    catch {
        // storage blocked (privacy settings, sandboxed frames)
        return null;
    }
}
/**
 * The run memory in the tab's sessionStorage, by connect key: it outlives a refresh, not the tab. A storage that is
 * missing, full or blocked just remembers nothing.
 */
class LiRunMemory {
    constructor(storage) {
        this.storage = storage !== undefined ? storage : defaultStorage();
    }
    read(key) {
        if (!key || !this.storage) {
            return null;
        }
        try {
            const raw = this.storage.getItem(PREFIX + key);
            const entry = raw ? JSON.parse(raw) : null;
            if (!entry || typeof entry !== 'object') {
                return null;
            }
            return {
                roomId: typeof entry.roomId === 'string' ? entry.roomId : null,
                launched: entry.launched === true,
                pushes: Array.isArray(entry.pushes) ? entry.pushes.filter((push) => push && push.pushId) : [],
            };
        }
        catch {
            return null;
        }
    }
    write(key, entry) {
        if (!key || !this.storage) {
            return;
        }
        try {
            this.storage.setItem(PREFIX + key, JSON.stringify(entry));
        }
        catch {
            // full or blocked: nothing is remembered
        }
    }
    clear(key) {
        if (!key || !this.storage) {
            return;
        }
        try {
            this.storage.removeItem(PREFIX + key);
        }
        catch {
            // nothing to clear
        }
    }
}
/** Optional: the coordinator's run memory; without it, the tab's sessionStorage */
const LI_RUN_MEMORY = new InjectionToken('LI_RUN_MEMORY');

/** Normal close: done, no reconnect */
const RTS_CLOSE_NORMAL = 1000;
/** Going away (pod restart, LB): reconnect */
const RTS_CLOSE_GOING_AWAY = 1001;
/** Abnormal close (network, LB 300 s cut): reconnect */
const RTS_CLOSE_ABNORMAL = 1006;
/** Pass expired / not valid: reconnect with a new pass */
const RTS_CLOSE_UNAUTHORIZED = 4401;
/** Participant limit reached: "session is full", no reconnect */
const RTS_CLOSE_FULL = 4429;
/** Close codes that stop the connection for good */
const RTS_STOP_CLOSE_CODES = [RTS_CLOSE_NORMAL, RTS_CLOSE_FULL];

/** the server's myAnswer statuses that mean "answered" (SESSION_STATE after a reconnect) */
const ANSWERED_STATUSES = ['RECORDED', 'ALREADY_ANSWERED'];
/** this learner has an answer on record for the live push */
function liHasAnswered(push, submission, myAnswer) {
    if (!push) {
        return false;
    }
    if (submission && submission.pushId === push.pushId) {
        if (submission.status === 'RECORDED') {
            return true;
        }
        if (submission.status === 'NOT_RECORDED' && submission.reason === 'ALREADY_ANSWERED') {
            return true;
        }
    }
    return !!myAnswer && ANSWERED_STATUSES.indexOf(String(myAnswer.status)) >= 0;
}
/** The stage's screen for the current state (§3.3 table, §5.3 machine) */
function liLearnerScreen(input) {
    if (!input.open) {
        return 'idle';
    }
    if (input.joinProblem === 'NOT_ENROLLED') {
        return 'not-enrolled';
    }
    const state = input.state;
    if (state.connectionProblem === 'FULL') {
        return 'full';
    }
    if (!input.joined) {
        switch (input.preStatus) {
            case 'ENDED':
                return 'ended';
            case 'LIVE':
            case 'PAUSED':
                return 'started';
            case 'WAITING':
                return 'not-started';
            default:
                // no lookup (no B10): Join is offered; with a lookup, it has not answered yet
                return input.statusLookup ? 'connecting' : 'started';
        }
    }
    if (input.joinProblem === 'UNREACHABLE' || state.connectionProblem === 'UNREACHABLE') {
        return 'lost';
    }
    if (state.status === 'ENDED') {
        return 'ended';
    }
    if (state.connection === 'reconnecting') {
        return 'reconnecting';
    }
    if (state.status === null) {
        // joined, no SESSION_STATE yet
        return 'connecting';
    }
    if (state.status === 'WAITING') {
        return 'not-started';
    }
    const push = state.push;
    if (!push) {
        return 'waiting';
    }
    if (state.revealed) {
        return 'revealed';
    }
    if (state.resultsShown) {
        return 'results';
    }
    if (liHasAnswered(push, input.submission, state.myAnswer)) {
        return 'recorded';
    }
    if (!push.answersOpen) {
        return 'times-up';
    }
    return 'question';
}
/** The PiP's body for a stage screen (§3.4); null: no PiP for it */
function liPipView(screen, joined) {
    switch (screen) {
        case 'not-started':
            return 'not-started';
        case 'connecting':
            return joined ? 'generic' : 'not-started';
        case 'started':
        case 'waiting':
        case 'results':
        case 'revealed':
            return 'generic';
        case 'question':
            return 'question';
        case 'recorded':
            return 'answered';
        case 'times-up':
            return 'times-up';
        case 'reconnecting':
            return 'reconnecting';
        case 'lost':
            return 'lost';
        case 'ended':
            return 'ended';
        default:
            // idle, not-enrolled, full: nothing to follow
            return null;
    }
}
/** The answer form takes input: a question is open, the run is not paused and nothing is being sent */
function liCanAnswer(screen, status, submission, pushId) {
    if (screen !== 'question' || status === 'PAUSED') {
        return false;
    }
    return !(submission && submission.pushId === pushId && submission.status === 'SENDING');
}
/** an answer worth sending for this question: the right field, within its limits */
function liAnswerValid(question, answer) {
    if (!question || !answer) {
        return false;
    }
    switch (question.type) {
        case 'SINGLE':
            return !!answer.choice && answer.choice.length === 1;
        case 'MULTI':
            return !!answer.choice && answer.choice.length >= 1;
        case 'WORD_CLOUD': {
            // one word: no spaces in it or around it
            const words = answer.words || [];
            return words.length >= 1 && words.length <= liMaxWords(question) && words.every(word => !!word && !/\s/.test(word))
                && (!question.maxChars || words.every(word => word.length <= question.maxChars));
        }
        case 'TEXT': {
            const text = (answer.text || '').trim();
            return text.length > 0 && (!question.maxChars || text.length <= question.maxChars);
        }
        default:
            return false;
    }
}
/**
 * The SUBMIT_ANSWER data (cb-ext-rts-service RTS-WebSocket-Protocol.md §5.6): pushId plus choice (option ids, not
 * positions), words (one word) or text, by the question's type.
 */
function liSubmitAnswerBody(push, answer) {
    const body = { pushId: push.pushId };
    if (answer.choice) {
        body.choice = answer.choice.slice();
    }
    if (answer.words) {
        body.words = answer.words.map(word => word.trim()).filter(Boolean);
    }
    if (answer.text !== undefined) {
        body.text = answer.text.trim();
    }
    return body;
}
/**
 * SUBMIT_ANSWER_RESULT → RECORDED, or NOT_RECORDED with the reason. The protocol (§3.2, §5.6) puts the status on the
 * frame (status: RECORDED / NOT_RECORDED) and the reason in error.code; older shapes kept both in data.
 */
function liSubmissionResult(frame) {
    const data = frame && frame.data && typeof frame.data === 'object' ? frame.data : {};
    const status = frame && typeof frame.status === 'string' && frame.status !== 'OK' ? frame.status
        : typeof data.status === 'string' ? data.status : '';
    if (status === 'RECORDED') {
        return { status: 'RECORDED' };
    }
    const error = (frame && frame.error) || data.error || {};
    const reason = error.code || data.reason || data.code;
    return reason ? { status: 'NOT_RECORDED', reason: String(reason) } : { status: 'NOT_RECORDED' };
}
/** the error code of a failed validate / join call, wherever the platform envelope put it */
function liJoinErrorCode(error) {
    if (!error) {
        return '';
    }
    const codes = [
        error.code,
        error.error && error.error.code,
        error.error && error.error.params && error.error.params.err,
        error.error && error.error.error && error.error.error.code,
    ];
    const code = codes.find(item => typeof item === 'string' && item);
    return code ? String(code) : '';
}
/**
 * What a refused validate / join means for the learner (§1.2): not enrolled (403 RTS_NOT_ENROLLED / RTS_FORBIDDEN),
 * not started yet (409 RTS_SESSION_NOT_LIVE), over (409 RTS_RUN_ENDED / RTS_BATCH_CLOSED), a wrong join code (400
 * RTS_INVALID_CODE) or too many tries (429 RTS_TOO_MANY_REQUESTS); null: a passing problem (5xx, network) worth
 * retrying.
 */
function liJoinRefusal(error) {
    const code = liJoinErrorCode(error).replace(/^RTS_/, '');
    if (code === 'INVALID_CODE') {
        return 'INVALID_CODE';
    }
    if (code === 'TOO_MANY_REQUESTS' || (error && error.status === 429)) {
        return 'TOO_MANY';
    }
    if (code === 'NOT_ENROLLED' || code === 'FORBIDDEN') {
        return 'NOT_ENROLLED';
    }
    if (code === 'SESSION_NOT_LIVE') {
        return 'NOT_LIVE';
    }
    if (code === 'RUN_ENDED' || code === 'BATCH_CLOSED') {
        return 'ENDED';
    }
    return error && error.status === 403 ? 'NOT_ENROLLED' : null;
}
/** a join failure that means "not enrolled in this batch" */
function liIsNotEnrolled(error) {
    return liJoinRefusal(error) === 'NOT_ENROLLED';
}

/** base64url of the bytes, no padding */
function base64Url(bytes) {
    let binary = '';
    bytes.forEach(byte => {
        binary += String.fromCharCode(byte);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/**
 * The room key of a Live Interaction of a batch session, as the RTS service makes it (cb-ext-rts-service
 * RTS-WebSocket-Protocol.md §2): the first 22 characters of base64url(SHA-256("programId|batchId|sessionId|groupId")).
 * The coordinator, the stage and every learner get the same key, so they meet in one room. Uses the browser's
 * crypto.subtle, which needs a secure context (https, or localhost).
 */
async function liRoomKey(ctx) {
    const subtle = typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null;
    if (!subtle) {
        throw new Error('liRoomKey: crypto.subtle is not available (the page must be https or localhost)');
    }
    const source = `${ctx.programId}|${ctx.batchId}|${ctx.sessionId}|${ctx.groupId}`;
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(source));
    return base64Url(new Uint8Array(digest)).slice(0, 22);
}
/**
 * The socket URL with the room and the user in the query (RTS protocol §1.3):
 * `wss://<domain>/rts/ws?roomKey=…&userId=…&name=…&role=COORDINATOR|PARTICIPANT[&view=STAGE]`. No join pass.
 */
function liQuerySocketUrl(base, identity) {
    const params = [
        `roomKey=${encodeURIComponent(identity.roomKey)}`,
        `userId=${encodeURIComponent(identity.userId)}`,
    ];
    if (identity.name) {
        params.push(`name=${encodeURIComponent(identity.name)}`);
    }
    params.push(`role=${identity.role}`);
    if (identity.view === 'STAGE') {
        params.push('view=STAGE');
    }
    return `${base}${base.indexOf('?') >= 0 ? '&' : '?'}${params.join('&')}`;
}
/**
 * The learner host for query mode (socketMode 'query'): the "join code" is the room key, made from the context; there
 * is no join call and no status lookup (Join is offered, and Not started shows after joining if the coordinator has
 * not begun). A portal provides it as LI_LEARNER_HOST with LIVE_INTERACTION_PLAY_CONFIG { socketMode: 'query' }.
 */
function liQueryLearnerHost() {
    return {
        getRtsCode: (ctx) => from(liRoomKey(ctx)),
        join: () => throwError(new Error('Query mode connects without a join pass')),
    };
}

const RTS_ERROR_TIMEOUT = 'TIMEOUT';
const RTS_ERROR_NOT_CONNECTED = 'NOT_CONNECTED';
const RTS_ERROR_CLOSED = 'CLOSED';
/** Why a request failed: the server's error.code (NOT_LIVE, FORBIDDEN, …), or TIMEOUT / NOT_CONNECTED / CLOSED */
class RtsRequestError extends Error {
    constructor(code, message, frame) {
        super(message || `RTS request failed: ${code}`);
        this.code = code;
        this.frame = frame;
        this.name = 'RtsRequestError';
    }
}
function defaultNetwork() {
    return typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null;
}
/** a socket path or URL as a ws(s) URL: an absolute one as it is, a relative one on the page's host */
function liAbsoluteSocketUrl(url, location) {
    if (/^wss?:\/\//i.test(url)) {
        return url;
    }
    if (/^https?:\/\//i.test(url)) {
        return url.replace(/^http/i, 'ws');
    }
    const host = location && location.host ? location.host : 'localhost';
    const scheme = location && location.protocol === 'https:' ? 'wss' : 'ws';
    return `${scheme}://${host}${url.charAt(0) === '/' ? '' : '/'}${url}`;
}
/**
 * The socket URL: the join result's socketUrl, else its wsUrl (relative: on the page's host), else the configured one,
 * else wss://<page host>/rts/ws
 */
function liSocketUrl(configured, join, location) {
    if (join && join.socketUrl) {
        return join.socketUrl;
    }
    if (join && join.wsUrl) {
        return liAbsoluteSocketUrl(join.wsUrl, location);
    }
    if (configured) {
        return configured;
    }
    if (location && location.host) {
        return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rts/ws`;
    }
    return 'ws://localhost/rts/ws';
}
function liSocketUrlWithPass(url, pass) {
    return `${url}${url.indexOf('?') >= 0 ? '&' : '?'}pass=${encodeURIComponent(pass)}`;
}
/** true for a _RESULT (or an ERROR frame) that reports a failure */
function isRtsErrorFrame(frame) {
    if (frame.event === 'ERROR') {
        return true;
    }
    const status = frame.status || (frame.data && frame.data.status);
    return status === 'ERROR';
}
/** The error a failed reply carries */
function rtsFrameError(frame) {
    const data = frame.data || {};
    const error = frame.error || data.error || {};
    return {
        code: error.code || data.code || 'ERROR',
        message: error.message || data.message || '',
    };
}
function defaultLocation() {
    return typeof location !== 'undefined' ? { protocol: location.protocol, host: location.host } : null;
}
/** The real socket */
class RtsSocketConnection {
    constructor(host, config, options = {}) {
        this.host = host;
        this.config = config;
        this.options = options;
        this.eventsSubject = new Subject();
        this.stateSubject = new BehaviorSubject('idle');
        this.closedSubject = new Subject();
        this.events$ = this.eventsSubject.asObservable();
        this.state$ = this.stateSubject.asObservable().pipe(distinctUntilChanged());
        this.closed$ = this.closedSubject.asObservable();
        this.role = null;
        /** passes asked for so far: one per connect and reconnect */
        this.passCount = 0;
        this.rtsCode = null;
        /** a pass handed to connect, for the next attempt only */
        this.firstJoin = null;
        this.socket = null;
        this.joinSub = null;
        this.retryTimer = null;
        /** failed attempts since the last SESSION_STATE */
        this.failures = 0;
        /** closed by the client or by a stop code: nothing reconnects until connect / retry */
        this.stopped = false;
        /** the run is over (SESSION_ENDED / END_SESSION_RESULT seen): the next close does not reconnect */
        this.runEnded = false;
        this.seq = 0;
        this.pending = new Map();
        this.heartbeatTimer = null;
        /** heartbeats since the last frame from the server */
        this.silentBeats = 0;
        this.network = null;
        /** the browser went offline: the socket is dropped and the reconnect waits for the network (or its backoff) */
        this.onOffline = () => this.dropForNetwork();
        /** back online: a waiting reconnect goes now */
        this.onOnline = () => this.reconnectNow();
        this.role = options.role || null;
    }
    get state() {
        return this.stateSubject.value;
    }
    connect(rtsCode, join) {
        this.rtsCode = rtsCode;
        this.firstJoin = join && join.pass ? join : null;
        this.listenToNetwork();
        this.restart();
    }
    retry() {
        if (this.rtsCode) {
            this.listenToNetwork();
            this.restart();
        }
    }
    request(event, data) {
        const socket = this.socket;
        if (!socket || this.state !== 'open') {
            return Promise.reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED));
        }
        const requestId = this.nextRequestId();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                if (this.pending.delete(requestId)) {
                    reject(new RtsRequestError(RTS_ERROR_TIMEOUT));
                }
            }, this.config.requestTimeoutMs);
            this.pending.set(requestId, { resolve, reject, timer });
            try {
                socket.send(JSON.stringify({ event, requestId, data: data === undefined ? {} : data }));
            }
            catch {
                clearTimeout(timer);
                this.pending.delete(requestId);
                reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED));
            }
        });
    }
    leave() {
        if (this.socket && this.state === 'open') {
            try {
                this.socket.send(JSON.stringify({ event: 'LEAVE', requestId: this.nextRequestId(), data: {} }));
            }
            catch {
                // closing anyway
            }
        }
        this.close();
    }
    close() {
        this.stopped = true;
        this.unlistenToNetwork();
        this.stopHeartbeat();
        this.clearRetry();
        this.cancelJoin();
        this.rejectAll(RTS_ERROR_CLOSED);
        const socket = this.socket;
        this.socket = null;
        if (socket) {
            this.detach(socket);
            try {
                socket.close(RTS_CLOSE_NORMAL);
            }
            catch {
                // already closed
            }
        }
        if (this.state !== 'idle') {
            this.stateSubject.next('closed');
        }
    }
    restart() {
        this.stopped = false;
        this.runEnded = false;
        this.failures = 0;
        this.clearRetry();
        this.open();
    }
    /** one attempt: a new pass, then the socket; in query mode the socket at once */
    open() {
        this.cancelJoin();
        this.dropSocket();
        this.stateSubject.next(this.failures > 0 ? 'reconnecting' : 'connecting');
        if (this.config.socketMode === 'query') {
            this.openQuerySocket();
            return;
        }
        const given = this.firstJoin;
        this.firstJoin = null;
        if (given) {
            this.passCount += 1;
            this.role = given.role || this.role;
            this.openSocket(given);
            return;
        }
        let joined = false;
        const who = { role: this.options.role, view: this.options.view || (this.options.role ? 'DECK' : undefined) };
        this.joinSub = this.host.join(this.rtsCode, who).pipe(take(1)).subscribe({
            next: result => {
                joined = true;
                this.joinSub = null;
                if (!this.stopped) {
                    this.passCount += 1;
                    this.role = (result && result.role) || this.role;
                    this.openSocket(result);
                }
            },
            error: error => {
                this.joinSub = null;
                if (this.stopped) {
                    return;
                }
                // the run is over: another validate would be refused the same way
                if (liJoinRefusal(error) === 'ENDED') {
                    this.endRun(RTS_CLOSE_NORMAL);
                    return;
                }
                this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
            },
            complete: () => {
                if (!joined && !this.stopped) {
                    this.joinSub = null;
                    this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
                }
            },
        });
    }
    /**
     * Query mode (RTS protocol §1.3): the room key (the connect code), the signed-in user and the screen's role in the
     * socket URL; no pass. Without a user there is nothing to connect as: the attempt fails (and retries, then gives up).
     */
    openQuerySocket() {
        const user = this.options.user ? this.options.user() : null;
        if (!user || !user.userId || !this.rtsCode) {
            this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
            return;
        }
        const location = this.options.location !== undefined ? this.options.location : defaultLocation();
        const base = liSocketUrl(this.config.socketUrl, null, location);
        this.attachSocket(liQuerySocketUrl(base, {
            roomKey: this.rtsCode,
            userId: user.userId,
            name: user.name,
            role: this.options.role || 'PARTICIPANT',
            view: this.options.view,
        }));
    }
    openSocket(join) {
        if (!join || !join.pass) {
            this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
            return;
        }
        const location = this.options.location !== undefined ? this.options.location : defaultLocation();
        this.attachSocket(liSocketUrlWithPass(liSocketUrl(this.config.socketUrl, join, location), join.pass));
    }
    /** open the socket at this URL and follow it */
    attachSocket(url) {
        const factory = this.options.webSocketFactory || ((target) => new WebSocket(target));
        let socket;
        try {
            socket = factory(url);
        }
        catch {
            this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
            return;
        }
        this.socket = socket;
        socket.onopen = () => {
            if (this.socket === socket) {
                this.stateSubject.next('open');
                this.startHeartbeat();
            }
        };
        socket.onmessage = event => {
            if (this.socket === socket) {
                this.silentBeats = 0;
                this.onMessage(event && event.data);
            }
        };
        socket.onclose = event => {
            if (this.socket === socket) {
                this.socket = null;
                this.stopHeartbeat();
                this.onSocketClosed(event && typeof event.code === 'number' ? event.code : RTS_CLOSE_ABNORMAL);
            }
        };
        // a close always follows an error
        socket.onerror = () => undefined;
    }
    onMessage(raw) {
        let frame;
        try {
            frame = typeof raw === 'string' ? JSON.parse(raw) : raw;
        }
        catch {
            return;
        }
        if (!frame || typeof frame.event !== 'string') {
            return;
        }
        if (frame.event === 'SESSION_STATE') {
            // a full connect: the next drop starts the backoff from the beginning
            this.failures = 0;
        }
        if (frame.event === 'SESSION_ENDED' || (frame.event === 'END_SESSION_RESULT' && !isRtsErrorFrame(frame))) {
            this.runEnded = true;
        }
        this.eventsSubject.next(frame);
        this.settle(frame);
    }
    /** a reply settles the request with its requestId */
    settle(frame) {
        if (!frame.requestId || !(frame.event === 'ERROR' || /_RESULT$/.test(frame.event))) {
            return;
        }
        const pending = this.pending.get(frame.requestId);
        if (!pending) {
            return;
        }
        this.pending.delete(frame.requestId);
        clearTimeout(pending.timer);
        if (isRtsErrorFrame(frame)) {
            const error = rtsFrameError(frame);
            pending.reject(new RtsRequestError(error.code, error.message, frame));
        }
        else {
            pending.resolve(frame);
        }
    }
    onSocketClosed(code) {
        this.rejectAll(RTS_ERROR_CLOSED);
        if (this.stopped) {
            this.stateSubject.next('closed');
            return;
        }
        if (this.runEnded) {
            this.endRun(code);
            return;
        }
        if (RTS_STOP_CLOSE_CODES.indexOf(code) >= 0) {
            this.stopped = true;
            this.stateSubject.next('closed');
            this.closedSubject.next({ code, willRetry: false, gaveUp: false });
            return;
        }
        this.onAttemptFailed(code);
    }
    /** the run is over: stop for good (no backoff, no new validate) and say so */
    endRun(code) {
        this.runEnded = true;
        this.close();
        this.closedSubject.next({ code, willRetry: false, gaveUp: false, ended: true });
    }
    onAttemptFailed(code) {
        const { delaysMs, attempts } = this.config.reconnect;
        if (this.failures >= attempts) {
            this.stateSubject.next('closed');
            this.closedSubject.next({ code, willRetry: false, gaveUp: true });
            return;
        }
        const delay = delaysMs.length ? delaysMs[Math.min(this.failures, delaysMs.length - 1)] : 1000;
        this.failures += 1;
        this.stateSubject.next('reconnecting');
        this.closedSubject.next({ code, willRetry: true, gaveUp: false });
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            if (!this.stopped) {
                this.open();
            }
        }, delay);
    }
    /** PING on every beat; two beats with nothing back and the socket counts as dropped */
    startHeartbeat() {
        this.stopHeartbeat();
        const every = this.config.heartbeatMs;
        if (!every || every <= 0) {
            return;
        }
        this.silentBeats = 0;
        const beat = () => {
            this.heartbeatTimer = null;
            const socket = this.socket;
            if (!socket || this.stopped || this.state !== 'open') {
                return;
            }
            if (this.silentBeats >= 2) {
                this.dropForNetwork();
                return;
            }
            this.silentBeats += 1;
            try {
                socket.send(JSON.stringify({ event: 'PING', requestId: this.nextRequestId() }));
            }
            catch {
                // the close (or the next beat) handles it
            }
            this.heartbeatTimer = setTimeout(beat, every);
        };
        this.heartbeatTimer = setTimeout(beat, every);
    }
    stopHeartbeat() {
        if (this.heartbeatTimer) {
            clearTimeout(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
    }
    /**
     * The network is gone (the browser says offline, or the heartbeat heard nothing): the socket is dropped at once, so
     * the screens show Reconnecting instead of LIVE, and the usual backoff runs. Nothing to do while already waiting.
     */
    dropForNetwork() {
        if (this.stopped || !this.rtsCode || this.retryTimer || this.state === 'closed' || this.state === 'idle') {
            return;
        }
        this.stopHeartbeat();
        this.cancelJoin();
        this.dropSocket();
        this.rejectAll(RTS_ERROR_CLOSED);
        this.onAttemptFailed(RTS_CLOSE_ABNORMAL);
    }
    /** back online while a reconnect waits: try now instead of at the end of the backoff */
    reconnectNow() {
        if (this.stopped || !this.retryTimer) {
            return;
        }
        this.clearRetry();
        this.open();
    }
    listenToNetwork() {
        if (this.network) {
            return;
        }
        const network = this.options.network !== undefined ? this.options.network : defaultNetwork();
        if (network) {
            network.addEventListener('offline', this.onOffline);
            network.addEventListener('online', this.onOnline);
            this.network = network;
        }
    }
    unlistenToNetwork() {
        if (this.network) {
            this.network.removeEventListener('offline', this.onOffline);
            this.network.removeEventListener('online', this.onOnline);
            this.network = null;
        }
    }
    nextRequestId() {
        this.seq += 1;
        return `${this.role === 'PARTICIPANT' ? 'u' : 'pc'}-${this.seq}`;
    }
    rejectAll(code) {
        this.pending.forEach(pending => {
            clearTimeout(pending.timer);
            pending.reject(new RtsRequestError(code));
        });
        this.pending.clear();
    }
    clearRetry() {
        if (this.retryTimer) {
            clearTimeout(this.retryTimer);
            this.retryTimer = null;
        }
    }
    cancelJoin() {
        if (this.joinSub) {
            this.joinSub.unsubscribe();
            this.joinSub = null;
        }
    }
    dropSocket() {
        this.stopHeartbeat();
        const socket = this.socket;
        this.socket = null;
        if (socket) {
            this.detach(socket);
            try {
                socket.close(RTS_CLOSE_NORMAL);
            }
            catch {
                // already closed
            }
        }
    }
    detach(socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onclose = null;
        socket.onerror = null;
    }
}
/** The default LI_RTS_CONNECTION_FACTORY: the real socket, in the config's socketMode */
function liSocketConnectionFactory(deps) {
    return new RtsSocketConnection(deps.host, deps.config, { role: deps.role, view: deps.view, user: deps.user });
}

const LI_PLAY_INITIAL_STATE = {
    connection: 'idle',
    connectionProblem: null,
    role: null,
    status: null,
    roomId: null,
    connected: 0,
    participants: [],
    push: null,
    pushes: [],
    results: null,
    responded: 0,
    respondents: [],
    textAnswers: [],
    resultsShown: false,
    revealed: false,
    correct: null,
    myAnswer: null,
    error: null,
};
const RUN_STATUSES$2 = ['WAITING', 'LIVE', 'PAUSED', 'ENDED'];
function runStatus(value) {
    return RUN_STATUSES$2.indexOf(value) >= 0 ? value : null;
}
function isCount(value) {
    return typeof value === 'number' && isFinite(value) && value >= 0;
}
/** A participant from SESSION_STATE.participants[] or PARTICIPANT_JOINED; null without a userId */
function liPersonFrom(raw, connectedByDefault = true) {
    if (!raw || (raw.userId === undefined && raw.id === undefined)) {
        return null;
    }
    const person = {
        userId: String(raw.userId !== undefined ? raw.userId : raw.id),
        name: typeof raw.name === 'string' ? raw.name : '',
        connected: typeof raw.connected === 'boolean' ? raw.connected : connectedByDefault,
    };
    if (raw.avatarUrl) {
        person.avatarUrl = String(raw.avatarUrl);
    }
    if (raw.designation) {
        person.designation = String(raw.designation);
    }
    if (raw.joinedAt !== undefined && raw.joinedAt !== null && raw.joinedAt !== '') {
        person.joinedAt = raw.joinedAt;
    }
    return person;
}
/** newest first when every row has a join time (B9); otherwise the server's order */
function newestFirst(people) {
    if (!people.length || people.some(person => liToMillis(person.joinedAt) === null)) {
        return people;
    }
    return people
        .map((person, index) => ({ person, index, at: liToMillis(person.joinedAt) }))
        .sort((a, b) => (b.at - a.at) || (a.index - b.index))
        .map(item => item.person);
}
function connectedCount(people) {
    return people.filter(person => person.connected).length;
}
/** respondents (B8) from a list; joinedAt holds the answer time */
function respondentsFrom(list) {
    return (Array.isArray(list) ? list : [])
        .map((raw) => liPersonFrom({ ...raw, joinedAt: raw && raw.answeredAt !== undefined ? raw.answeredAt : raw && raw.joinedAt }))
        .filter((person) => !!person);
}
function textAnswersFrom(list) {
    return (Array.isArray(list) ? list : [])
        .map(liTextAnswerFrom)
        .filter((answer) => !!answer);
}
/** a completed question from SESSION_STATE.pushes[] (B14); null without a pushId */
function pushSummaryFrom(raw) {
    if (!raw || raw.pushId === undefined || raw.pushId === null) {
        return null;
    }
    const summary = { ...raw, pushId: String(raw.pushId) };
    if (!isCount(summary.questionIndex)) {
        const index = liQuestionIndexFromId(summary.questionId);
        if (index === null) {
            delete summary.questionIndex;
        }
        else {
            summary.questionIndex = index;
        }
    }
    return summary;
}
/** the answer key as strings (option ids, or positions until the adapter lines them up with the options) */
function correctFrom(value) {
    return Array.isArray(value) ? value.map(item => String(item)) : null;
}
/** the answer key a frame carries: the protocol's correctOptionIds (§5.4, §6.1), or correct from older shapes */
function keyFrom(data) {
    if (!data) {
        return null;
    }
    return correctFrom(data.correctOptionIds) || correctFrom(data.correct);
}
/** SESSION_STATE.currentPush says it was revealed: answerRevealed (§6.1), or revealed from older shapes */
function revealedFrom(push) {
    if (!push) {
        return false;
    }
    if (typeof push.answerRevealed === 'boolean') {
        return push.answerRevealed;
    }
    return typeof push.revealed === 'boolean' ? push.revealed : !!keyFrom(push);
}
/** SESSION_STATE: the whole state is replaced; only the connection fields are kept */
function fromSessionState(state, frame) {
    const data = frame.data || {};
    const participants = newestFirst((Array.isArray(data.participants) ? data.participants : [])
        .map((raw) => liPersonFrom(raw))
        .filter((person) => !!person));
    const push = data.currentPush ? liPushFrom(data.currentPush) : null;
    const roomId = frame.roomId || data.roomId || null;
    let pushes;
    if (Array.isArray(data.pushes)) {
        // B14: the server's list of completed questions; what this client saw of each is kept
        pushes = data.pushes
            .map(pushSummaryFrom)
            .filter((summary) => !!summary)
            .map((summary) => {
            const seen = state.pushes.find(item => item.pushId === summary.pushId);
            return seen && roomId === state.roomId ? { ...seen, ...summary } : summary;
        });
    }
    else {
        // without B14 only this client remembers them (across a reconnect, or a refresh through the run memory)
        pushes = roomId && roomId === state.roomId ? state.pushes : [];
        if (Array.isArray(data.pushedQuestionIds)) {
            // the server's set of questions pushed in the room (rts:{rk}:qids): those this client did not see are completed
            const seen = pushes;
            const extra = data.pushedQuestionIds
                .map((id) => String(id))
                .filter((id) => !seen.some(item => item.questionId === id))
                .map((id) => pushSummaryFrom({ pushId: `qid:${id}`, questionId: id }))
                .filter((summary) => !!summary);
            pushes = [...pushes, ...extra];
        }
    }
    // the question that was live before the drop closed meanwhile: it is completed, not startable again
    const previous = state.push;
    if (previous && roomId && roomId === state.roomId && (!push || push.pushId !== previous.pushId)
        && !pushes.some(item => item.pushId === previous.pushId)) {
        pushes = [...pushes, summaryOf(state)];
    }
    if (push) {
        // the live one is not completed, nor is its entry in the server's question-id list
        pushes = pushes.filter(item => item.pushId !== push.pushId
            && !(item.pushId.indexOf('qid:') === 0 && item.questionId === push.questionId));
    }
    return {
        ...LI_PLAY_INITIAL_STATE,
        connection: state.connection,
        connectionProblem: state.connectionProblem,
        role: data.role || state.role,
        status: runStatus(data.status),
        roomId,
        connected: isCount(data.connected) ? data.connected : connectedCount(participants),
        participants,
        push,
        pushes,
        results: push && push.results ? liResultsFrom(push.results) : null,
        responded: push && isCount(push.answered) ? push.answered : 0,
        // newest first, as ANSWER_RECEIVED adds them
        respondents: push ? respondentsFrom(push.respondents).reverse() : [],
        textAnswers: push ? textAnswersFrom(push.textAnswers).reverse() : [],
        resultsShown: !!(push && push.resultsShown),
        revealed: revealedFrom(push),
        correct: push ? keyFrom(push) : null,
        myAnswer: data.myAnswer || null,
    };
}
/** what is left of the live question once it closes: its last results, for the deck's read-only view */
function summaryOf(state, closedAt) {
    const push = state.push;
    const summary = {
        pushId: push.pushId,
        total: state.results && isCount(state.results.total) ? Math.max(state.results.total, state.responded) : state.responded,
        results: state.results,
        textAnswers: state.textAnswers,
        respondents: state.respondents,
        revealed: state.revealed,
        correct: state.revealed ? state.correct : null,
    };
    const index = liPushIndex(push);
    if (index !== null) {
        summary.questionIndex = index;
    }
    if (push.questionId) {
        summary.questionId = push.questionId;
    }
    if (closedAt !== undefined) {
        summary.closedAt = closedAt;
    }
    return summary;
}
/**
 * QUESTION_PUSHED / PUSH_QUESTION_RESULT: the new live question. A new pushId clears the results and moves the
 * previous push to pushes; the same pushId again (the reply and the event both arrive) only adds what is new.
 */
function questionPushed(state, frame) {
    const incoming = liPushFrom(frame.data);
    if (!incoming) {
        return state;
    }
    if (state.push && state.push.pushId === incoming.pushId) {
        return { ...state, push: { ...state.push, ...incoming } };
    }
    const pushes = state.push
        ? [...state.pushes.filter(item => item.pushId !== state.push.pushId), summaryOf(state, frame.ts)]
        : state.pushes;
    return {
        ...state,
        push: incoming,
        pushes: pushes.filter(item => item.pushId !== incoming.pushId),
        results: null,
        responded: 0,
        respondents: [],
        textAnswers: [],
        revealed: false,
        resultsShown: false,
        correct: null,
        myAnswer: null,
    };
}
/** an event for the live question: no pushId (as some RTS events have none), or the live one's */
function forLivePush(state, data) {
    if (!state.push) {
        return false;
    }
    return !data || data.pushId === undefined || data.pushId === null || String(data.pushId) === state.push.pushId;
}
function withPush(state, data, change) {
    return forLivePush(state, data) ? { ...state, push: { ...state.push, ...change } } : state;
}
/** endsAt from a frame: a time, or null for no limit; undefined when the frame does not say */
function endsAtFrom(data) {
    if (!data || !('endsAt' in data)) {
        return undefined;
    }
    return data.endsAt === '' ? null : data.endsAt;
}
function answersStopped(state, data) {
    return withPush(state, data, { answersOpen: false, closedReason: data && data.reason ? String(data.reason) : undefined });
}
/**
 * Answers open again. The server drops null fields, so a resume without endsAt has no deadline (protocol §5.3: a
 * positive timerSec sets endsAt, otherwise it is absent/null) and the old countdown must stop.
 */
function answersResumed(state, data) {
    const endsAt = endsAtFrom(data);
    const change = { answersOpen: true, closedReason: undefined, endsAt: endsAt === undefined ? null : endsAt };
    if (data && 'timerSec' in data) {
        change.timerSec = data.timerSec;
    }
    return withPush(state, data, change);
}
function timerUpdated(state, data) {
    const endsAt = endsAtFrom(data);
    const change = { endsAt: endsAt === undefined ? null : endsAt };
    if (data && 'timerSec' in data) {
        change.timerSec = data.timerSec;
    }
    return withPush(state, data, change);
}
function liveResults(state, data, shown) {
    if (!forLivePush(state, data)) {
        return state;
    }
    const results = liResultsFrom(data);
    const next = { ...state, results: results || state.results };
    if (shown !== undefined) {
        next.resultsShown = shown;
    }
    if (results && isCount(results.total) && results.total > next.responded) {
        next.responded = results.total;
    }
    return next;
}
function answerRevealed(state, data) {
    if (!forLivePush(state, data)) {
        return state;
    }
    return { ...state, revealed: true, correct: keyFrom(data) || state.correct };
}
/** LIVE_TEXT_ANSWERS: the items arrive oldest first; the list keeps the newest first */
function liveTextAnswers(state, data) {
    if (!forLivePush(state, data)) {
        return state;
    }
    const items = textAnswersFrom(data && data.items).reverse();
    return items.length ? { ...state, textAnswers: [...items, ...state.textAnswers] } : state;
}
/** ANSWER_RECEIVED (B8): the respondent goes to the top, once */
function answerReceived(state, data) {
    if (!forLivePush(state, data)) {
        return state;
    }
    const person = respondentsFrom([data])[0];
    if (!person) {
        return state;
    }
    const respondents = [person, ...state.respondents.filter(item => item.userId !== person.userId)];
    return { ...state, respondents, responded: Math.max(state.responded, respondents.length) };
}
function liveStats(state, data) {
    const next = { ...state, connected: isCount(data.connected) ? data.connected : state.connected };
    if (isCount(data.answered) && (!data.pushId || forLivePush(state, data))) {
        next.responded = data.answered;
    }
    return next;
}
function sessionEnded(state) {
    return {
        ...state,
        status: 'ENDED',
        push: state.push ? { ...state.push, answersOpen: false } : null,
    };
}
function participantJoined(state, data) {
    const person = liPersonFrom({ ...data, connected: true });
    if (!person) {
        return state;
    }
    const others = state.participants.filter(item => item.userId !== person.userId);
    const participants = [person, ...others];
    return {
        ...state,
        participants,
        connected: isCount(data.connected) ? data.connected : connectedCount(participants),
    };
}
function participantLeft(state, data) {
    const rawId = data ? (data.userId !== undefined ? data.userId : data.id) : undefined;
    const userId = rawId !== undefined && rawId !== null ? String(rawId) : null;
    if (userId === null || !state.participants.some(item => item.userId === userId)) {
        // not someone we listed: ignored
        return state;
    }
    const participants = state.participants.map(item => item.userId === userId ? { ...item, connected: false } : item);
    return {
        ...state,
        participants,
        connected: isCount(data.connected) ? data.connected : connectedCount(participants),
    };
}
/** One RTS event applied to the state (screens spec §4.3). Unknown events leave it as it is. */
function liPlayReducer(state, frame) {
    const data = frame.data || {};
    switch (frame.event) {
        case 'SESSION_STATE':
            return fromSessionState(state, frame);
        case 'START_SESSION_RESULT':
            return isRtsErrorFrame(frame) ? state : { ...state, status: runStatus(data.status) || 'LIVE' };
        case 'SESSION_STARTED':
            return { ...state, status: 'LIVE' };
        case 'PARTICIPANT_JOINED':
            return participantJoined(state, data);
        case 'PARTICIPANT_LEFT':
            return participantLeft(state, data);
        case 'LIVE_STATS':
            return liveStats(state, data);
        case 'QUESTION_PUSHED':
            return questionPushed(state, frame);
        case 'PUSH_QUESTION_RESULT':
            return isRtsErrorFrame(frame) ? state : questionPushed(state, frame);
        case 'ANSWERS_STOPPED':
            return answersStopped(state, data);
        case 'ANSWERS_RESUMED':
            return answersResumed(state, data);
        case 'TIMER_UPDATED':
            return timerUpdated(state, data);
        case 'LIVE_RESULTS':
            return liveResults(state, data);
        case 'RESULTS_SHOWN':
            return liveResults(state, data, true);
        case 'RESULTS_HIDDEN':
            return forLivePush(state, data) ? { ...state, resultsShown: false } : state;
        case 'ANSWER_REVEALED':
            return answerRevealed(state, data);
        case 'LIVE_TEXT_ANSWERS':
            return liveTextAnswers(state, data);
        case 'ANSWER_RECEIVED':
            return answerReceived(state, data);
        case 'COORDINATOR_AWAY':
            return state.status === 'LIVE' ? { ...state, status: 'PAUSED' } : state;
        case 'COORDINATOR_BACK':
            return state.status === 'PAUSED' ? { ...state, status: 'LIVE' } : state;
        case 'SESSION_ENDED':
            return sessionEnded(state);
        case 'END_SESSION_RESULT':
            return isRtsErrorFrame(frame) ? state : sessionEnded(state);
        case 'ERROR':
            return { ...state, error: rtsFrameError(frame) };
        default:
            return state;
    }
}
/**
 * The play state of one container (screens spec §4.3), as signals. The screens read only this. Provided by the
 * container, never at root.
 */
class RtsSessionStore {
    constructor(clock) {
        this.clock = clock;
        this.stateSignal = signal(LI_PLAY_INITIAL_STATE, ...(ngDevMode ? [{ debugName: "stateSignal" }] : []));
        this.errorsSubject = new Subject();
        this.attemptSignal = signal(0, ...(ngDevMode ? [{ debugName: "attemptSignal" }] : []));
        /** the form's question ids in order, when the container has the form (bindQuestionIds) */
        this.formIdsSource = signal(() => [], ...(ngDevMode ? [{ debugName: "formIdsSource" }] : []));
        this.sub = null;
        this.state = this.stateSignal.asReadonly();
        /** the reconnect attempt under way (1, 2, …) since the socket dropped; 0 while connected */
        this.reconnectAttempt = this.attemptSignal.asReadonly();
        this.connection = computed(() => this.state().connection, ...(ngDevMode ? [{ debugName: "connection" }] : []));
        this.connectionProblem = computed(() => this.state().connectionProblem, ...(ngDevMode ? [{ debugName: "connectionProblem" }] : []));
        this.role = computed(() => this.state().role, ...(ngDevMode ? [{ debugName: "role" }] : []));
        this.status = computed(() => this.state().status, ...(ngDevMode ? [{ debugName: "status" }] : []));
        this.connected = computed(() => this.state().connected, ...(ngDevMode ? [{ debugName: "connected" }] : []));
        this.participants = computed(() => this.state().participants, ...(ngDevMode ? [{ debugName: "participants" }] : []));
        this.error = computed(() => this.state().error, ...(ngDevMode ? [{ debugName: "error" }] : []));
        /** launched and not ended */
        this.isRunning = computed(() => this.status() === 'LIVE' || this.status() === 'PAUSED', ...(ngDevMode ? [{ debugName: "isRunning" }] : []));
        // Question Deck
        /** the live (or last) question, null before the first push */
        this.push = computed(() => this.state().push, ...(ngDevMode ? [{ debugName: "push" }] : []));
        /** the form's question ids in order (stored ids, else 'Q<n>'); empty without the form */
        this.formQuestionIds = computed(() => this.formIdsSource()(), ...(ngDevMode ? [{ debugName: "formQuestionIds" }] : []));
        /** the live question's 0-based position in the form, when known */
        this.pushIndex = computed(() => liPushIndex(this.push(), this.formQuestionIds()), ...(ngDevMode ? [{ debugName: "pushIndex" }] : []));
        this.pushes = computed(() => this.state().pushes, ...(ngDevMode ? [{ debugName: "pushes" }] : []));
        this.answersOpen = computed(() => {
            const push = this.push();
            return !!push && push.answersOpen && this.isRunning();
        }, ...(ngDevMode ? [{ debugName: "answersOpen" }] : []));
        this.results = computed(() => this.state().results, ...(ngDevMode ? [{ debugName: "results" }] : []));
        this.responded = computed(() => this.state().responded, ...(ngDevMode ? [{ debugName: "responded" }] : []));
        this.respondents = computed(() => this.state().respondents, ...(ngDevMode ? [{ debugName: "respondents" }] : []));
        this.textAnswers = computed(() => this.state().textAnswers, ...(ngDevMode ? [{ debugName: "textAnswers" }] : []));
        this.resultsShown = computed(() => this.state().resultsShown, ...(ngDevMode ? [{ debugName: "resultsShown" }] : []));
        this.revealed = computed(() => this.state().revealed, ...(ngDevMode ? [{ debugName: "revealed" }] : []));
        this.correct = computed(() => this.state().correct, ...(ngDevMode ? [{ debugName: "correct" }] : []));
        /** the positions of the completed questions (B14 pushes[], or what this client saw) */
        this.completedIndexes = computed(() => {
            const indexes = [];
            this.pushes().forEach(summary => {
                const index = isCount(summary.questionIndex) ? summary.questionIndex : liQuestionIndexFromId(summary.questionId, this.formQuestionIds());
                if (index !== null && index !== undefined && indexes.indexOf(index) < 0) {
                    indexes.push(index);
                }
            });
            if (this.status() === 'ENDED' && this.pushIndex() !== null && indexes.indexOf(this.pushIndex()) < 0) {
                indexes.push(this.pushIndex());
            }
            return indexes;
        }, ...(ngDevMode ? [{ debugName: "completedIndexes" }] : []));
        /** an ERROR event that is not the reply to a request (a request's caller reports its own failure) */
        this.errors$ = this.errorsSubject.asObservable();
    }
    /** follow a connection; the previous one is let go */
    attach(connection) {
        this.detach();
        const sub = new Subscription();
        sub.add(connection.state$.subscribe(value => this.setConnection(value)));
        sub.add(connection.closed$.subscribe(info => this.onClosed(info)));
        sub.add(connection.events$.subscribe(frame => this.apply(frame)));
        this.sub = sub;
    }
    /**
     * The container that has the form (coordinator, stage): its question ids in order, so a question id the server
     * sends (a UUID) gives the question's position. Read lazily, so a later form is seen too.
     */
    bindQuestionIds(source) {
        this.formIdsSource.set(source);
    }
    detach() {
        if (this.sub) {
            this.sub.unsubscribe();
            this.sub = null;
        }
    }
    apply(frame) {
        if (this.clock && frame.ts !== undefined) {
            this.clock.update(frame.ts);
        }
        this.stateSignal.update(state => liPlayReducer(state, frame));
        if (frame.event === 'ERROR' && !frame.requestId) {
            this.errorsSubject.next(rtsFrameError(frame));
        }
    }
    setConnection(connection) {
        if (connection === 'open') {
            this.attemptSignal.set(0);
        }
        this.stateSignal.update(state => ({
            ...state,
            connection,
            connectionProblem: connection === 'open' || connection === 'connecting' ? null : state.connectionProblem,
        }));
    }
    onClosed(info) {
        if (info.ended) {
            // the run is over: the end screen, not a connection problem
            this.stateSignal.update(state => ({ ...sessionEnded(state), connectionProblem: null }));
            return;
        }
        let problem = this.state().connectionProblem;
        if (info.gaveUp) {
            problem = 'UNREACHABLE';
        }
        else if (info.code === RTS_CLOSE_FULL) {
            problem = 'FULL';
        }
        else if (info.willRetry) {
            problem = null;
        }
        if (info.willRetry) {
            this.attemptSignal.update(attempt => attempt + 1);
        }
        this.stateSignal.update(state => ({ ...state, connectionProblem: problem }));
    }
    /**
     * The pushing socket knows what it sent: fill in what PUSH_QUESTION_RESULT leaves out (questionId, the question)
     * on the live push with this pushId. What the server sent wins.
     */
    /**
     * Before the first SESSION_STATE (a page refresh): the completed questions this tab remembers of the room. The next
     * SESSION_STATE for that roomId keeps them, as it does across a reconnect; another room drops them.
     */
    restorePushes(roomId, pushes) {
        if (!roomId || !pushes.length) {
            return;
        }
        this.stateSignal.update(state => state.roomId ? state : { ...state, roomId, pushes: pushes.slice() });
    }
    annotatePush(pushId, fields) {
        this.stateSignal.update(state => {
            if (!state.push || state.push.pushId !== pushId) {
                return state;
            }
            const merged = { ...fields, ...state.push };
            if (!isCount(merged.questionIndex)) {
                const index = liQuestionIndexFromId(merged.questionId, this.formQuestionIds());
                if (index !== null) {
                    merged.questionIndex = index;
                }
            }
            return { ...state, push: merged };
        });
    }
    /**
     * The live push's timer is now what this socket asked for (RESUME_ANSWERS / UPDATE_TIMER succeeded); null is no
     * limit, which also drops the deadline at once (the countdown and the timer's STOP_ANSWERS stop). Unlike
     * annotatePush, it overwrites.
     */
    setPushTimer(pushId, timerSec) {
        this.stateSignal.update(state => state.push && state.push.pushId === pushId
            ? { ...state, push: timerSec === null ? { ...state.push, timerSec, endsAt: null } : { ...state.push, timerSec } }
            : state);
    }
    /** back to the initial state, e.g. before following another room */
    reset() {
        this.stateSignal.set(LI_PLAY_INITIAL_STATE);
        this.attemptSignal.set(0);
    }
    /** a request's own error, e.g. for a toast; kept until the next one */
    setError(error) {
        this.stateSignal.update(state => ({ ...state, error }));
    }
    ngOnDestroy() {
        this.detach();
        this.errorsSubject.complete();
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: RtsSessionStore, deps: [{ token: LiClock, optional: true }], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: RtsSessionStore }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: RtsSessionStore, decorators: [{
            type: Injectable
        }], ctorParameters: () => [{ type: LiClock, decorators: [{
                    type: Optional
                }] }] });

/** RTS proxy path, relative like the portals' other APIs. The same value as consumption's LI_DEFAULT_API_BASE. */
const LI_DEFAULT_API_BASE = 'apis/proxies/v8/rts/v1';

const LI_PLAY_DEFAULT_LABELS = {
    back: 'Back',
    coordinatorView: 'Coordinator',
    stageView: 'Stage View',
    questions: 'Questions',
    question: 'Question',
    createdOn: 'Created On',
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
    showResultsOneWay: 'Results stay on learners\' devices for this question.',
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
    respondedCount: '{n} learners responded',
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
    hideRespondents: 'Hide respondents',
    respondentsHint: 'Coordinator only — tap an answer to see who chose it',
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
    learnerWaitingTitle: 'Waiting for the first question',
    learnerWaitingBody: 'You\'re in the live room. Your coordinator will push the first question shortly — it appears here automatically.',
    learnerWaitingPill: 'Connected · waiting for first question',
    learnerLeave: 'Leave session',
    learnerQuestionN: 'Question {n}',
    learnerRecordedTitle: 'Response recorded',
    learnerRecordedBody: 'Waiting for the coordinator…',
    learnerResultsTitle: 'Results',
    learnerRevealedTitle: 'Answer revealed',
    learnerTimesUpTitle: 'Time\'s up for Question {n}',
    learnerTimesUp: 'Time\'s up',
    learnerTimesUpBody: 'Watch the main screen for what comes next',
    learnerTooLate: 'Answers closed before your response was sent',
    learnerSendFailed: 'Your response didn\'t go through. Please try again.',
    learnerPaused: 'Connection to the coordinator was lost. They\'ll be back shortly.',
    learnerEndedTitle: 'Session complete!',
    learnerEndedBody: 'Thank you for taking part. Your responses have been shared with the facilitator.',
    learnerSessionOverTitle: 'Session over',
    learnerSessionOverBody: 'This offline session has ended, so its live interaction is closed.',
    learnerUpcomingBody: 'You can join on the day of the session.',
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
    learnerMinimized: 'This live interaction is playing in the mini player.',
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
};
/** Every feature off: the client follows the RTS doc as it stands */
const LI_PLAY_DEFAULT_FEATURES = {
    updateTimer: false,
    hideResults: false,
    respondents: false,
    questionProgress: false,
};
/** 30 s by default (R7), ± 10 s, 10 s to 10 min (D11) */
const LI_PLAY_DEFAULT_TIMER = {
    defaultSec: 30,
    stepSec: 10,
    minSec: 10,
    maxSec: 600,
};
const LI_PLAY_DEFAULT_ENDING_SOON_SEC = 10;
/** RTS doc §11 / runtime spec §6.3: 1, 2, 4, 8, 16, 30 s, 6 attempts */
const LI_PLAY_DEFAULT_RECONNECT = {
    delaysMs: [1000, 2000, 4000, 8000, 16000, 30000],
    attempts: 6,
};
const LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS = 10000;
/** PING every 15 s: a silent socket counts as dropped after about 30 – 45 s (the server's idle timeout is 50 s) */
const LI_PLAY_DEFAULT_HEARTBEAT_MS = 15000;
const LI_PLAY_DEFAULT_STATUS_POLL_MS = 10000;
const LI_PLAY_DEFAULT_CONFIG = {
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
};
function positive(value, fallback) {
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : fallback;
}
/** the host's timer on top of the default, kept sane: min ≤ default ≤ max */
function resolveTimer(input) {
    const given = input || {};
    const minSec = positive(given.minSec, LI_PLAY_DEFAULT_TIMER.minSec);
    const maxSec = Math.max(minSec, positive(given.maxSec, LI_PLAY_DEFAULT_TIMER.maxSec));
    const defaultSec = Math.min(maxSec, Math.max(minSec, positive(given.defaultSec, LI_PLAY_DEFAULT_TIMER.defaultSec)));
    return { defaultSec, stepSec: positive(given.stepSec, LI_PLAY_DEFAULT_TIMER.stepSec), minSec, maxSec };
}
/**
 * The labels: the defaults with the host's on top. With a label source, each label is a getter that asks the source
 * first, so the screens show the host's current text without the library knowing where it comes from.
 */
function resolveLiPlayLabels(given, source) {
    const base = { ...LI_PLAY_DEFAULT_LABELS, ...(given || {}) };
    if (typeof source !== 'function') {
        return base;
    }
    const labels = {};
    Object.keys(base).forEach(key => {
        Object.defineProperty(labels, key, {
            enumerable: true,
            get: () => {
                let value = null;
                try {
                    value = source(key);
                }
                catch {
                    value = null;
                }
                return typeof value === 'string' && value ? value : base[key];
            },
        });
    });
    return labels;
}
/** The defaults with the host's values on top */
function resolveLiPlayConfig(input) {
    const given = input || {};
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
    };
}
/** Optional. A host provides it to point the socket elsewhere, change the retry policy or localize labels. */
const LIVE_INTERACTION_PLAY_CONFIG = new InjectionToken('LIVE_INTERACTION_PLAY_CONFIG');
const LI_PLAY_HOST = new InjectionToken('LI_PLAY_HOST');
/** validate's action for a screen (protocol §1.1): LAUNCH for the coordinator's deck, JOIN for the stage and learners */
function liValidateAction(options) {
    return options && options.role === 'COORDINATOR' && options.view !== 'STAGE' ? 'LAUNCH' : 'JOIN';
}
/**
 * Optional. Swaps the real socket (the default, RtsSocketConnection) for another connection, e.g.
 * `{ provide: LI_RTS_CONNECTION_FACTORY, useValue: () => new FakeRtsConnection({ autoJoin: {} }) }`.
 */
const LI_RTS_CONNECTION_FACTORY = new InjectionToken('LI_RTS_CONNECTION_FACTORY');

const RUN_STATUSES$1 = ['WAITING', 'LIVE', 'PAUSED', 'ENDED'];
/**
 * The context as validate's path: `program/{programId}/batch/{batchId}/session/{sessionId}/groups/{groupId}`. A host
 * hands it out as the "join code" (getRtsCode) and posts to `<base>/<path>/validate`.
 */
function liValidatePath(ctx) {
    const part = (value) => encodeURIComponent(value || '');
    return `program/${part(ctx.programId)}/batch/${part(ctx.batchId)}/session/${part(ctx.sessionId)}/groups/${part(ctx.groupId)}`;
}
/** the context back from liValidatePath; null when the string is not one */
function liContextFromValidatePath(path) {
    const match = /^program\/([^/]+)\/batch\/([^/]+)\/session\/([^/]+)\/groups\/([^/]+)$/.exec(path || '');
    if (!match) {
        return null;
    }
    const part = (value) => decodeURIComponent(value);
    return { programId: part(match[1]), batchId: part(match[2]), sessionId: part(match[3]), groupId: part(match[4]) };
}
/** The validate API's own path (ids in the body), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
const LI_VALIDATE_BODY_PATH = '/rts/v1/live-interaction/connect';
/**
 * validate's body with the ids (LI_VALIDATE_BODY_PATH); action and view as liValidateBody, the view only for the
 * coordinator (a learner's JOIN has none). No rtsCode: the ids name the session, and a join code in the options
 * is never sent.
 */
function liValidateRequestBody(ctx, options) {
    const { action, view } = liValidateBody(options).request;
    const body = {
        request: { programId: ctx.programId, batchId: ctx.batchId, sessionId: ctx.sessionId, rtsQuestionGroupId: ctx.groupId, action },
    };
    if (options && options.role === 'COORDINATOR') {
        body.request.view = view;
    }
    return body;
}
/** validate's body: the action (LAUNCH for the coordinator's deck, JOIN otherwise) and the view */
function liValidateBody(options) {
    return { request: { action: liValidateAction(options), view: options && options.view === 'STAGE' ? 'STAGE' : 'DECK' } };
}
/** validate's response (the platform envelope, or its result) as the join result */
function liJoinResultFrom(body) {
    const result = body && body.result && typeof body.result === 'object' ? body.result : body || {};
    const join = { pass: typeof result.pass === 'string' ? result.pass : '' };
    ['role', 'roomKey', 'wsUrl', 'liveStatus', 'view', 'rtsCode', 'qrImage', 'qrData', 'title', 'launchedOn', 'userName'].forEach(key => {
        if (result[key] !== undefined && result[key] !== null && result[key] !== '') {
            join[key] = result[key];
        }
    });
    if (typeof result.expiresIn === 'number') {
        join.expiresIn = result.expiresIn;
    }
    if (result.roomKey && !join.roomId) {
        join.roomId = result.roomKey;
    }
    return join;
}
/** a refused validate's message from the platform envelope (params.errmsg), or '' */
function liValidateErrorMessage(error) {
    const body = error && error.error;
    const message = body && body.params && body.params.errmsg;
    return typeof message === 'string' ? message : '';
}
/** the run's status from a successful validate: liveStatus, LIVE when it does not say (validate let the user in) */
function liRunStatusFromJoin(join) {
    const status = join && join.liveStatus ? String(join.liveStatus).toUpperCase() : '';
    return RUN_STATUSES$1.indexOf(status) >= 0 ? status : 'LIVE';
}
/**
 * The run's status from a refused validate: 409 RTS_SESSION_NOT_LIVE → WAITING, RTS_RUN_ENDED / RTS_BATCH_CLOSED →
 * ENDED, 400 RTS_INVALID_CODE → LIVE (a learner's status lookup sends no code, and the code is checked only once the
 * run is live); null when the refusal says nothing about the status (not enrolled, a passing failure).
 */
function liRunStatusFromRefusal(error) {
    const refusal = liJoinRefusal(error);
    if (refusal === 'NOT_LIVE') {
        return 'WAITING';
    }
    if (refusal === 'INVALID_CODE') {
        return 'LIVE';
    }
    return refusal === 'ENDED' ? 'ENDED' : null;
}

/** The Reports tab: the run and one card per question (JSON), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
const LI_REPORT_SUMMARY_BODY_PATH = '/rts/v1/live-interaction/report/summary';
/** Who responded to one question, option or word (JSON) */
const LI_REPORT_RESPONDENTS_BODY_PATH = '/rts/v1/live-interaction/report/respondents';
/** One CSV file: the respondents or the question results (text/csv, attachment) */
const LI_REPORT_DOWNLOAD_BODY_PATH = '/rts/v1/live-interaction/report';
/** the download menu's options, in the order it lists them */
const LI_REPORT_DOWNLOAD_TYPES = ['RESPONDENTS', 'QUESTION_RESULTS'];
function runIds(ctx) {
    return { programId: ctx.programId, batchId: ctx.batchId, sessionId: ctx.sessionId, rtsQuestionGroupId: ctx.groupId };
}
/** POST LI_REPORT_SUMMARY_BODY_PATH's body: the run's ids */
function liReportSummaryBody(ctx) {
    return { request: runIds(ctx) };
}
/**
 * POST LI_REPORT_RESPONDENTS_BODY_PATH's body: the run's ids, the question's id (the summary's UUID, not 'Q<n>') and
 * at most one filter. An optionId wins over a word, since the API refuses both.
 */
function liReportRespondentsBody(ctx, questionId, filter) {
    const request = { ...runIds(ctx), questionId };
    if (filter && filter.optionId) {
        request.optionId = filter.optionId;
    }
    else if (filter && filter.word) {
        request.word = filter.word;
    }
    return { request };
}
/** POST LI_REPORT_DOWNLOAD_BODY_PATH's body: the run's ids and which file */
function liReportDownloadBody(ctx, type) {
    return { request: { ...runIds(ctx), reportType: type } };
}
function resultOf(body) {
    return body && body.result && typeof body.result === 'object' ? body.result : body || {};
}
function count(value) {
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0;
}
function reportQuestionFrom(card) {
    const questionNo = card && Number(card.questionNo);
    if (!questionNo || questionNo < 1 || Math.floor(questionNo) !== questionNo) {
        return null;
    }
    const question = { questionIndex: questionNo - 1, total: count(card.responseCount) };
    if (typeof card.questionId === 'string' && card.questionId) {
        question.questionId = card.questionId;
    }
    if (typeof card.correctCount === 'number') {
        question.correctCount = count(card.correctCount);
    }
    if (Array.isArray(card.options)) {
        const counts = {};
        card.options.forEach((option) => {
            if (option && option.id !== undefined && option.id !== null) {
                counts[String(option.id)] = count(option.count);
            }
        });
        question.counts = counts;
    }
    if (Array.isArray(card.words)) {
        question.words = card.words
            .filter((word) => word && typeof word.word === 'string' && word.word)
            .map((word) => [word.word, count(word.count)]);
    }
    if (Array.isArray(card.textAnswers)) {
        question.textAnswers = card.textAnswers
            .filter((answer) => answer && typeof answer.text === 'string')
            .map((answer) => {
            const text = { text: answer.text };
            if (answer.userId) {
                text.userId = String(answer.userId);
            }
            if (answer.name) {
                text.name = String(answer.name);
            }
            if (answer.answeredOn) {
                text.answeredAt = answer.answeredOn;
            }
            return text;
        });
    }
    return question;
}
/**
 * The summary's result (the platform envelope, or its result) as the Reports tab's report: questionNo (1-based)
 * becomes questionIndex, responseCount the total, options their counts by option id, words [word, count] pairs.
 */
function liReportFromSummary(body) {
    const result = resultOf(body);
    const report = {
        questions: (Array.isArray(result.questions) ? result.questions : [])
            .map(reportQuestionFrom)
            .filter((question) => !!question),
    };
    if (result.endedOn) {
        report.endedAt = result.endedOn;
    }
    if (result.launchedOn) {
        report.launchedAt = result.launchedOn;
    }
    if (typeof result.title === 'string' && result.title) {
        report.title = result.title;
    }
    if (typeof result.responderCount === 'number') {
        report.responderCount = count(result.responderCount);
    }
    return report;
}
/** the respondents' result (the platform envelope, or its result) as person rows, oldest answer first */
function liRespondentsFrom(body) {
    const result = resultOf(body);
    return (Array.isArray(result.respondents) ? result.respondents : [])
        .filter((row) => row && row.userId)
        .map((row) => ({ userId: String(row.userId), name: typeof row.name === 'string' ? row.name : '', connected: true }));
}
/**
 * The CSV's file name: Content-Disposition's filename when the response says it (and the browser may read the
 * header), else the contract's `rts_{batchId}_{rtsQuestionGroupId}_respondents.csv` / `…_question_results.csv`, with
 * any character other than A–Z a–z 0–9 _ . - made `_`.
 */
function liReportFileName(contentDisposition, ctx, type) {
    const header = contentDisposition || '';
    const star = /filename\*\s*=\s*(?:UTF-8'[^']*')?([^;]+)/i.exec(header);
    const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
    let name = '';
    try {
        name = star ? decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')) : plain ? plain[1].trim() : '';
    }
    catch {
        name = plain ? plain[1].trim() : '';
    }
    if (!name) {
        name = `rts_${ctx.batchId}_${ctx.groupId}_${type === 'RESPONDENTS' ? 'respondents' : 'question_results'}.csv`;
    }
    return name.replace(/[^A-Za-z0-9_.-]/g, '_');
}
/** a Blob's text: Blob.text where the browser has it, else FileReader */
function blobText(blob) {
    if (typeof blob.text === 'function') {
        return blob.text();
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
    });
}
/**
 * A refused download (requested as a Blob) with its JSON envelope read back: the same error, its `error` the parsed
 * body when it was JSON, so liReportErrorMessage and liReportRefusal can read it. Never rejects.
 */
function liReportErrorWithBody(error) {
    const body = error && error.error;
    if (typeof Blob === 'undefined' || !(body instanceof Blob)) {
        return Promise.resolve(error);
    }
    return blobText(body).then(text => {
        try {
            return { ...error, status: error.status, error: JSON.parse(text) };
        }
        catch {
            return error;
        }
    }, () => error);
}
/** a refused Reports call's code (params.err), or '' */
function liReportErrorCode(error) {
    const body = error && error.error;
    const code = body && body.params && body.params.err;
    return typeof code === 'string' ? code : '';
}
/** a refused Reports call's message (params.errmsg), or '' */
function liReportErrorMessage(error) {
    const body = error && error.error;
    const message = body && body.params && body.params.errmsg;
    return typeof message === 'string' ? message : '';
}
function liReportRefusal(error) {
    const code = liReportErrorCode(error);
    if (code === 'RTS_SESSION_NOT_ENDED' || (!code && error && error.status === 409)) {
        return 'NOT_ENDED';
    }
    if (code === 'RTS_TOO_MANY_REQUESTS' || (error && error.status === 429)) {
        return 'TOO_MANY';
    }
    return null;
}
/** saves a downloaded file: a temporary object URL behind an `<a download>`, clicked, then let go */
function liSaveBlob(blob, fileName, doc = document) {
    const url = URL.createObjectURL(blob);
    const link = doc.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    doc.body.appendChild(link);
    try {
        link.click();
    }
    finally {
        doc.body.removeChild(link);
        // the click starts the download synchronously; revoking on the next tick keeps old Safari happy
        setTimeout(() => URL.revokeObjectURL(url), 0);
    }
}

/** pageContext.module of every Live Interaction event */
const LI_TELEMETRY_MODULE = 'Live Interaction';
/** object.type of every Live Interaction event */
const LI_TELEMETRY_OBJECT_TYPE = 'LiveInteraction';
/** The interact action ids (edata.id): stable, raised when the user acts, not when a reply arrives */
const LI_TELEMETRY_ACTIONS = {
    // Lobby
    launch: 'li-launch',
    displayQrStage: 'li-display-qr-stage',
    // Question Deck
    pushQuestion: 'li-push-question',
    stopAnswers: 'li-stop-answers',
    resumeAnswers: 'li-resume-answers',
    next: 'li-next',
    prev: 'li-prev',
    selectQuestion: 'li-select-question',
    revealAnswer: 'li-reveal-answer',
    showResults: 'li-show-results',
    hideResults: 'li-hide-results',
    timerOn: 'li-timer-on',
    timerOff: 'li-timer-off',
    timerChange: 'li-timer-change',
    closeSession: 'li-close-session',
    // Reports (target: the question, 'Q3')
    reportRespondentsOpen: 'li-report-respondents-open',
    reportRespondentsClose: 'li-report-respondents-close',
    /** pageid: the option id */
    reportOption: 'li-report-option',
    /** the report, or one question's respondents (with its target, and pageid: the option id when there is one) */
    reportRetry: 'li-report-retry',
    /** the Download report menu's option; pageid is the report type */
    reportDownload: 'li-report-download',
    // Leave dialog
    leaveStay: 'li-leave-stay',
    leave: 'li-leave',
    leaveEndAll: 'li-leave-end-all',
    // Header
    viewStage: 'li-view-stage',
    viewCoordinator: 'li-view-coordinator',
    tabLobby: 'li-tab-lobby',
    tabDeck: 'li-tab-deck',
    tabReports: 'li-tab-reports',
    // Learner (learner spec §5.4; subType 'learner' or 'pip')
    learnerJoin: 'li-learner-join',
    /** target: the question, 'Q2' */
    learnerSubmit: 'li-learner-submit',
    learnerLeave: 'li-learner-leave',
    learnerStay: 'li-learner-stay',
    learnerRejoin: 'li-learner-rejoin',
    /** leave the joined one to open another */
    learnerSwitch: 'li-learner-switch',
    learnerFullscreen: 'li-learner-fullscreen',
    learnerMinimize: 'li-learner-minimize',
    learnerRestore: 'li-learner-restore',
    learnerBackToProgram: 'li-learner-back-to-program',
    learnerBackToHome: 'li-learner-back-to-home',
    pipExpand: 'li-pip-expand',
    pipClose: 'li-pip-close',
    pipRejoin: 'li-pip-rejoin',
};
const LI_TAB_ACTIONS = {
    lobby: LI_TELEMETRY_ACTIONS.tabLobby,
    deck: LI_TELEMETRY_ACTIONS.tabDeck,
    reports: LI_TELEMETRY_ACTIONS.tabReports,
};
/** li-tab-lobby | li-tab-deck | li-tab-reports */
function liTabAction(tab) {
    return LI_TAB_ACTIONS[tab];
}
/** edata.target for a question (0-based index): 'Q1', 'Q2', … */
function liQuestionTarget(index) {
    return `Q${index + 1}`;
}
/**
 * Interact telemetry for the run-time screens, through utils-v2's root EventService. Every event has
 * edata { type: 'click', subType: <screen>, id: <action>, target? / pageid? }, object { id: groupId,
 * type: 'LiveInteraction', rollup: { l1: programId, l2: batchId, l3: sessionId } } and pageContext
 * { module: 'Live Interaction' }. Provided by each container, which sets its context.
 * It never throws: a missing or failing EventService is ignored, so telemetry never breaks a feature.
 */
class LiTelemetry {
    constructor(injector) {
        this.injector = injector;
        this.context = null;
    }
    /** which Live Interaction of which batch session the events are about */
    setContext(context) {
        this.context = context;
    }
    /** raises one interact event */
    interact(screen, action, extra = {}) {
        try {
            const events = this.injector.get(EventService, null);
            if (!events) {
                return;
            }
            const edata = { type: 'click', subType: screen, id: action };
            if (extra.target) {
                edata.target = extra.target;
            }
            if (extra.pageid !== undefined && extra.pageid !== null) {
                edata.pageid = extra.pageid;
            }
            events.raiseInteractTelemetry(edata, this.object(), { module: LI_TELEMETRY_MODULE });
        }
        catch {
            // telemetry never breaks a feature
        }
    }
    object() {
        const context = this.context;
        return {
            id: context ? context.groupId : '',
            type: LI_TELEMETRY_OBJECT_TYPE,
            rollup: {
                l1: context ? context.programId : '',
                l2: context ? context.batchId : '',
                l3: context ? context.sessionId : '',
            },
        };
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTelemetry, deps: [{ token: i0.Injector }], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTelemetry }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTelemetry, decorators: [{
            type: Injectable
        }], ctorParameters: () => [{ type: i0.Injector }] });

/**
 * The play screens' yes / no confirmation, opened with MatDialog. It closes with true from the confirm button,
 * false from Cancel and 'extra' from the optional third button; closing it any other way (Escape, backdrop) gives
 * undefined, which callers treat as no.
 * Same text, buttons and result as consumption's ConfirmationDialogComponent, which this package does not depend on.
 */
class LiConfirmDialogComponent {
    constructor(dialogRef, data) {
        this.dialogRef = dialogRef;
        this.data = data;
    }
    get type() {
        return this.data.type || 'primary';
    }
    close(result) {
        this.dialogRef.close(result);
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiConfirmDialogComponent, deps: [{ token: i1$1.MatDialogRef }, { token: MAT_DIALOG_DATA }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiConfirmDialogComponent, isStandalone: false, selector: "sb-uic-li-confirm-dialog", ngImport: i0, template: "<div class=\"li-confirm\" role=\"alertdialog\" [attr.aria-labelledby]=\"data.description ? 'li-confirm-text' : null\">\n  <mat-icon *ngIf=\"data.iconName\" class=\"li-confirm-icon\" [class.li-confirm-icon--warning]=\"type === 'warning'\"\n    [class.li-confirm-icon--primary]=\"type === 'primary'\" aria-hidden=\"true\">{{ data.iconName }}</mat-icon>\n  <p *ngIf=\"data.description\" id=\"li-confirm-text\" class=\"li-confirm-text\">{{ data.description }}</p>\n  <div class=\"li-confirm-actions\">\n    <button type=\"button\" class=\"li-confirm-btn li-confirm-cancel\" cdkFocusInitial (click)=\"close(false)\">{{ data.cancelLabel }}</button>\n    <button *ngIf=\"data.extraLabel\" type=\"button\" class=\"li-confirm-btn li-confirm-extra\" (click)=\"close('extra')\">\n      {{ data.extraLabel }}\n    </button>\n    <button type=\"button\" class=\"li-confirm-btn li-confirm-yes\" (click)=\"close(true)\">{{ data.confirmLabel }}</button>\n  </div>\n</div>\n", styles: [".li-confirm{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px}.li-confirm-icon{width:48px;height:48px;font-size:48px;line-height:48px}.li-confirm-icon--warning{color:#f3962f}.li-confirm-icon--primary{color:#1b4ca1}.li-confirm-text{margin:0;font-family:Lato,sans-serif;font-size:16px;font-weight:400;line-height:normal;text-align:center;color:#1b4ca1}.li-confirm-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}button.li-confirm-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:90px;height:40px;margin:0;padding:0 20px;border:1px solid #1b4ca1;border-radius:20px;font-family:Lato,sans-serif;font-size:14px;font-weight:700;line-height:1;cursor:pointer;white-space:nowrap}button.li-confirm-btn:focus-visible{outline:2px solid #1b4ca1;outline-offset:2px}button.li-confirm-cancel{background:#fff;color:#1b4ca1}button.li-confirm-cancel:hover{background:#eef2fa}button.li-confirm-extra{border-color:#d13924;background:#fff;color:#d13924}button.li-confirm-extra:hover{background:#fdecea}button.li-confirm-yes{background:#1b4ca1;color:#fff}button.li-confirm-yes:hover{background:#163f86}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiConfirmDialogComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-confirm-dialog', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-confirm\" role=\"alertdialog\" [attr.aria-labelledby]=\"data.description ? 'li-confirm-text' : null\">\n  <mat-icon *ngIf=\"data.iconName\" class=\"li-confirm-icon\" [class.li-confirm-icon--warning]=\"type === 'warning'\"\n    [class.li-confirm-icon--primary]=\"type === 'primary'\" aria-hidden=\"true\">{{ data.iconName }}</mat-icon>\n  <p *ngIf=\"data.description\" id=\"li-confirm-text\" class=\"li-confirm-text\">{{ data.description }}</p>\n  <div class=\"li-confirm-actions\">\n    <button type=\"button\" class=\"li-confirm-btn li-confirm-cancel\" cdkFocusInitial (click)=\"close(false)\">{{ data.cancelLabel }}</button>\n    <button *ngIf=\"data.extraLabel\" type=\"button\" class=\"li-confirm-btn li-confirm-extra\" (click)=\"close('extra')\">\n      {{ data.extraLabel }}\n    </button>\n    <button type=\"button\" class=\"li-confirm-btn li-confirm-yes\" (click)=\"close(true)\">{{ data.confirmLabel }}</button>\n  </div>\n</div>\n", styles: [".li-confirm{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px}.li-confirm-icon{width:48px;height:48px;font-size:48px;line-height:48px}.li-confirm-icon--warning{color:#f3962f}.li-confirm-icon--primary{color:#1b4ca1}.li-confirm-text{margin:0;font-family:Lato,sans-serif;font-size:16px;font-weight:400;line-height:normal;text-align:center;color:#1b4ca1}.li-confirm-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}button.li-confirm-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:90px;height:40px;margin:0;padding:0 20px;border:1px solid #1b4ca1;border-radius:20px;font-family:Lato,sans-serif;font-size:14px;font-weight:700;line-height:1;cursor:pointer;white-space:nowrap}button.li-confirm-btn:focus-visible{outline:2px solid #1b4ca1;outline-offset:2px}button.li-confirm-cancel{background:#fff;color:#1b4ca1}button.li-confirm-cancel:hover{background:#eef2fa}button.li-confirm-extra{border-color:#d13924;background:#fff;color:#d13924}button.li-confirm-extra:hover{background:#fdecea}button.li-confirm-yes{background:#1b4ca1;color:#fff}button.li-confirm-yes:hover{background:#163f86}\n"] }]
        }], ctorParameters: () => [{ type: i1$1.MatDialogRef }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MAT_DIALOG_DATA]
                }] }] });

/** Up to two letters: the first letters of the first and last words of a name; '?' without one */
function liInitials(name) {
    const words = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
        return '?';
    }
    const letters = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
    return letters.map(word => Array.from(word)[0]).join('').toUpperCase();
}
/**
 * One person (screens spec §3.3): avatar (image, or initials), name, an optional second line, and on the right a
 * time, a chip and / or an ID. Every text is shown as text, never as HTML.
 */
class LiPersonRowComponent {
    constructor(cdr) {
        this.cdr = cdr;
        this.name = '';
        /** e.g. the designation (B22) */
        this.subtitle = null;
        this.avatarUrl = null;
        /** e.g. "1 min ago" */
        this.time = null;
        this.chip = null;
        this.chipLabel = null;
        /** e.g. "KY-31077" */
        this.idText = null;
        /** greys the row, e.g. someone who left */
        this.muted = false;
        this.imageFailed = false;
    }
    get initials() {
        return liInitials(this.name);
    }
    get showImage() {
        return !!this.avatarUrl && !this.imageFailed;
    }
    ngOnChanges(changes) {
        if (changes['avatarUrl']) {
            this.imageFailed = false;
        }
    }
    onImageError() {
        this.imageFailed = true;
        this.cdr.markForCheck();
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPersonRowComponent, deps: [{ token: i0.ChangeDetectorRef }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiPersonRowComponent, isStandalone: false, selector: "sb-uic-li-person-row", inputs: { name: "name", subtitle: "subtitle", avatarUrl: "avatarUrl", time: "time", chip: "chip", chipLabel: "chipLabel", idText: "idText", muted: "muted" }, usesOnChanges: true, ngImport: i0, template: "<div class=\"li-person\" [class.li-person--muted]=\"muted\">\n  <span class=\"li-person-avatar\" aria-hidden=\"true\">\n    <img *ngIf=\"showImage; else initialsTpl\" [src]=\"avatarUrl\" alt=\"\" (error)=\"onImageError()\">\n    <ng-template #initialsTpl>{{ initials }}</ng-template>\n  </span>\n  <span class=\"li-person-text\">\n    <span class=\"li-person-name\">{{ name }}</span>\n    <span *ngIf=\"subtitle\" class=\"li-person-subtitle\">{{ subtitle }}</span>\n  </span>\n  <span class=\"li-person-trailing\">\n    <span *ngIf=\"idText\" class=\"li-person-id\">{{ idText }}</span>\n    <span *ngIf=\"time\" class=\"li-person-time\">{{ time }}</span>\n    <sb-uic-li-status-pill *ngIf=\"chip\" [kind]=\"chip\" [label]=\"chipLabel\"></sb-uic-li-status-pill>\n  </span>\n</div>\n", styles: [":host{display:block}.li-person{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-person-avatar{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:var(--li-avatar-size, 36px);height:var(--li-avatar-size, 36px);overflow:hidden;border-radius:50%;background:var(--li-avatar-bg, #dfe7f5);font-size:13px;font-weight:700;color:var(--li-primary, #1b4ca1)}.li-person-avatar img{width:100%;height:100%;object-fit:cover}.li-person-text{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-person-name,.li-person-subtitle{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li-person-name{font-size:14px;font-weight:600;line-height:20px}.li-person-subtitle{font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-person-trailing{display:inline-flex;flex:0 0 auto;align-items:center;gap:10px}.li-person-time,.li-person-id{font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6));white-space:nowrap}.li-person--muted .li-person-avatar,.li-person--muted .li-person-name{opacity:.55}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: LiStatusPillComponent, selector: "sb-uic-li-status-pill", inputs: ["kind", "label", "count"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPersonRowComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-person-row', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-person\" [class.li-person--muted]=\"muted\">\n  <span class=\"li-person-avatar\" aria-hidden=\"true\">\n    <img *ngIf=\"showImage; else initialsTpl\" [src]=\"avatarUrl\" alt=\"\" (error)=\"onImageError()\">\n    <ng-template #initialsTpl>{{ initials }}</ng-template>\n  </span>\n  <span class=\"li-person-text\">\n    <span class=\"li-person-name\">{{ name }}</span>\n    <span *ngIf=\"subtitle\" class=\"li-person-subtitle\">{{ subtitle }}</span>\n  </span>\n  <span class=\"li-person-trailing\">\n    <span *ngIf=\"idText\" class=\"li-person-id\">{{ idText }}</span>\n    <span *ngIf=\"time\" class=\"li-person-time\">{{ time }}</span>\n    <sb-uic-li-status-pill *ngIf=\"chip\" [kind]=\"chip\" [label]=\"chipLabel\"></sb-uic-li-status-pill>\n  </span>\n</div>\n", styles: [":host{display:block}.li-person{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-person-avatar{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:var(--li-avatar-size, 36px);height:var(--li-avatar-size, 36px);overflow:hidden;border-radius:50%;background:var(--li-avatar-bg, #dfe7f5);font-size:13px;font-weight:700;color:var(--li-primary, #1b4ca1)}.li-person-avatar img{width:100%;height:100%;object-fit:cover}.li-person-text{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-person-name,.li-person-subtitle{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li-person-name{font-size:14px;font-weight:600;line-height:20px}.li-person-subtitle{font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-person-trailing{display:inline-flex;flex:0 0 auto;align-items:center;gap:10px}.li-person-time,.li-person-id{font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6));white-space:nowrap}.li-person--muted .li-person-avatar,.li-person--muted .li-person-name{opacity:.55}\n"] }]
        }], ctorParameters: () => [{ type: i0.ChangeDetectorRef }], propDecorators: { name: [{
                type: Input
            }], subtitle: [{
                type: Input
            }], avatarUrl: [{
                type: Input
            }], time: [{
                type: Input
            }], chip: [{
                type: Input
            }], chipLabel: [{
                type: Input
            }], idText: [{
                type: Input
            }], muted: [{
                type: Input
            }] } });

/**
 * The join QR on the lobby's blue panel (screens spec §2.2): blurred with a call to action over it before launch,
 * sharp with the join code under it once live, blurred again with a message when ended. The image comes from
 * the host (B23); the panel draws no QR itself.
 */
class LiQrPanelComponent {
    constructor() {
        this.imageUrl = null;
        this.qrAlt = 'QR code';
        /** the typed join code, shown under a sharp QR */
        this.code = null;
        this.codeLabel = null;
        this.blurred = true;
        /** the button over a blurred QR, e.g. Launch Live Interaction; none when null */
        this.ctaLabel = null;
        /** spinner and busyLabel on the button, which is disabled meanwhile */
        this.ctaBusy = false;
        this.ctaBusyLabel = null;
        this.ctaDisabled = false;
        /** shown over a blurred QR instead of the button, e.g. Session ended */
        this.message = null;
        this.messageActionLabel = null;
        /** the top-right button, e.g. Display QR in Stage View; none when null */
        this.stageLabel = null;
        this.stageDisabled = false;
        /** a note in the top-right instead of the stage button, e.g. Session already completed; none when null */
        this.stageNote = null;
        this.cta = new EventEmitter();
        this.stage = new EventEmitter();
        this.messageAction = new EventEmitter();
    }
    get showCode() {
        return !this.blurred && !!this.code;
    }
    get showCta() {
        return this.blurred && !this.message && !!this.ctaLabel;
    }
    onCta() {
        if (!this.ctaBusy && !this.ctaDisabled) {
            this.cta.emit();
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQrPanelComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiQrPanelComponent, isStandalone: false, selector: "sb-uic-li-qr-panel", inputs: { imageUrl: "imageUrl", qrAlt: "qrAlt", code: "code", codeLabel: "codeLabel", blurred: "blurred", ctaLabel: "ctaLabel", ctaBusy: "ctaBusy", ctaBusyLabel: "ctaBusyLabel", ctaDisabled: "ctaDisabled", message: "message", messageActionLabel: "messageActionLabel", stageLabel: "stageLabel", stageDisabled: "stageDisabled", stageNote: "stageNote" }, outputs: { cta: "cta", stage: "stage", messageAction: "messageAction" }, ngImport: i0, template: "<section class=\"li-qr-panel\">\n  <div class=\"li-qr-panel-top\">\n    <span *ngIf=\"stageNote; else stageButton\" class=\"li-qr-stage-note\" role=\"status\">\n      <mat-icon aria-hidden=\"true\">event_available</mat-icon>{{ stageNote }}\n    </span>\n    <ng-template #stageButton>\n    <button *ngIf=\"stageLabel\" type=\"button\" class=\"li-btn li-qr-stage-btn\" [disabled]=\"stageDisabled\"\n      (click)=\"stage.emit()\">\n      <mat-icon aria-hidden=\"true\">present_to_all</mat-icon>{{ stageLabel }}\n    </button>\n    </ng-template>\n  </div>\n\n  <div class=\"li-qr-body\">\n    <div class=\"li-qr-card\" [class.li-qr-card--blurred]=\"blurred\">\n      <img *ngIf=\"imageUrl; else noImage\" class=\"li-qr-image\" [src]=\"imageUrl\" [attr.alt]=\"blurred ? '' : qrAlt\"\n        [attr.aria-hidden]=\"blurred ? 'true' : null\">\n      <ng-template #noImage>\n        <span class=\"li-qr-placeholder\" aria-hidden=\"true\"><mat-icon>qr_code_2</mat-icon></span>\n      </ng-template>\n\n      <div *ngIf=\"showCta\" class=\"li-qr-overlay\">\n        <button type=\"button\" class=\"li-btn li-btn-primary li-qr-cta\" [disabled]=\"ctaBusy || ctaDisabled\"\n          [attr.aria-busy]=\"ctaBusy\" (click)=\"onCta()\">\n          <span *ngIf=\"ctaBusy\" class=\"li-qr-spinner\" aria-hidden=\"true\"></span>\n          {{ ctaBusy && ctaBusyLabel ? ctaBusyLabel : ctaLabel }}\n        </button>\n      </div>\n\n      <div *ngIf=\"blurred && message\" class=\"li-qr-overlay li-qr-overlay--message\" role=\"status\">\n        <span class=\"li-qr-message\">{{ message }}</span>\n        <button *ngIf=\"messageActionLabel\" type=\"button\" class=\"li-btn\" (click)=\"messageAction.emit()\">\n          {{ messageActionLabel }}\n        </button>\n      </div>\n    </div>\n\n    <div *ngIf=\"showCode\" class=\"li-qr-code\">\n      <span *ngIf=\"codeLabel\" class=\"li-qr-code-label\">{{ codeLabel }}</span>\n      <span class=\"li-qr-code-value\">{{ code }}</span>\n    </div>\n  </div>\n</section>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-qr-panel{box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-height:420px;padding:16px 20px 28px;border-radius:var(--li-radius, 12px);background:var(--li-qr-panel, #1b4ca1);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}.li-qr-panel-top{display:flex;justify-content:flex-end;min-height:28px}.li-qr-stage-note{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:#ffffff29;color:#fff;font-size:14px;font-weight:600}.li-qr-stage-note .mat-icon{width:18px;height:18px;font-size:18px}button.li-btn.li-qr-stage-btn{border-color:#fff;background:#fff}.li-qr-body{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:16px}.li-qr-card{position:relative;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:var(--li-qr-size, 240px);height:var(--li-qr-size, 240px);padding:12px;overflow:hidden;border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-qr-image,.li-qr-placeholder{width:100%;height:100%;transition-property:filter,opacity;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qr-image,.li-qr-placeholder{animation:none!important;transition:none!important}}.li-qr-image{object-fit:contain}.li-qr-placeholder{display:flex;align-items:center;justify-content:center;color:var(--li-text, #1f1f1f)}.li-qr-placeholder .mat-icon{width:160px;height:160px;font-size:160px;line-height:160px}.li-qr-card--blurred .li-qr-image,.li-qr-card--blurred .li-qr-placeholder{filter:blur(8px);opacity:.6}.li-qr-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px;text-align:center;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qr-overlay{animation:none!important;transition:none!important}}button.li-btn.li-qr-cta{height:36px;padding:0 18px;border-radius:18px;font-size:13px}.li-qr-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-qr-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-qr-message{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;color:var(--li-text, #1f1f1f)}.li-qr-code{display:flex;flex-direction:column;align-items:center;gap:2px;color:#fff;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qr-code{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qr-code-label{font-size:12px;opacity:.85}.li-qr-code-value{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:32px;font-weight:700;line-height:40px;letter-spacing:.12em;word-break:break-all}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQrPanelComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-qr-panel', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<section class=\"li-qr-panel\">\n  <div class=\"li-qr-panel-top\">\n    <span *ngIf=\"stageNote; else stageButton\" class=\"li-qr-stage-note\" role=\"status\">\n      <mat-icon aria-hidden=\"true\">event_available</mat-icon>{{ stageNote }}\n    </span>\n    <ng-template #stageButton>\n    <button *ngIf=\"stageLabel\" type=\"button\" class=\"li-btn li-qr-stage-btn\" [disabled]=\"stageDisabled\"\n      (click)=\"stage.emit()\">\n      <mat-icon aria-hidden=\"true\">present_to_all</mat-icon>{{ stageLabel }}\n    </button>\n    </ng-template>\n  </div>\n\n  <div class=\"li-qr-body\">\n    <div class=\"li-qr-card\" [class.li-qr-card--blurred]=\"blurred\">\n      <img *ngIf=\"imageUrl; else noImage\" class=\"li-qr-image\" [src]=\"imageUrl\" [attr.alt]=\"blurred ? '' : qrAlt\"\n        [attr.aria-hidden]=\"blurred ? 'true' : null\">\n      <ng-template #noImage>\n        <span class=\"li-qr-placeholder\" aria-hidden=\"true\"><mat-icon>qr_code_2</mat-icon></span>\n      </ng-template>\n\n      <div *ngIf=\"showCta\" class=\"li-qr-overlay\">\n        <button type=\"button\" class=\"li-btn li-btn-primary li-qr-cta\" [disabled]=\"ctaBusy || ctaDisabled\"\n          [attr.aria-busy]=\"ctaBusy\" (click)=\"onCta()\">\n          <span *ngIf=\"ctaBusy\" class=\"li-qr-spinner\" aria-hidden=\"true\"></span>\n          {{ ctaBusy && ctaBusyLabel ? ctaBusyLabel : ctaLabel }}\n        </button>\n      </div>\n\n      <div *ngIf=\"blurred && message\" class=\"li-qr-overlay li-qr-overlay--message\" role=\"status\">\n        <span class=\"li-qr-message\">{{ message }}</span>\n        <button *ngIf=\"messageActionLabel\" type=\"button\" class=\"li-btn\" (click)=\"messageAction.emit()\">\n          {{ messageActionLabel }}\n        </button>\n      </div>\n    </div>\n\n    <div *ngIf=\"showCode\" class=\"li-qr-code\">\n      <span *ngIf=\"codeLabel\" class=\"li-qr-code-label\">{{ codeLabel }}</span>\n      <span class=\"li-qr-code-value\">{{ code }}</span>\n    </div>\n  </div>\n</section>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-qr-panel{box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-height:420px;padding:16px 20px 28px;border-radius:var(--li-radius, 12px);background:var(--li-qr-panel, #1b4ca1);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}.li-qr-panel-top{display:flex;justify-content:flex-end;min-height:28px}.li-qr-stage-note{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:#ffffff29;color:#fff;font-size:14px;font-weight:600}.li-qr-stage-note .mat-icon{width:18px;height:18px;font-size:18px}button.li-btn.li-qr-stage-btn{border-color:#fff;background:#fff}.li-qr-body{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:16px}.li-qr-card{position:relative;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:var(--li-qr-size, 240px);height:var(--li-qr-size, 240px);padding:12px;overflow:hidden;border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-qr-image,.li-qr-placeholder{width:100%;height:100%;transition-property:filter,opacity;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qr-image,.li-qr-placeholder{animation:none!important;transition:none!important}}.li-qr-image{object-fit:contain}.li-qr-placeholder{display:flex;align-items:center;justify-content:center;color:var(--li-text, #1f1f1f)}.li-qr-placeholder .mat-icon{width:160px;height:160px;font-size:160px;line-height:160px}.li-qr-card--blurred .li-qr-image,.li-qr-card--blurred .li-qr-placeholder{filter:blur(8px);opacity:.6}.li-qr-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px;text-align:center;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qr-overlay{animation:none!important;transition:none!important}}button.li-btn.li-qr-cta{height:36px;padding:0 18px;border-radius:18px;font-size:13px}.li-qr-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-qr-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-qr-message{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;color:var(--li-text, #1f1f1f)}.li-qr-code{display:flex;flex-direction:column;align-items:center;gap:2px;color:#fff;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qr-code{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qr-code-label{font-size:12px;opacity:.85}.li-qr-code-value{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:32px;font-weight:700;line-height:40px;letter-spacing:.12em;word-break:break-all}\n"] }]
        }], propDecorators: { imageUrl: [{
                type: Input
            }], qrAlt: [{
                type: Input
            }], code: [{
                type: Input
            }], codeLabel: [{
                type: Input
            }], blurred: [{
                type: Input
            }], ctaLabel: [{
                type: Input
            }], ctaBusy: [{
                type: Input
            }], ctaBusyLabel: [{
                type: Input
            }], ctaDisabled: [{
                type: Input
            }], message: [{
                type: Input
            }], messageActionLabel: [{
                type: Input
            }], stageLabel: [{
                type: Input
            }], stageDisabled: [{
                type: Input
            }], stageNote: [{
                type: Input
            }], cta: [{
                type: Output
            }], stage: [{
                type: Output
            }], messageAction: [{
                type: Output
            }] } });

/** A one-line notice across a panel (screens spec §3.3): reconnecting, can't reach, yet to be launched, closed */
class LiBannerComponent {
    constructor() {
        this.tone = 'info';
        this.text = '';
        /** an optional button at the end, e.g. Retry */
        this.actionLabel = null;
        this.actionDisabled = false;
        this.action = new EventEmitter();
    }
    get icon() {
        switch (this.tone) {
            case 'warn': return 'sync';
            case 'error': return 'cloud_off';
            case 'ended': return 'check_circle';
            default: return 'info';
        }
    }
    /** warnings and errors are announced straight away */
    get role() {
        return this.tone === 'warn' || this.tone === 'error' ? 'alert' : 'status';
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiBannerComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiBannerComponent, isStandalone: false, selector: "sb-uic-li-banner", inputs: { tone: "tone", text: "text", actionLabel: "actionLabel", actionDisabled: "actionDisabled" }, outputs: { action: "action" }, ngImport: i0, template: "<div class=\"li-banner\" [ngClass]=\"'li-banner--' + tone\" [attr.role]=\"role\">\n  <mat-icon class=\"li-banner-icon\" aria-hidden=\"true\">{{ icon }}</mat-icon>\n  <span class=\"li-banner-text\">{{ text }}<ng-content></ng-content></span>\n  <button *ngIf=\"actionLabel\" type=\"button\" class=\"li-btn\" [disabled]=\"actionDisabled\" (click)=\"action.emit()\">\n    {{ actionLabel }}\n  </button>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-banner{box-sizing:border-box;display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 14px;border-radius:8px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;line-height:18px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-banner{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-banner-icon{flex:0 0 auto;width:20px;height:20px;font-size:20px;line-height:20px}.li-banner-text{flex:1 1 auto;min-width:0}.li-banner--info{color:var(--li-info, #1b4ca1);background:var(--li-info-bg, #e8eef8)}.li-banner--warn{color:var(--li-warn, #8a5300);background:var(--li-warn-bg, #fff4e5)}.li-banner--error{color:var(--li-error, #b3261e);background:var(--li-error-bg, #fdecea)}.li-banner--ended{color:var(--li-ended, #4d4d4d);background:var(--li-ended-bg, #ededed)}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiBannerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-banner', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-banner\" [ngClass]=\"'li-banner--' + tone\" [attr.role]=\"role\">\n  <mat-icon class=\"li-banner-icon\" aria-hidden=\"true\">{{ icon }}</mat-icon>\n  <span class=\"li-banner-text\">{{ text }}<ng-content></ng-content></span>\n  <button *ngIf=\"actionLabel\" type=\"button\" class=\"li-btn\" [disabled]=\"actionDisabled\" (click)=\"action.emit()\">\n    {{ actionLabel }}\n  </button>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-banner{box-sizing:border-box;display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 14px;border-radius:8px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;line-height:18px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-banner{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-banner-icon{flex:0 0 auto;width:20px;height:20px;font-size:20px;line-height:20px}.li-banner-text{flex:1 1 auto;min-width:0}.li-banner--info{color:var(--li-info, #1b4ca1);background:var(--li-info-bg, #e8eef8)}.li-banner--warn{color:var(--li-warn, #8a5300);background:var(--li-warn-bg, #fff4e5)}.li-banner--error{color:var(--li-error, #b3261e);background:var(--li-error-bg, #fdecea)}.li-banner--ended{color:var(--li-ended, #4d4d4d);background:var(--li-ended-bg, #ededed)}\n"] }]
        }], propDecorators: { tone: [{
                type: Input
            }], text: [{
                type: Input
            }], actionLabel: [{
                type: Input
            }], actionDisabled: [{
                type: Input
            }], action: [{
                type: Output
            }] } });

/**
 * The page header (screens spec §2.1): back arrow and form title, "14 Questions · Created On Nov 09, 2024", and the
 * Coordinator | Stage View switch. Clicking the other side emits viewChange; the host opens that view.
 */
class LiPlayHeaderComponent {
    constructor() {
        this.title = '';
        this.questionCount = null;
        /** ISO date-time */
        this.createdOn = null;
        this.view = 'coordinator';
        this.showBack = true;
        /** the Coordinator | Stage View switch; the hosts turn it off once the session has ended */
        this.showViewSwitch = true;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        this.back = new EventEmitter();
        this.viewChange = new EventEmitter();
    }
    get questionsText() {
        if (this.questionCount === null || this.questionCount === undefined) {
            return '';
        }
        return `${this.questionCount} ${this.questionCount === 1 ? this.labels.question : this.labels.questions}`;
    }
    /** createdOn as epoch ms; null when missing or not a date, so the created part is left out */
    get createdAt() {
        return liToMillis(this.createdOn);
    }
    select(view) {
        if (view !== this.view) {
            this.viewChange.emit(view);
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPlayHeaderComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiPlayHeaderComponent, isStandalone: false, selector: "sb-uic-li-play-header", inputs: { title: "title", questionCount: "questionCount", createdOn: "createdOn", view: "view", showBack: "showBack", showViewSwitch: "showViewSwitch", labels: "labels" }, outputs: { back: "back", viewChange: "viewChange" }, ngImport: i0, template: "<header class=\"li-header\">\n  <div class=\"li-header-main\">\n    <button *ngIf=\"showBack\" type=\"button\" class=\"li-icon-btn li-header-back\" [attr.aria-label]=\"labels.back\"\n      (click)=\"back.emit()\">\n      <mat-icon aria-hidden=\"true\">arrow_back</mat-icon>\n    </button>\n    <div class=\"li-header-text\">\n      <h1 class=\"li-header-title\">{{ title }}</h1>\n      <p *ngIf=\"questionsText || createdAt !== null\" class=\"li-header-meta\">\n        <span *ngIf=\"questionsText\" class=\"li-header-count\">{{ questionsText }}</span>\n        <span *ngIf=\"questionsText && createdAt !== null\" aria-hidden=\"true\"> \u00B7 </span>\n        <span *ngIf=\"createdAt !== null\" class=\"li-header-created\">{{ labels.createdOn }} {{ createdAt | date: 'MMM dd, yyyy' }}</span>\n      </p>\n    </div>\n  </div>\n\n  <div *ngIf=\"showViewSwitch\" class=\"li-view-switch\" role=\"group\">\n    <button type=\"button\" class=\"li-view-option\" [class.active]=\"view === 'coordinator'\"\n      [attr.aria-pressed]=\"view === 'coordinator'\" (click)=\"select('coordinator')\">\n      {{ labels.coordinatorView }}\n    </button>\n    <button type=\"button\" class=\"li-view-option\" [class.active]=\"view === 'stage'\"\n      [attr.aria-pressed]=\"view === 'stage'\" (click)=\"select('stage')\">\n      {{ labels.stageView }}\n    </button>\n  </div>\n</header>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-header-main{display:flex;align-items:flex-start;gap:8px;min-width:0}.li-header-back{margin-top:2px}.li-header-text{min-width:0}.li-header-title{margin:0;overflow:hidden;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:20px;font-weight:700;line-height:32px;text-overflow:ellipsis;white-space:nowrap}.li-header-meta{margin:0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-view-switch{display:inline-flex;padding:3px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius-pill, 999px);background:var(--li-surface, #ffffff)}.li-view-option{height:30px;margin:0;padding:0 16px;border:0;border-radius:var(--li-radius-pill, 999px);background:transparent;font-family:inherit;font-size:13px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:pointer;transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-view-option{animation:none!important;transition:none!important}}.li-view-option.active{background:var(--li-primary, #1b4ca1);color:#fff;cursor:default}.li-view-option:hover:not(.active){background:var(--li-primary-soft, #e8eef8)}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "pipe", type: i1.DatePipe, name: "date" }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPlayHeaderComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-play-header', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<header class=\"li-header\">\n  <div class=\"li-header-main\">\n    <button *ngIf=\"showBack\" type=\"button\" class=\"li-icon-btn li-header-back\" [attr.aria-label]=\"labels.back\"\n      (click)=\"back.emit()\">\n      <mat-icon aria-hidden=\"true\">arrow_back</mat-icon>\n    </button>\n    <div class=\"li-header-text\">\n      <h1 class=\"li-header-title\">{{ title }}</h1>\n      <p *ngIf=\"questionsText || createdAt !== null\" class=\"li-header-meta\">\n        <span *ngIf=\"questionsText\" class=\"li-header-count\">{{ questionsText }}</span>\n        <span *ngIf=\"questionsText && createdAt !== null\" aria-hidden=\"true\"> \u00B7 </span>\n        <span *ngIf=\"createdAt !== null\" class=\"li-header-created\">{{ labels.createdOn }} {{ createdAt | date: 'MMM dd, yyyy' }}</span>\n      </p>\n    </div>\n  </div>\n\n  <div *ngIf=\"showViewSwitch\" class=\"li-view-switch\" role=\"group\">\n    <button type=\"button\" class=\"li-view-option\" [class.active]=\"view === 'coordinator'\"\n      [attr.aria-pressed]=\"view === 'coordinator'\" (click)=\"select('coordinator')\">\n      {{ labels.coordinatorView }}\n    </button>\n    <button type=\"button\" class=\"li-view-option\" [class.active]=\"view === 'stage'\"\n      [attr.aria-pressed]=\"view === 'stage'\" (click)=\"select('stage')\">\n      {{ labels.stageView }}\n    </button>\n  </div>\n</header>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-header-main{display:flex;align-items:flex-start;gap:8px;min-width:0}.li-header-back{margin-top:2px}.li-header-text{min-width:0}.li-header-title{margin:0;overflow:hidden;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:20px;font-weight:700;line-height:32px;text-overflow:ellipsis;white-space:nowrap}.li-header-meta{margin:0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-view-switch{display:inline-flex;padding:3px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius-pill, 999px);background:var(--li-surface, #ffffff)}.li-view-option{height:30px;margin:0;padding:0 16px;border:0;border-radius:var(--li-radius-pill, 999px);background:transparent;font-family:inherit;font-size:13px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:pointer;transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-view-option{animation:none!important;transition:none!important}}.li-view-option.active{background:var(--li-primary, #1b4ca1);color:#fff;cursor:default}.li-view-option:hover:not(.active){background:var(--li-primary-soft, #e8eef8)}\n"] }]
        }], propDecorators: { title: [{
                type: Input
            }], questionCount: [{
                type: Input
            }], createdOn: [{
                type: Input
            }], view: [{
                type: Input
            }], showBack: [{
                type: Input
            }], showViewSwitch: [{
                type: Input
            }], labels: [{
                type: Input
            }], back: [{
                type: Output
            }], viewChange: [{
                type: Output
            }] } });

/**
 * The deck's timer setting (screens spec §2.3): a toggle (off: no time limit) and, when on, "− ⏱ 30 sec +" that
 * steps by `step` within min and max. It only emits; the container decides what a change sends.
 */
class LiTimerControlComponent {
    constructor() {
        this.enabled = true;
        this.seconds = 30;
        this.step = 10;
        this.min = 10;
        this.max = 600;
        this.disabled = false;
        this.labels = {
            timer: 'Timer', timerInfo: '', timerUnit: 'sec', timerDecrease: 'Less time', timerIncrease: 'More time',
        };
        this.enabledChange = new EventEmitter();
        this.secondsChange = new EventEmitter();
    }
    get canDecrease() {
        return !this.disabled && this.seconds > this.min;
    }
    get canIncrease() {
        return !this.disabled && this.seconds < this.max;
    }
    toggle() {
        if (!this.disabled) {
            this.enabledChange.emit(!this.enabled);
        }
    }
    /** one step down (−1) or up (+1), kept within min and max */
    change(direction) {
        if (this.disabled) {
            return;
        }
        const next = Math.min(this.max, Math.max(this.min, this.seconds + direction * this.step));
        if (next !== this.seconds) {
            this.secondsChange.emit(next);
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTimerControlComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiTimerControlComponent, isStandalone: false, selector: "sb-uic-li-timer-control", inputs: { enabled: "enabled", seconds: "seconds", step: "step", min: "min", max: "max", disabled: "disabled", labels: "labels" }, outputs: { enabledChange: "enabledChange", secondsChange: "secondsChange" }, ngImport: i0, template: "<div class=\"li-timer\" [class.li-timer--disabled]=\"disabled\">\n  <span class=\"li-timer-label\">{{ labels.timer }}</span>\n  <button type=\"button\" class=\"li-switch\" role=\"switch\" [attr.aria-checked]=\"enabled\" [attr.aria-label]=\"labels.timer\"\n    [class.li-switch--on]=\"enabled\" [disabled]=\"disabled\" (click)=\"toggle()\">\n    <span class=\"li-switch-knob\" aria-hidden=\"true\"></span>\n  </button>\n  <mat-icon *ngIf=\"labels.timerInfo\" class=\"li-timer-info\" [attr.title]=\"labels.timerInfo\"\n    [attr.aria-label]=\"labels.timerInfo\" role=\"img\">info_outline</mat-icon>\n  <span *ngIf=\"enabled\" class=\"li-stepper\">\n    <button type=\"button\" class=\"li-icon-btn li-stepper-btn li-stepper-minus\" [attr.aria-label]=\"labels.timerDecrease\"\n      [disabled]=\"!canDecrease\" (click)=\"change(-1)\">\n      <mat-icon aria-hidden=\"true\">remove</mat-icon>\n    </button>\n    <span class=\"li-stepper-value\" aria-live=\"polite\">\n      <mat-icon aria-hidden=\"true\">timer</mat-icon>\n      <span class=\"li-stepper-seconds\">{{ seconds }}</span> {{ labels.timerUnit }}\n    </span>\n    <button type=\"button\" class=\"li-icon-btn li-stepper-btn li-stepper-plus\" [attr.aria-label]=\"labels.timerIncrease\"\n      [disabled]=\"!canIncrease\" (click)=\"change(1)\">\n      <mat-icon aria-hidden=\"true\">add</mat-icon>\n    </button>\n  </span>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:inline-flex}.li-timer{display:inline-flex;align-items:center;gap:8px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:600;color:var(--li-text, #1f1f1f)}.li-timer.li-timer--disabled{opacity:.6}button.li-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;margin:0;padding:0;border:0;border-radius:10px;background:#b0b7c3;cursor:pointer;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch{animation:none!important;transition:none!important}}button.li-switch .li-switch-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px #0003;transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch .li-switch-knob{animation:none!important;transition:none!important}}button.li-switch.li-switch--on{background:var(--li-primary, #1b4ca1)}button.li-switch.li-switch--on .li-switch-knob{transform:translate(16px)}button.li-switch:disabled{cursor:default;opacity:.55}.li-timer-info{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:help}.li-stepper{display:inline-flex;align-items:center;gap:2px;height:28px;padding:0 2px;border:1px solid var(--li-border, #e0e4ea);border-radius:14px;background:var(--li-surface, #ffffff)}.li-stepper-value{display:inline-flex;align-items:center;gap:4px;min-width:72px;justify-content:center;font-variant-numeric:tabular-nums}.li-stepper-value .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-primary, #1b4ca1)}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTimerControlComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-timer-control', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-timer\" [class.li-timer--disabled]=\"disabled\">\n  <span class=\"li-timer-label\">{{ labels.timer }}</span>\n  <button type=\"button\" class=\"li-switch\" role=\"switch\" [attr.aria-checked]=\"enabled\" [attr.aria-label]=\"labels.timer\"\n    [class.li-switch--on]=\"enabled\" [disabled]=\"disabled\" (click)=\"toggle()\">\n    <span class=\"li-switch-knob\" aria-hidden=\"true\"></span>\n  </button>\n  <mat-icon *ngIf=\"labels.timerInfo\" class=\"li-timer-info\" [attr.title]=\"labels.timerInfo\"\n    [attr.aria-label]=\"labels.timerInfo\" role=\"img\">info_outline</mat-icon>\n  <span *ngIf=\"enabled\" class=\"li-stepper\">\n    <button type=\"button\" class=\"li-icon-btn li-stepper-btn li-stepper-minus\" [attr.aria-label]=\"labels.timerDecrease\"\n      [disabled]=\"!canDecrease\" (click)=\"change(-1)\">\n      <mat-icon aria-hidden=\"true\">remove</mat-icon>\n    </button>\n    <span class=\"li-stepper-value\" aria-live=\"polite\">\n      <mat-icon aria-hidden=\"true\">timer</mat-icon>\n      <span class=\"li-stepper-seconds\">{{ seconds }}</span> {{ labels.timerUnit }}\n    </span>\n    <button type=\"button\" class=\"li-icon-btn li-stepper-btn li-stepper-plus\" [attr.aria-label]=\"labels.timerIncrease\"\n      [disabled]=\"!canIncrease\" (click)=\"change(1)\">\n      <mat-icon aria-hidden=\"true\">add</mat-icon>\n    </button>\n  </span>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:inline-flex}.li-timer{display:inline-flex;align-items:center;gap:8px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:600;color:var(--li-text, #1f1f1f)}.li-timer.li-timer--disabled{opacity:.6}button.li-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;margin:0;padding:0;border:0;border-radius:10px;background:#b0b7c3;cursor:pointer;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch{animation:none!important;transition:none!important}}button.li-switch .li-switch-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px #0003;transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch .li-switch-knob{animation:none!important;transition:none!important}}button.li-switch.li-switch--on{background:var(--li-primary, #1b4ca1)}button.li-switch.li-switch--on .li-switch-knob{transform:translate(16px)}button.li-switch:disabled{cursor:default;opacity:.55}.li-timer-info{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:help}.li-stepper{display:inline-flex;align-items:center;gap:2px;height:28px;padding:0 2px;border:1px solid var(--li-border, #e0e4ea);border-radius:14px;background:var(--li-surface, #ffffff)}.li-stepper-value{display:inline-flex;align-items:center;gap:4px;min-width:72px;justify-content:center;font-variant-numeric:tabular-nums}.li-stepper-value .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-primary, #1b4ca1)}\n"] }]
        }], propDecorators: { enabled: [{
                type: Input
            }], seconds: [{
                type: Input
            }], step: [{
                type: Input
            }], min: [{
                type: Input
            }], max: [{
                type: Input
            }], disabled: [{
                type: Input
            }], labels: [{
                type: Input
            }], enabledChange: [{
                type: Output
            }], secondsChange: [{
                type: Output
            }] } });

/**
 * One question (screens spec §3.3): the Q badge, a meta line ("Single choice · 34 answered · 30s timer"), a slot on
 * the right for the countdown ([liCardAside]), the question's rich text (sanitized) and, below it, the projected
 * results or answer area. The text fades in when the question changes.
 */
class LiQuestionCardComponent {
    constructor() {
        this.question = null;
        this.mode = 'present';
        /** 0-based; the question's own index when null */
        this.index = null;
        this.meta = '';
        /** projector sizes (stage) */
        this.large = false;
    }
    get badge() {
        const index = this.index !== null ? this.index : this.question ? this.question.index : null;
        return index !== null && index >= 0 ? `Q${index + 1}` : 'Q';
    }
    /** a list of one, keyed by the question, so the text is re-created (and fades in) when the question changes */
    get shown() {
        return this.question ? [this.question] : [];
    }
    trackByQuestion(_index, question) {
        return `${question.index}|${question.questionId}`;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQuestionCardComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiQuestionCardComponent, isStandalone: false, selector: "sb-uic-li-question-card", inputs: { question: "question", mode: "mode", index: "index", meta: "meta", large: "large" }, ngImport: i0, template: "<article class=\"li-qcard\" [class.li-qcard--large]=\"large\" [ngClass]=\"'li-qcard--' + mode\">\n  <header class=\"li-qcard-head\">\n    <span class=\"li-qbadge li-qbadge--filled\">{{ badge }}</span>\n    <span class=\"li-qcard-meta\">{{ meta }}</span>\n    <span class=\"li-qcard-aside\"><ng-content select=\"[liCardAside]\"></ng-content></span>\n  </header>\n  <div *ngFor=\"let item of shown; trackBy: trackByQuestion\" class=\"li-qcard-text\" [innerHTML]=\"item.text\"></div>\n  <div class=\"li-qcard-body\">\n    <ng-content></ng-content>\n  </div>\n</article>\n", styles: [":host{display:block}.li-qcard{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:18px 20px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-qcard-head{display:flex;align-items:center;gap:10px;min-height:28px}.li-qbadge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:24px;padding:0 6px;border:1px solid var(--li-primary, #1b4ca1);border-radius:6px;background:var(--li-surface, #ffffff);font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qbadge{animation:none!important;transition:none!important}}.li-qbadge.li-qbadge--filled{background:var(--li-primary, #1b4ca1);color:#fff}.li-qcard-meta{flex:1 1 auto;min-width:0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qcard-aside{display:inline-flex;flex:0 0 auto;align-items:center;gap:8px}.li-qcard-text{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:700;line-height:30px;overflow-wrap:anywhere}.li-qcard-text ::ng-deep p{margin:0}.li-qcard-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-qcard-text{animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qcard-text{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qcard--large{padding:28px 32px}.li-qcard--large .li-qcard-text{font-size:40px;line-height:50px;overflow-wrap:anywhere}.li-qcard--large .li-qcard-text ::ng-deep p{margin:0}.li-qcard--large .li-qcard-text ::ng-deep img{max-width:100%;max-height:400px;object-fit:contain}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiQuestionCardComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-question-card', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<article class=\"li-qcard\" [class.li-qcard--large]=\"large\" [ngClass]=\"'li-qcard--' + mode\">\n  <header class=\"li-qcard-head\">\n    <span class=\"li-qbadge li-qbadge--filled\">{{ badge }}</span>\n    <span class=\"li-qcard-meta\">{{ meta }}</span>\n    <span class=\"li-qcard-aside\"><ng-content select=\"[liCardAside]\"></ng-content></span>\n  </header>\n  <div *ngFor=\"let item of shown; trackBy: trackByQuestion\" class=\"li-qcard-text\" [innerHTML]=\"item.text\"></div>\n  <div class=\"li-qcard-body\">\n    <ng-content></ng-content>\n  </div>\n</article>\n", styles: [":host{display:block}.li-qcard{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:18px 20px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-qcard-head{display:flex;align-items:center;gap:10px;min-height:28px}.li-qbadge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:24px;padding:0 6px;border:1px solid var(--li-primary, #1b4ca1);border-radius:6px;background:var(--li-surface, #ffffff);font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-qbadge{animation:none!important;transition:none!important}}.li-qbadge.li-qbadge--filled{background:var(--li-primary, #1b4ca1);color:#fff}.li-qcard-meta{flex:1 1 auto;min-width:0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-qcard-aside{display:inline-flex;flex:0 0 auto;align-items:center;gap:8px}.li-qcard-text{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:700;line-height:30px;overflow-wrap:anywhere}.li-qcard-text ::ng-deep p{margin:0}.li-qcard-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-qcard-text{animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-qcard-text{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-qcard--large{padding:28px 32px}.li-qcard--large .li-qcard-text{font-size:40px;line-height:50px;overflow-wrap:anywhere}.li-qcard--large .li-qcard-text ::ng-deep p{margin:0}.li-qcard--large .li-qcard-text ::ng-deep img{max-width:100%;max-height:400px;object-fit:contain}\n"] }]
        }], propDecorators: { question: [{
                type: Input
            }], mode: [{
                type: Input
            }], index: [{
                type: Input
            }], meta: [{
                type: Input
            }], large: [{
                type: Input
            }] } });

/** true when the browser can animate and the person has not asked for less motion */
function liMotionAllowed() {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function'
        || typeof window.matchMedia !== 'function') {
        return false;
    }
    try {
        return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    catch {
        return false;
    }
}
/**
 * Shows a whole number that counts up (or down) to each new value (screens spec §3.5: the bars' % and count,
 * 400 ms). The first value shows at once; under prefers-reduced-motion every value does. The text is set as text.
 */
class LiCountUpDirective {
    constructor(element, zone) {
        this.element = element;
        this.zone = zone;
        this.liCountUp = 0;
        /** how long a change takes */
        this.liCountUpMs = 400;
        this.shown = null;
        this.frame = null;
    }
    ngOnChanges() {
        const target = Math.round(Number(this.liCountUp) || 0);
        this.cancel();
        if (this.shown === null || this.shown === target || !liMotionAllowed() || this.liCountUpMs <= 0) {
            this.render(target);
            return;
        }
        const from = this.shown;
        const duration = this.liCountUpMs;
        let start = null;
        const step = (time) => {
            if (start === null) {
                start = time;
            }
            const progress = Math.min(1, (time - start) / duration);
            // ease-out, like the bars
            const eased = 1 - Math.pow(1 - progress, 3);
            this.render(Math.round(from + (target - from) * eased));
            this.frame = progress < 1 ? window.requestAnimationFrame(step) : null;
        };
        this.zone.runOutsideAngular(() => {
            this.frame = window.requestAnimationFrame(step);
        });
    }
    ngOnDestroy() {
        this.cancel();
    }
    render(value) {
        this.shown = value;
        this.element.nativeElement.textContent = String(value);
    }
    cancel() {
        if (this.frame !== null) {
            window.cancelAnimationFrame(this.frame);
            this.frame = null;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCountUpDirective, deps: [{ token: i0.ElementRef }, { token: i0.NgZone }], target: i0.ɵɵFactoryTarget.Directive }); }
    static { this.ɵdir = i0.ɵɵngDeclareDirective({ minVersion: "14.0.0", version: "20.3.35", type: LiCountUpDirective, isStandalone: false, selector: "[liCountUp]", inputs: { liCountUp: "liCountUp", liCountUpMs: "liCountUpMs" }, usesOnChanges: true, ngImport: i0 }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCountUpDirective, decorators: [{
            type: Directive,
            args: [{
                    selector: '[liCountUp]',
                    standalone: false,
                }]
        }], ctorParameters: () => [{ type: i0.ElementRef }, { type: i0.NgZone }], propDecorators: { liCountUp: [{
                type: Input
            }], liCountUpMs: [{
                type: Input
            }] } });

/** the whole percentage of total, 0 without a total */
function liPercent(count, total) {
    return total > 0 ? Math.min(100, Math.round(count / total * 100)) : 0;
}
/**
 * The bars' rows: percentages of the total (respondents; the sum of the counts without one), the leading option(s)
 * on a live chart, green / grey after reveal, purple / green on a report.
 */
function liBarRows(options, counts, total, correctIds, revealed, variant, highlightId = null) {
    const values = options.map((_option, index) => Math.max(0, Number(counts[index]) || 0));
    const sum = values.reduce((acc, value) => acc + value, 0);
    const base = typeof total === 'number' && total > 0 ? Math.max(total, ...values) : sum;
    const max = Math.max(0, ...values);
    const showCorrect = variant === 'report' ? correctIds.length > 0 : revealed;
    return options.map((option, index) => {
        const correct = correctIds.indexOf(option.id) >= 0;
        let tone;
        if (variant === 'report') {
            tone = correct ? 'correct' : 'report';
        }
        else if (showCorrect) {
            tone = correct ? 'correct' : 'muted';
        }
        else if (!max) {
            tone = 'empty';
        }
        else {
            tone = values[index] === max ? 'leader' : 'other';
        }
        return {
            id: option.id,
            text: option.text,
            imageUrl: option.imageUrl || null,
            count: values[index],
            percent: liPercent(values[index], base),
            tone,
            correct: showCorrect && correct,
            mine: !!highlightId && highlightId === option.id,
        };
    });
}
let liOptionBarsSeq = 0;
/**
 * One bar per option (screens spec §3.3, §3.5): label, "41% (14)", and a bar that eases to its new width. Live: the
 * leader dark blue, the rest light blue; after reveal the correct option green, the others grey. Report: purple,
 * the correct option green with ✓. More than six options scroll.
 */
class LiOptionBarsComponent {
    constructor() {
        this.options = [];
        /** lined up with options */
        this.counts = [];
        /** respondents; percentages are of this */
        this.total = null;
        this.correctIds = [];
        this.revealed = false;
        this.variant = 'live';
        /** the viewer's own choice */
        this.highlightId = null;
        /** read out for the correct option */
        this.correctLabel = 'Correct answer';
        /** an image-only option's alt; {n} is its number */
        this.optionImageLabel = 'Option {n}';
        this.rows = [];
        /** prefixes the label ids the bars' progressbars are named by */
        this.uid = `li-bars-${++liOptionBarsSeq}`;
    }
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text, index) {
        return liOptionImageAlt(text, index, this.optionImageLabel);
    }
    ngOnChanges() {
        this.rows = liBarRows(this.options || [], this.counts || [], this.total, this.correctIds || [], this.revealed, this.variant, this.highlightId);
    }
    trackById(_index, row) {
        return row.id;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiOptionBarsComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiOptionBarsComponent, isStandalone: false, selector: "sb-uic-li-option-bars", inputs: { options: "options", counts: "counts", total: "total", correctIds: "correctIds", revealed: "revealed", variant: "variant", highlightId: "highlightId", correctLabel: "correctLabel", optionImageLabel: "optionImageLabel" }, usesOnChanges: true, ngImport: i0, template: "<ul class=\"li-bars\" [ngClass]=\"'li-bars--' + variant\" [class.li-bars--scroll]=\"rows.length > 6\">\n  <li *ngFor=\"let row of rows; let i = index; trackBy: trackById\" class=\"li-bar\" [ngClass]=\"'li-bar--' + row.tone\"\n    [class.li-bar--mine]=\"row.mine\" [attr.data-option-id]=\"row.id\">\n    <div class=\"li-bar-head\">\n      <span class=\"li-bar-label\" [id]=\"uid + '-' + row.id\">\n        <span *ngIf=\"row.correct\" class=\"li-bar-check\" aria-hidden=\"true\">\u2713</span>\n        <span class=\"li-bar-text\" [innerHTML]=\"row.text\"></span>\n        <img *ngIf=\"row.imageUrl\" class=\"li-option-img\" [src]=\"row.imageUrl\" [alt]=\"imageAlt(row.text, i)\" loading=\"lazy\" />\n        <span *ngIf=\"row.correct\" class=\"li-sr-only\">({{ correctLabel }})</span>\n      </span>\n      <span *ngIf=\"variant === 'live'\" class=\"li-bar-value\"><span [liCountUp]=\"row.percent\"></span>% (<span\n          [liCountUp]=\"row.count\"></span>)</span>\n      <span *ngIf=\"variant === 'report'\" class=\"li-bar-value li-bar-count\"><span [liCountUp]=\"row.count\"></span></span>\n    </div>\n    <div class=\"li-bar-track\" role=\"progressbar\" aria-valuemin=\"0\" aria-valuemax=\"100\" [attr.aria-valuenow]=\"row.percent\"\n      [attr.aria-labelledby]=\"uid + '-' + row.id\">\n      <div class=\"li-bar-fill\" [style.width.%]=\"row.percent\">\n        <span *ngIf=\"variant === 'report' && row.percent >= 12\" class=\"li-bar-fill-percent\">{{ row.percent }}%</span>\n      </div>\n      <span *ngIf=\"variant === 'report' && row.percent < 12\" class=\"li-bar-fill-percent li-bar-fill-percent--out\"\n        [style.left]=\"'calc(' + row.percent + '% + 6px)'\">{{ row.percent }}%</span>\n    </div>\n  </li>\n</ul>\n", styles: [":host{display:block}.li-bars{display:flex;flex-direction:column;gap:14px;margin:0;padding:0;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-bars.li-bars--scroll{max-height:420px;padding-right:4px;overflow-y:auto}.li-bar-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:6px;font-size:14px;line-height:20px}.li-bar-label{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:6px;min-width:0}.li-bar-text{overflow-wrap:anywhere}.li-bar-text ::ng-deep p{margin:0}.li-bar-text ::ng-deep img{max-width:100%;max-height:120px;object-fit:contain}.li-bar-check{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-bar-value{flex:0 0 auto;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}.li-bar-track{position:relative;height:14px;overflow:hidden;border-radius:var(--li-radius-pill, 999px);background:var(--li-bar-track, #e1e1e1)}.li-bar-fill{box-sizing:border-box;display:flex;align-items:center;justify-content:flex-end;height:100%;min-width:0;border-radius:var(--li-radius-pill, 999px);background:var(--li-bar-other, #7fa8f8);transition:width var(--li-motion-slow, .4s) ease-out,background-color var(--li-motion-fast, .2s) ease-out}@media(prefers-reduced-motion:reduce){.li-bar-fill{animation:none!important;transition:none!important}}.li-bar--leader .li-bar-fill{background:var(--li-bar-leader, #1b4ca1)}.li-bar--correct .li-bar-fill{background:var(--li-correct, #1e8a2e);transition-duration:var(--li-motion-slow, .4s),var(--li-motion-medium, .3s)}.li-bar--muted .li-bar-fill{background:var(--li-muted-bar, #b8b8b8);transition-duration:var(--li-motion-slow, .4s),var(--li-motion-medium, .3s)}.li-bar--mine .li-bar-label{font-weight:700}.li-bars--report .li-bar-track{height:22px}.li-bars--report .li-bar--report .li-bar-fill{background:linear-gradient(90deg,var(--li-report, #7b61ff),var(--li-report-end, #5b45d6))}.li-bars--report .li-bar--correct .li-bar-fill{background:linear-gradient(90deg,var(--li-correct-start, #00a651),var(--li-correct-end, #00b884))}.li-bars--report .li-bar--correct .li-bar-label{color:var(--li-correct, #1e8a2e)}.li-bar-fill-percent{padding:0 8px;font-size:11px;font-weight:700;color:#fff}.li-bar-fill-percent.li-bar-fill-percent--out{position:absolute;top:50%;transform:translateY(-50%);color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0)}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;flex-basis:100%}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: LiCountUpDirective, selector: "[liCountUp]", inputs: ["liCountUp", "liCountUpMs"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiOptionBarsComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-option-bars', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<ul class=\"li-bars\" [ngClass]=\"'li-bars--' + variant\" [class.li-bars--scroll]=\"rows.length > 6\">\n  <li *ngFor=\"let row of rows; let i = index; trackBy: trackById\" class=\"li-bar\" [ngClass]=\"'li-bar--' + row.tone\"\n    [class.li-bar--mine]=\"row.mine\" [attr.data-option-id]=\"row.id\">\n    <div class=\"li-bar-head\">\n      <span class=\"li-bar-label\" [id]=\"uid + '-' + row.id\">\n        <span *ngIf=\"row.correct\" class=\"li-bar-check\" aria-hidden=\"true\">\u2713</span>\n        <span class=\"li-bar-text\" [innerHTML]=\"row.text\"></span>\n        <img *ngIf=\"row.imageUrl\" class=\"li-option-img\" [src]=\"row.imageUrl\" [alt]=\"imageAlt(row.text, i)\" loading=\"lazy\" />\n        <span *ngIf=\"row.correct\" class=\"li-sr-only\">({{ correctLabel }})</span>\n      </span>\n      <span *ngIf=\"variant === 'live'\" class=\"li-bar-value\"><span [liCountUp]=\"row.percent\"></span>% (<span\n          [liCountUp]=\"row.count\"></span>)</span>\n      <span *ngIf=\"variant === 'report'\" class=\"li-bar-value li-bar-count\"><span [liCountUp]=\"row.count\"></span></span>\n    </div>\n    <div class=\"li-bar-track\" role=\"progressbar\" aria-valuemin=\"0\" aria-valuemax=\"100\" [attr.aria-valuenow]=\"row.percent\"\n      [attr.aria-labelledby]=\"uid + '-' + row.id\">\n      <div class=\"li-bar-fill\" [style.width.%]=\"row.percent\">\n        <span *ngIf=\"variant === 'report' && row.percent >= 12\" class=\"li-bar-fill-percent\">{{ row.percent }}%</span>\n      </div>\n      <span *ngIf=\"variant === 'report' && row.percent < 12\" class=\"li-bar-fill-percent li-bar-fill-percent--out\"\n        [style.left]=\"'calc(' + row.percent + '% + 6px)'\">{{ row.percent }}%</span>\n    </div>\n  </li>\n</ul>\n", styles: [":host{display:block}.li-bars{display:flex;flex-direction:column;gap:14px;margin:0;padding:0;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-bars.li-bars--scroll{max-height:420px;padding-right:4px;overflow-y:auto}.li-bar-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:6px;font-size:14px;line-height:20px}.li-bar-label{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:6px;min-width:0}.li-bar-text{overflow-wrap:anywhere}.li-bar-text ::ng-deep p{margin:0}.li-bar-text ::ng-deep img{max-width:100%;max-height:120px;object-fit:contain}.li-bar-check{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-bar-value{flex:0 0 auto;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}.li-bar-track{position:relative;height:14px;overflow:hidden;border-radius:var(--li-radius-pill, 999px);background:var(--li-bar-track, #e1e1e1)}.li-bar-fill{box-sizing:border-box;display:flex;align-items:center;justify-content:flex-end;height:100%;min-width:0;border-radius:var(--li-radius-pill, 999px);background:var(--li-bar-other, #7fa8f8);transition:width var(--li-motion-slow, .4s) ease-out,background-color var(--li-motion-fast, .2s) ease-out}@media(prefers-reduced-motion:reduce){.li-bar-fill{animation:none!important;transition:none!important}}.li-bar--leader .li-bar-fill{background:var(--li-bar-leader, #1b4ca1)}.li-bar--correct .li-bar-fill{background:var(--li-correct, #1e8a2e);transition-duration:var(--li-motion-slow, .4s),var(--li-motion-medium, .3s)}.li-bar--muted .li-bar-fill{background:var(--li-muted-bar, #b8b8b8);transition-duration:var(--li-motion-slow, .4s),var(--li-motion-medium, .3s)}.li-bar--mine .li-bar-label{font-weight:700}.li-bars--report .li-bar-track{height:22px}.li-bars--report .li-bar--report .li-bar-fill{background:linear-gradient(90deg,var(--li-report, #7b61ff),var(--li-report-end, #5b45d6))}.li-bars--report .li-bar--correct .li-bar-fill{background:linear-gradient(90deg,var(--li-correct-start, #00a651),var(--li-correct-end, #00b884))}.li-bars--report .li-bar--correct .li-bar-label{color:var(--li-correct, #1e8a2e)}.li-bar-fill-percent{padding:0 8px;font-size:11px;font-weight:700;color:#fff}.li-bar-fill-percent.li-bar-fill-percent--out{position:absolute;top:50%;transform:translateY(-50%);color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0)}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;flex-basis:100%}\n"] }]
        }], propDecorators: { options: [{
                type: Input
            }], counts: [{
                type: Input
            }], total: [{
                type: Input
            }], correctIds: [{
                type: Input
            }], revealed: [{
                type: Input
            }], variant: [{
                type: Input
            }], highlightId: [{
                type: Input
            }], correctLabel: [{
                type: Input
            }], optionImageLabel: [{
                type: Input
            }] } });

/** How many word colours the palette has (word-1 … word-10 in the play tokens) */
const LI_WORD_COLOURS = 10;
/** A random-looking colour from the word itself: where a word starts looking for its colour */
function liWordColour(word) {
    let hash = 0;
    for (let i = 0; i < word.length; i += 1) {
        hash = (Math.imul(hash, 31) + word.charCodeAt(i)) >>> 0;
    }
    return hash % LI_WORD_COLOURS;
}
/**
 * Gives each shown word that has none yet a colour: its own (liWordColour), or, when a shown word already has
 * that one, the next colour no shown word has. Colours repeat only past LI_WORD_COLOURS words. A word keeps its
 * colour for as long as `colours` lives, so it does not change as answers arrive.
 */
function liAssignWordColours(shown, colours) {
    const used = new Set();
    shown.forEach(word => colours.has(word) && used.add(colours.get(word)));
    shown.forEach(word => {
        if (colours.has(word)) {
            return;
        }
        const start = liWordColour(word);
        let colour = start;
        for (let step = 0; step < LI_WORD_COLOURS && used.size < LI_WORD_COLOURS; step += 1) {
            colour = (start + step) % LI_WORD_COLOURS;
            if (!used.has(colour)) {
                break;
            }
        }
        colours.set(word, colour);
        used.add(colour);
    });
}
/**
 * The word-cloud layout (screens spec §3.5), with no library: the top `max` words by count, sized
 * min + (max − min) · log(count) / log(maxCount), placed heaviest in the middle and alternating outwards, so the
 * layout follows the counts alone and does not jump.
 */
function liWordCloudLayout(words, max = 30, minSize = 14, maxSize = 44, colours = new Map()) {
    const merged = new Map();
    (words || []).forEach(([word, count]) => {
        const text = String(word || '').trim();
        const value = Number(count);
        if (text && isFinite(value) && value > 0) {
            merged.set(text, (merged.get(text) || 0) + value);
        }
    });
    const sorted = Array.from(merged.entries())
        .sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .slice(0, Math.max(0, max));
    if (!sorted.length) {
        return [];
    }
    const maxCount = sorted[0][1];
    // heaviest first, so the most-given answers get their own colour
    liAssignWordColours(sorted.map(([word]) => word), colours);
    const sized = sorted.map(([word, count]) => ({
        word,
        count,
        size: Math.round(maxCount > 1 ? minSize + (maxSize - minSize) * Math.log(count) / Math.log(maxCount) : maxSize),
        colour: colours.get(word),
    }));
    // centre-out: the heaviest in the middle, then one after it, one before it, …
    const laid = [];
    sized.forEach((item, index) => index % 2 === 0 ? laid.push(item) : laid.unshift(item));
    return laid;
}
/**
 * Words sized by count (screens spec §3.3, §3.5). New words fade and scale in; changed sizes ease. Words are shown
 * as text (Devanagari through the font fallback), never upper-cased.
 */
class LiWordCloudComponent {
    constructor() {
        this.words = null;
        this.max = 30;
        /** px */
        this.minSize = 14;
        this.maxSize = 44;
        /** shown when there are no words yet */
        this.emptyLabel = null;
        this.cloud = [];
        /** word → colour, kept while this cloud is shown so a word does not change colour as answers arrive */
        this.colours = new Map();
    }
    ngOnChanges() {
        this.cloud = liWordCloudLayout(this.words, this.max, this.minSize, this.maxSize, this.colours);
    }
    trackByWord(_index, item) {
        return item.word;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiWordCloudComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiWordCloudComponent, isStandalone: false, selector: "sb-uic-li-word-cloud", inputs: { words: "words", max: "max", minSize: "minSize", maxSize: "maxSize", emptyLabel: "emptyLabel" }, usesOnChanges: true, ngImport: i0, template: "<ul *ngIf=\"cloud.length; else empty\" class=\"li-cloud\">\n  <li *ngFor=\"let item of cloud; trackBy: trackByWord\" class=\"li-cloud-word\" [ngClass]=\"'li-cloud-word--c' + item.colour\"\n    [style.font-size.px]=\"item.size\" [attr.data-word]=\"item.word\" [attr.data-count]=\"item.count\"\n    [attr.title]=\"item.word + ' (' + item.count + ')'\">{{ item.word }}</li>\n</ul>\n<ng-template #empty>\n  <p *ngIf=\"emptyLabel\" class=\"li-cloud-empty\">{{ emptyLabel }}</p>\n</ng-template>\n", styles: [":host{display:block}.li-cloud{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 18px;min-height:160px;margin:0;padding:12px 8px;list-style:none;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif)}.li-cloud-word{font-weight:700;line-height:1.15;text-transform:none;white-space:nowrap;transition:font-size var(--li-motion-medium, .3s) ease-out;animation:li-word-in .25s ease-out both}@media(prefers-reduced-motion:reduce){.li-cloud-word{animation:none!important;transition:none!important}}.li-cloud-word.li-cloud-word--c0{color:var(--li-word-1, #1b4ca1)}.li-cloud-word.li-cloud-word--c1{color:var(--li-word-2, #dd892b)}.li-cloud-word.li-cloud-word--c2{color:var(--li-word-3, #1d8923)}.li-cloud-word.li-cloud-word--c3{color:var(--li-word-4, #cb30e0)}.li-cloud-word.li-cloud-word--c4{color:var(--li-word-5, #d13924)}.li-cloud-word.li-cloud-word--c5{color:var(--li-word-6, #0088ff)}.li-cloud-word.li-cloud-word--c6{color:var(--li-word-7, #ad6b21)}.li-cloud-word.li-cloud-word--c7{color:var(--li-word-8, #6155f5)}.li-cloud-word.li-cloud-word--c8{color:var(--li-word-9, #ff2d55)}.li-cloud-word.li-cloud-word--c9{color:var(--li-word-10, #1b2133)}@keyframes li-word-in{0%{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}.li-cloud-empty{margin:32px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiWordCloudComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-word-cloud', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<ul *ngIf=\"cloud.length; else empty\" class=\"li-cloud\">\n  <li *ngFor=\"let item of cloud; trackBy: trackByWord\" class=\"li-cloud-word\" [ngClass]=\"'li-cloud-word--c' + item.colour\"\n    [style.font-size.px]=\"item.size\" [attr.data-word]=\"item.word\" [attr.data-count]=\"item.count\"\n    [attr.title]=\"item.word + ' (' + item.count + ')'\">{{ item.word }}</li>\n</ul>\n<ng-template #empty>\n  <p *ngIf=\"emptyLabel\" class=\"li-cloud-empty\">{{ emptyLabel }}</p>\n</ng-template>\n", styles: [":host{display:block}.li-cloud{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 18px;min-height:160px;margin:0;padding:12px 8px;list-style:none;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif)}.li-cloud-word{font-weight:700;line-height:1.15;text-transform:none;white-space:nowrap;transition:font-size var(--li-motion-medium, .3s) ease-out;animation:li-word-in .25s ease-out both}@media(prefers-reduced-motion:reduce){.li-cloud-word{animation:none!important;transition:none!important}}.li-cloud-word.li-cloud-word--c0{color:var(--li-word-1, #1b4ca1)}.li-cloud-word.li-cloud-word--c1{color:var(--li-word-2, #dd892b)}.li-cloud-word.li-cloud-word--c2{color:var(--li-word-3, #1d8923)}.li-cloud-word.li-cloud-word--c3{color:var(--li-word-4, #cb30e0)}.li-cloud-word.li-cloud-word--c4{color:var(--li-word-5, #d13924)}.li-cloud-word.li-cloud-word--c5{color:var(--li-word-6, #0088ff)}.li-cloud-word.li-cloud-word--c6{color:var(--li-word-7, #ad6b21)}.li-cloud-word.li-cloud-word--c7{color:var(--li-word-8, #6155f5)}.li-cloud-word.li-cloud-word--c8{color:var(--li-word-9, #ff2d55)}.li-cloud-word.li-cloud-word--c9{color:var(--li-word-10, #1b2133)}@keyframes li-word-in{0%{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}.li-cloud-empty{margin:32px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}\n"] }]
        }], propDecorators: { words: [{
                type: Input
            }], max: [{
                type: Input
            }], minSize: [{
                type: Input
            }], maxSize: [{
                type: Input
            }], emptyLabel: [{
                type: Input
            }] } });

/**
 * Open-ended answers as cards (screens spec §3.3): the text, and the name and time when names are shown. Newest
 * first; a new card slides in. Every field is shown as text, never as HTML (runtime spec §6.8).
 */
class LiTextAnswersComponent {
    constructor() {
        /** newest first */
        this.items = null;
        /** false on the stage and in reports: no names (R3) */
        this.showNames = true;
        /** 1 to 3 */
        this.columns = 2;
        this.emptyLabel = null;
        /** in place of the name when names are hidden, e.g. "Anonymous"; nothing when null */
        this.anonymousLabel = null;
        /** at most this many cards until View more; every card when null */
        this.limit = null;
        this.viewMoreLabel = null;
        this.viewLessLabel = null;
        this.cards = [];
        /** View more was pressed */
        this.expanded = false;
    }
    /** the limit as a whole number, or null for none */
    get max() {
        const limit = Math.floor(Number(this.limit));
        return this.limit !== null && this.limit !== undefined && isFinite(limit) && limit > 0 ? limit : null;
    }
    /** more cards than the limit */
    get hasMore() {
        const max = this.max;
        return max !== null && this.cards.length > max;
    }
    get shown() {
        return this.hasMore && !this.expanded ? this.cards.slice(0, this.max) : this.cards;
    }
    toggleMore() {
        this.expanded = !this.expanded;
    }
    get columnCount() {
        return Math.min(3, Math.max(1, Math.floor(Number(this.columns) || 1)));
    }
    ngOnChanges() {
        const items = this.items || [];
        this.cards = items.map((item, index) => ({ ...item, key: `${items.length - index}|${item.text}` }));
    }
    who(card) {
        if (this.showNames) {
            return card.name || this.anonymousLabel;
        }
        return this.anonymousLabel;
    }
    trackByKey(_index, card) {
        return card.key;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTextAnswersComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiTextAnswersComponent, isStandalone: false, selector: "sb-uic-li-text-answers", inputs: { items: "items", showNames: "showNames", columns: "columns", emptyLabel: "emptyLabel", anonymousLabel: "anonymousLabel", limit: "limit", viewMoreLabel: "viewMoreLabel", viewLessLabel: "viewLessLabel" }, usesOnChanges: true, ngImport: i0, template: "<ul *ngIf=\"cards.length; else empty\" class=\"li-answers\" [style.grid-template-columns]=\"'repeat(' + columnCount + ', minmax(0, 1fr))'\">\n  <li *ngFor=\"let card of shown; trackBy: trackByKey\" class=\"li-answer\">\n    <p class=\"li-answer-text\">{{ card.text }}</p>\n    <p *ngIf=\"who(card) || card.at\" class=\"li-answer-meta\">\n      <span *ngIf=\"who(card) as name\" class=\"li-answer-name\">{{ name }}</span>\n      <span *ngIf=\"who(card) && card.at\" aria-hidden=\"true\"> \u00B7 </span>\n      <span *ngIf=\"card.at\" class=\"li-answer-time\">{{ card.at }}</span>\n    </p>\n  </li>\n</ul>\n<button *ngIf=\"hasMore && (expanded ? viewLessLabel : viewMoreLabel)\" type=\"button\" class=\"li-answers-more\"\n  [attr.aria-expanded]=\"expanded\" (click)=\"toggleMore()\">\n  <span>{{ expanded ? viewLessLabel : viewMoreLabel }}</span>\n  <span class=\"li-answers-more-icon\" aria-hidden=\"true\">{{ expanded ? '\u25B4' : '\u25BE' }}</span>\n</button>\n<ng-template #empty>\n  <p *ngIf=\"emptyLabel\" class=\"li-answers-empty\">{{ emptyLabel }}</p>\n</ng-template>\n", styles: [":host{display:block}.li-answers{display:grid;gap:12px;max-height:420px;margin:0;padding:0;overflow-y:auto;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}@media(max-width:600px){.li-answers{grid-template-columns:minmax(0,1fr)!important}}.li-answer{box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-height:72px;padding:12px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-answer{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-answer-text{margin:0;font-size:14px;line-height:20px;color:var(--li-text, #1f1f1f);overflow-wrap:anywhere;white-space:pre-line}.li-answer-meta{margin:0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-name{font-weight:600}.li-answers-empty{margin:32px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answers-more{display:inline-flex;align-items:center;gap:4px;margin:12px 0 0;padding:0;border:0;background:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;color:var(--li-report, #7b61ff);cursor:pointer}.li-answers-more:hover{text-decoration:underline}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiTextAnswersComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-text-answers', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<ul *ngIf=\"cards.length; else empty\" class=\"li-answers\" [style.grid-template-columns]=\"'repeat(' + columnCount + ', minmax(0, 1fr))'\">\n  <li *ngFor=\"let card of shown; trackBy: trackByKey\" class=\"li-answer\">\n    <p class=\"li-answer-text\">{{ card.text }}</p>\n    <p *ngIf=\"who(card) || card.at\" class=\"li-answer-meta\">\n      <span *ngIf=\"who(card) as name\" class=\"li-answer-name\">{{ name }}</span>\n      <span *ngIf=\"who(card) && card.at\" aria-hidden=\"true\"> \u00B7 </span>\n      <span *ngIf=\"card.at\" class=\"li-answer-time\">{{ card.at }}</span>\n    </p>\n  </li>\n</ul>\n<button *ngIf=\"hasMore && (expanded ? viewLessLabel : viewMoreLabel)\" type=\"button\" class=\"li-answers-more\"\n  [attr.aria-expanded]=\"expanded\" (click)=\"toggleMore()\">\n  <span>{{ expanded ? viewLessLabel : viewMoreLabel }}</span>\n  <span class=\"li-answers-more-icon\" aria-hidden=\"true\">{{ expanded ? '\u25B4' : '\u25BE' }}</span>\n</button>\n<ng-template #empty>\n  <p *ngIf=\"emptyLabel\" class=\"li-answers-empty\">{{ emptyLabel }}</p>\n</ng-template>\n", styles: [":host{display:block}.li-answers{display:grid;gap:12px;max-height:420px;margin:0;padding:0;overflow-y:auto;list-style:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}@media(max-width:600px){.li-answers{grid-template-columns:minmax(0,1fr)!important}}.li-answer{box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-height:72px;padding:12px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-answer{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-answer-text{margin:0;font-size:14px;line-height:20px;color:var(--li-text, #1f1f1f);overflow-wrap:anywhere;white-space:pre-line}.li-answer-meta{margin:0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-name{font-weight:600}.li-answers-empty{margin:32px 0;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answers-more{display:inline-flex;align-items:center;gap:4px;margin:12px 0 0;padding:0;border:0;background:none;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;color:var(--li-report, #7b61ff);cursor:pointer}.li-answers-more:hover{text-decoration:underline}\n"] }]
        }], propDecorators: { items: [{
                type: Input
            }], showNames: [{
                type: Input
            }], columns: [{
                type: Input
            }], emptyLabel: [{
                type: Input
            }], anonymousLabel: [{
                type: Input
            }], limit: [{
                type: Input
            }], viewMoreLabel: [{
                type: Input
            }], viewLessLabel: [{
                type: Input
            }] } });

/**
 * The results visual for a question's type (screens spec §3.3): option bars for single / multiple choice, the word
 * cloud, or the open-ended answer cards.
 */
class LiResultsComponent {
    constructor() {
        this.question = null;
        this.results = null;
        /** respondents; the bars' percentages are of this (results.total without it) */
        this.total = null;
        this.revealed = false;
        /** the answer key to colour once revealed (live) or always (report); the question's own when null */
        this.correctIds = null;
        this.variant = 'live';
        /** open-ended answers, newest first */
        this.textItems = null;
        this.showNames = true;
        this.columns = 2;
        this.highlightId = null;
        this.emptyLabel = null;
        this.anonymousLabel = null;
        /** open-ended: cards shown before View more; all when null */
        this.textLimit = null;
        this.viewMoreLabel = null;
        this.viewLessLabel = null;
        this.correctLabel = 'Correct answer';
    }
    get kind() {
        switch (this.question ? this.question.type : null) {
            case 'SINGLE':
            case 'MULTI':
                return 'bars';
            case 'WORD_CLOUD':
                return 'cloud';
            case 'TEXT':
                return 'text';
            default:
                return null;
        }
    }
    get counts() {
        return this.question ? liOptionCounts(this.question.options, this.results ? this.results.counts : null) : [];
    }
    get barTotal() {
        if (typeof this.total === 'number') {
            return this.total;
        }
        return this.results && typeof this.results.total === 'number' ? this.results.total : null;
    }
    get key() {
        return this.correctIds || (this.question ? this.question.correctIds : []);
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiResultsComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiResultsComponent, isStandalone: false, selector: "sb-uic-li-results", inputs: { question: "question", results: "results", total: "total", revealed: "revealed", correctIds: "correctIds", variant: "variant", textItems: "textItems", showNames: "showNames", columns: "columns", highlightId: "highlightId", emptyLabel: "emptyLabel", anonymousLabel: "anonymousLabel", textLimit: "textLimit", viewMoreLabel: "viewMoreLabel", viewLessLabel: "viewLessLabel", correctLabel: "correctLabel" }, ngImport: i0, template: "<ng-container [ngSwitch]=\"kind\">\n  <sb-uic-li-option-bars *ngSwitchCase=\"'bars'\" [options]=\"question!.options\" [counts]=\"counts\" [total]=\"barTotal\"\n    [correctIds]=\"key\" [revealed]=\"revealed\" [variant]=\"variant\" [highlightId]=\"highlightId\" [correctLabel]=\"correctLabel\">\n  </sb-uic-li-option-bars>\n  <sb-uic-li-word-cloud *ngSwitchCase=\"'cloud'\" [words]=\"results?.words || null\" [emptyLabel]=\"emptyLabel\">\n  </sb-uic-li-word-cloud>\n  <sb-uic-li-text-answers *ngSwitchCase=\"'text'\" [items]=\"textItems\" [showNames]=\"showNames\" [columns]=\"columns\"\n    [emptyLabel]=\"emptyLabel\" [anonymousLabel]=\"anonymousLabel\" [limit]=\"textLimit\"\n    [viewMoreLabel]=\"viewMoreLabel\" [viewLessLabel]=\"viewLessLabel\">\n  </sb-uic-li-text-answers>\n</ng-container>\n", dependencies: [{ kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "component", type: LiOptionBarsComponent, selector: "sb-uic-li-option-bars", inputs: ["options", "counts", "total", "correctIds", "revealed", "variant", "highlightId", "correctLabel", "optionImageLabel"] }, { kind: "component", type: LiWordCloudComponent, selector: "sb-uic-li-word-cloud", inputs: ["words", "max", "minSize", "maxSize", "emptyLabel"] }, { kind: "component", type: LiTextAnswersComponent, selector: "sb-uic-li-text-answers", inputs: ["items", "showNames", "columns", "emptyLabel", "anonymousLabel", "limit", "viewMoreLabel", "viewLessLabel"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiResultsComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-results', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<ng-container [ngSwitch]=\"kind\">\n  <sb-uic-li-option-bars *ngSwitchCase=\"'bars'\" [options]=\"question!.options\" [counts]=\"counts\" [total]=\"barTotal\"\n    [correctIds]=\"key\" [revealed]=\"revealed\" [variant]=\"variant\" [highlightId]=\"highlightId\" [correctLabel]=\"correctLabel\">\n  </sb-uic-li-option-bars>\n  <sb-uic-li-word-cloud *ngSwitchCase=\"'cloud'\" [words]=\"results?.words || null\" [emptyLabel]=\"emptyLabel\">\n  </sb-uic-li-word-cloud>\n  <sb-uic-li-text-answers *ngSwitchCase=\"'text'\" [items]=\"textItems\" [showNames]=\"showNames\" [columns]=\"columns\"\n    [emptyLabel]=\"emptyLabel\" [anonymousLabel]=\"anonymousLabel\" [limit]=\"textLimit\"\n    [viewMoreLabel]=\"viewMoreLabel\" [viewLessLabel]=\"viewLessLabel\">\n  </sb-uic-li-text-answers>\n</ng-container>\n" }]
        }], propDecorators: { question: [{
                type: Input
            }], results: [{
                type: Input
            }], total: [{
                type: Input
            }], revealed: [{
                type: Input
            }], correctIds: [{
                type: Input
            }], variant: [{
                type: Input
            }], textItems: [{
                type: Input
            }], showNames: [{
                type: Input
            }], columns: [{
                type: Input
            }], highlightId: [{
                type: Input
            }], emptyLabel: [{
                type: Input
            }], anonymousLabel: [{
                type: Input
            }], textLimit: [{
                type: Input
            }], viewMoreLabel: [{
                type: Input
            }], viewLessLabel: [{
                type: Input
            }], correctLabel: [{
                type: Input
            }] } });

/** how often the countdown is redrawn */
const LI_COUNTDOWN_TICK_MS = 250;
/**
 * The question timer (screens spec §3.3): "0:30" counting down to endsAt on the server's clock. Under
 * endingSoonSec it pulses (and says "Ending soon" when given a label); closed answers show it stopped; no endsAt
 * means no time limit.
 */
class LiCountdownComponent {
    constructor(cdr, zone) {
        this.cdr = cdr;
        this.zone = zone;
        /** epoch ms or ISO, server time; null: no time limit */
        this.endsAt = null;
        /** server time − device time, ms (LiClock.offsetMs) */
        this.clockOffset = 0;
        /** answers are closed: the countdown stops */
        this.closed = false;
        this.endingSoonSec = 10;
        this.noLimitLabel = 'No time limit';
        /** shown while ending soon (the learner); none when null */
        this.endingSoonLabel = null;
        this.state = 'no-limit';
        this.text = '';
        this.timer = null;
    }
    ngOnChanges() {
        this.update();
        this.schedule();
    }
    ngOnDestroy() {
        this.stop();
    }
    /** ms left on the server's clock; null without a limit */
    remaining() {
        const end = liToMillis(this.endsAt);
        return end === null ? null : Math.max(0, end - (Date.now() + (Number(this.clockOffset) || 0)));
    }
    update() {
        const left = this.remaining();
        let state;
        let text;
        if (left === null) {
            state = this.closed ? 'closed' : 'no-limit';
            text = this.noLimitLabel;
        }
        else {
            text = liFormatCountdown(left);
            if (this.closed || left <= 0) {
                state = 'closed';
            }
            else {
                state = left <= this.endingSoonSec * 1000 ? 'ending-soon' : 'running';
            }
        }
        const changed = state !== this.state || text !== this.text;
        this.state = state;
        this.text = text;
        return changed;
    }
    /** ticks only while it runs; a stopped one keeps the time it stopped at */
    schedule() {
        const running = this.state === 'running' || this.state === 'ending-soon';
        if (!running) {
            this.stop();
            return;
        }
        if (this.timer) {
            return;
        }
        this.zone.runOutsideAngular(() => {
            this.timer = setInterval(() => {
                if (this.update()) {
                    this.zone.run(() => this.cdr.markForCheck());
                }
                if (this.state === 'closed') {
                    this.stop();
                }
            }, LI_COUNTDOWN_TICK_MS);
        });
    }
    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCountdownComponent, deps: [{ token: i0.ChangeDetectorRef }, { token: i0.NgZone }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiCountdownComponent, isStandalone: false, selector: "sb-uic-li-countdown", inputs: { endsAt: "endsAt", clockOffset: "clockOffset", closed: "closed", endingSoonSec: "endingSoonSec", noLimitLabel: "noLimitLabel", endingSoonLabel: "endingSoonLabel" }, usesOnChanges: true, ngImport: i0, template: "<span class=\"li-countdown\" [ngClass]=\"'li-countdown--' + state\" role=\"timer\" [attr.data-state]=\"state\">\n  <mat-icon class=\"li-countdown-icon\" aria-hidden=\"true\">timer</mat-icon>\n  <span class=\"li-countdown-text\">{{ text }}</span>\n  <span *ngIf=\"state === 'ending-soon' && endingSoonLabel\" class=\"li-countdown-soon\">{{ endingSoonLabel }}</span>\n</span>\n", styles: [":host{display:inline-flex}.li-countdown{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--li-live, #d93025);background:var(--li-live-bg, #fdecea);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-countdown{animation:none!important;transition:none!important}}.li-countdown-icon{width:16px;height:16px;font-size:16px;line-height:16px}.li-countdown--running{color:var(--li-countdown-running, #d93025);background:var(--li-countdown-running-bg, #fdecea)}.li-countdown--ending-soon{animation:li-countdown-pulse 1s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.li-countdown--ending-soon{animation:none!important;transition:none!important}}.li-countdown--closed,.li-countdown--no-limit{color:var(--li-countdown-closed, #6b6b6b);background:var(--li-countdown-closed-bg, #ededed)}.li-countdown-soon{font-weight:600}@keyframes li-countdown-pulse{0%,to{transform:none}50%{transform:scale(1.08)}}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCountdownComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-countdown', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<span class=\"li-countdown\" [ngClass]=\"'li-countdown--' + state\" role=\"timer\" [attr.data-state]=\"state\">\n  <mat-icon class=\"li-countdown-icon\" aria-hidden=\"true\">timer</mat-icon>\n  <span class=\"li-countdown-text\">{{ text }}</span>\n  <span *ngIf=\"state === 'ending-soon' && endingSoonLabel\" class=\"li-countdown-soon\">{{ endingSoonLabel }}</span>\n</span>\n", styles: [":host{display:inline-flex}.li-countdown{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--li-live, #d93025);background:var(--li-live-bg, #fdecea);transition-property:color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-countdown{animation:none!important;transition:none!important}}.li-countdown-icon{width:16px;height:16px;font-size:16px;line-height:16px}.li-countdown--running{color:var(--li-countdown-running, #d93025);background:var(--li-countdown-running-bg, #fdecea)}.li-countdown--ending-soon{animation:li-countdown-pulse 1s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.li-countdown--ending-soon{animation:none!important;transition:none!important}}.li-countdown--closed,.li-countdown--no-limit{color:var(--li-countdown-closed, #6b6b6b);background:var(--li-countdown-closed-bg, #ededed)}.li-countdown-soon{font-weight:600}@keyframes li-countdown-pulse{0%,to{transform:none}50%{transform:scale(1.08)}}\n"] }]
        }], ctorParameters: () => [{ type: i0.ChangeDetectorRef }, { type: i0.NgZone }], propDecorators: { endsAt: [{
                type: Input
            }], clockOffset: [{
                type: Input
            }], closed: [{
                type: Input
            }], endingSoonSec: [{
                type: Input
            }], noLimitLabel: [{
                type: Input
            }], endingSoonLabel: [{
                type: Input
            }] } });

/**
 * The live results card (screens spec §2.3): the header ("Live results", "● N responded", the hint, a status pill),
 * the question card with its countdown and results, and the footer ("N learners joined · N responses received",
 * Results closed). The coordinator's deck and the stage (full width) show it.
 */
class LiLiveResultsCardComponent {
    constructor() {
        this.state = null;
        this.labels = {
            liveResults: 'Live results',
            liveResultsHint: '',
            responded: 'responded',
            learnersJoined: '{n} learners joined',
            responsesReceived: '{n} responses received',
            resultsClosed: 'Results closed',
            noTimeLimit: 'No time limit',
            endingSoon: 'Ending soon',
            noResponses: 'No responses yet',
            anonymous: 'Anonymous',
            noQuestions: '',
        };
        /** the line under the title (coordinator only) */
        this.showHint = true;
        /** projector sizes */
        this.large = false;
    }
    get footer() {
        const state = this.state;
        if (!state) {
            return '';
        }
        return `${this.labels.learnersJoined.replace('{n}', String(state.joined))} · `
            + this.labels.responsesReceived.replace('{n}', String(state.responded));
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLiveResultsCardComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiLiveResultsCardComponent, isStandalone: false, selector: "sb-uic-li-live-results-card", inputs: { state: "state", labels: "labels", showHint: "showHint", large: "large" }, ngImport: i0, template: "<section class=\"li-live-card\" [class.li-live-card--large]=\"large\">\n  <header class=\"li-live-head\">\n    <div class=\"li-live-title-row\">\n      <h2 class=\"li-live-title\">{{ labels.liveResults }}</h2>\n      <sb-uic-li-status-pill class=\"li-live-responded\" kind=\"responded\" [count]=\"state?.responded || 0\"\n        [label]=\"labels.responded\">\n      </sb-uic-li-status-pill>\n      <span class=\"li-live-spacer\"></span>\n      <sb-uic-li-status-pill *ngIf=\"state?.status as pill\" class=\"li-live-status\" [kind]=\"pill.kind\" [label]=\"pill.label\">\n      </sb-uic-li-status-pill>\n    </div>\n    <p *ngIf=\"showHint && labels.liveResultsHint\" class=\"li-live-hint\">{{ labels.liveResultsHint }}</p>\n  </header>\n\n  <ng-container *ngIf=\"state?.question as question; else noQuestion\">\n    <sb-uic-li-question-card class=\"li-live-question\" [question]=\"question\" [meta]=\"state!.meta\" [large]=\"large\">\n      <sb-uic-li-countdown *ngIf=\"state!.showCountdown\" liCardAside [endsAt]=\"state!.endsAt\"\n        [clockOffset]=\"state!.clockOffset\" [closed]=\"state!.closed\" [noLimitLabel]=\"labels.noTimeLimit\"\n        [endingSoonSec]=\"state!.endingSoonSec\" [endingSoonLabel]=\"labels.endingSoon\">\n      </sb-uic-li-countdown>\n      <sb-uic-li-results [question]=\"question\" [results]=\"state!.results\" [total]=\"state!.responded\"\n        [revealed]=\"state!.revealed\" [correctIds]=\"state!.correctIds\" [textItems]=\"state!.textItems\"\n        [showNames]=\"state!.showNames\" [emptyLabel]=\"labels.noResponses\" [anonymousLabel]=\"state!.showNames ? null : labels.anonymous\">\n      </sb-uic-li-results>\n    </sb-uic-li-question-card>\n  </ng-container>\n  <ng-template #noQuestion>\n    <p class=\"li-live-empty\">{{ labels.noQuestions }}</p>\n  </ng-template>\n\n  <footer class=\"li-live-foot\">\n    <span class=\"li-live-footer-text\">{{ footer }}</span>\n    <span *ngIf=\"state?.resultsClosed\" class=\"li-live-closed\">{{ labels.resultsClosed }}</span>\n  </footer>\n</section>\n", styles: [":host{display:block}.li-live-card{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-live-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.li-live-title{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-live-spacer{flex:1 1 auto}.li-live-hint{margin:4px 0 0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-empty{margin:32px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:12px;border-top:1px solid var(--li-border, #e0e4ea);font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-closed{font-weight:700;color:var(--li-live, #d93025);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-live-closed{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-live-card--large{padding:24px 32px}.li-live-card--large .li-live-title{font-size:22px}.li-live-card--large .li-live-foot{font-size:16px}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: LiStatusPillComponent, selector: "sb-uic-li-status-pill", inputs: ["kind", "label", "count"] }, { kind: "component", type: LiQuestionCardComponent, selector: "sb-uic-li-question-card", inputs: ["question", "mode", "index", "meta", "large"] }, { kind: "component", type: LiResultsComponent, selector: "sb-uic-li-results", inputs: ["question", "results", "total", "revealed", "correctIds", "variant", "textItems", "showNames", "columns", "highlightId", "emptyLabel", "anonymousLabel", "textLimit", "viewMoreLabel", "viewLessLabel", "correctLabel"] }, { kind: "component", type: LiCountdownComponent, selector: "sb-uic-li-countdown", inputs: ["endsAt", "clockOffset", "closed", "endingSoonSec", "noLimitLabel", "endingSoonLabel"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLiveResultsCardComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-live-results-card', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<section class=\"li-live-card\" [class.li-live-card--large]=\"large\">\n  <header class=\"li-live-head\">\n    <div class=\"li-live-title-row\">\n      <h2 class=\"li-live-title\">{{ labels.liveResults }}</h2>\n      <sb-uic-li-status-pill class=\"li-live-responded\" kind=\"responded\" [count]=\"state?.responded || 0\"\n        [label]=\"labels.responded\">\n      </sb-uic-li-status-pill>\n      <span class=\"li-live-spacer\"></span>\n      <sb-uic-li-status-pill *ngIf=\"state?.status as pill\" class=\"li-live-status\" [kind]=\"pill.kind\" [label]=\"pill.label\">\n      </sb-uic-li-status-pill>\n    </div>\n    <p *ngIf=\"showHint && labels.liveResultsHint\" class=\"li-live-hint\">{{ labels.liveResultsHint }}</p>\n  </header>\n\n  <ng-container *ngIf=\"state?.question as question; else noQuestion\">\n    <sb-uic-li-question-card class=\"li-live-question\" [question]=\"question\" [meta]=\"state!.meta\" [large]=\"large\">\n      <sb-uic-li-countdown *ngIf=\"state!.showCountdown\" liCardAside [endsAt]=\"state!.endsAt\"\n        [clockOffset]=\"state!.clockOffset\" [closed]=\"state!.closed\" [noLimitLabel]=\"labels.noTimeLimit\"\n        [endingSoonSec]=\"state!.endingSoonSec\" [endingSoonLabel]=\"labels.endingSoon\">\n      </sb-uic-li-countdown>\n      <sb-uic-li-results [question]=\"question\" [results]=\"state!.results\" [total]=\"state!.responded\"\n        [revealed]=\"state!.revealed\" [correctIds]=\"state!.correctIds\" [textItems]=\"state!.textItems\"\n        [showNames]=\"state!.showNames\" [emptyLabel]=\"labels.noResponses\" [anonymousLabel]=\"state!.showNames ? null : labels.anonymous\">\n      </sb-uic-li-results>\n    </sb-uic-li-question-card>\n  </ng-container>\n  <ng-template #noQuestion>\n    <p class=\"li-live-empty\">{{ labels.noQuestions }}</p>\n  </ng-template>\n\n  <footer class=\"li-live-foot\">\n    <span class=\"li-live-footer-text\">{{ footer }}</span>\n    <span *ngIf=\"state?.resultsClosed\" class=\"li-live-closed\">{{ labels.resultsClosed }}</span>\n  </footer>\n</section>\n", styles: [":host{display:block}.li-live-card{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-live-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.li-live-title{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-live-spacer{flex:1 1 auto}.li-live-hint{margin:4px 0 0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-empty{margin:32px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:12px;border-top:1px solid var(--li-border, #e0e4ea);font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-live-closed{font-weight:700;color:var(--li-live, #d93025);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-live-closed{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-live-card--large{padding:24px 32px}.li-live-card--large .li-live-title{font-size:22px}.li-live-card--large .li-live-foot{font-size:16px}\n"] }]
        }], propDecorators: { state: [{
                type: Input
            }], labels: [{
                type: Input
            }], showHint: [{
                type: Input
            }], large: [{
                type: Input
            }] } });

/** the namespace of the icons below: `<mat-icon svgIcon="li:timer">` */
const LI_ICON_NAMESPACE = 'li';
/**
 * The Material icons of the learner's Live Interaction screens (learner Figma), as SVG: Material Icons outlined
 * (@material-design-icons/svg), Material Symbols Rounded (@material-symbols/svg-400), both Apache 2.0, and the Figma's
 * own export where the design has one. They ship with the library because the portals load an old
 * Material Icons font (material-icons 0.3.1) that lacks several of them (emoji_events, co_present, pending_actions,
 * wifi_off, logout) and has no outlined style.
 */
const LI_ICONS = {
    // Material Symbols Rounded hourglass_top (@material-symbols/svg-400): the Figma's rounded hourglass
    hourglass_top: '<svg viewBox="0 -960 960 960"><path d="M308-140h344v-127q0-72-50-121.5T480-438q-72 0-122 49.5T308-267v127ZM190-80q-13 0-21.5-8.5T160-110q0-13 8.5-21.5T190-140h58v-127q0-71 40-129t106-84q-66-27-106-85t-40-129v-126h-58q-13 0-21.5-8.5T160-850q0-13 8.5-21.5T190-880h580q13 0 21.5 8.5T800-850q0 13-8.5 21.5T770-820h-58v126q0 71-40 129t-106 85q66 26 106 84t40 129v127h58q13 0 21.5 8.5T800-110q0 13-8.5 21.5T770-80H190Z"/></svg>',
    // the Figma's own "coordinator has started" icon (32 x 32), as exported from Figma
    co_present: '<svg viewBox="0 0 32 32"><path d="M3.25973 2.78261H2.56C2.56 2.78261 2.6112 2.78261 2.7136 2.78261C2.816 2.78261 2.94116 2.78261 3.08907 2.78261H29.3376C29.4855 2.78261 29.6107 2.78261 29.7131 2.78261C29.8155 2.78261 29.8667 2.78261 29.8667 2.78261H29.1499C28.8882 2.78261 28.3079 2.78261 27.4091 2.78261C26.5102 2.78261 25.4578 2.78261 24.2517 2.78261C23.7056 2.78261 23.1822 2.78261 22.6816 2.78261C22.181 2.78261 21.7372 2.78261 21.3504 2.78261C20.8612 2.78261 20.1671 2.78261 19.2683 2.78261C18.3694 2.78261 17.3511 2.78261 16.2133 2.78261C15.0642 2.78261 14.0288 2.78261 13.1072 2.78261C12.1856 2.78261 11.4859 2.78261 11.008 2.78261C10.6212 2.78261 10.1774 2.78261 9.6768 2.78261C9.17618 2.78261 8.66987 2.78261 8.15787 2.78261C6.92907 2.78261 5.86524 2.78261 4.9664 2.78261C4.06756 2.78261 3.49867 2.78261 3.25973 2.78261ZM0 3.35768C0 2.43014 0.301511 1.63865 0.904533 0.983189C1.50756 0.32773 2.23573 0 3.08907 0H29.3376C30.1909 0 30.9191 0.32773 31.5221 0.983189C32.1252 1.63865 32.4267 2.43014 32.4267 3.35768V17.6788C32.4267 18.0746 32.3015 18.4023 32.0512 18.662C31.8009 18.9217 31.4994 19.0578 31.1467 19.0701C30.794 19.0825 30.4924 18.9465 30.2421 18.662C29.9918 18.3776 29.8667 18.0499 29.8667 17.6788V3.35768C29.8667 3.19691 29.8155 3.06087 29.7131 2.94957C29.6107 2.83826 29.4855 2.78261 29.3376 2.78261H3.08907C2.92978 2.78261 2.80462 2.83826 2.7136 2.94957C2.62258 3.06087 2.57138 3.19691 2.56 3.35768V17.6788C2.56 18.0746 2.43484 18.4023 2.18453 18.662C1.93422 18.9217 1.63271 19.0578 1.28 19.0701C0.927289 19.0825 0.625778 18.9465 0.375467 18.662C0.125156 18.3776 0 18.0499 0 17.6788V3.35768ZM3.54987 27.8261C3.03787 27.8261 2.61689 27.622 2.28693 27.2139C1.95698 26.8058 1.85458 26.342 1.97973 25.8226C2.38933 24.3757 3.15164 23.1822 4.26667 22.2423C5.38169 21.3024 6.67876 20.8325 8.15787 20.8325C8.38542 20.8325 8.6016 20.8386 8.8064 20.851C9.0112 20.8634 9.22738 20.9005 9.45493 20.9623C8.45369 21.8651 7.65724 22.8978 7.0656 24.0603C6.47396 25.2228 6.07004 26.4781 5.85387 27.8261H3.54987ZM8.1408 19.0701C7.41262 19.0701 6.78684 18.7919 6.26347 18.2354C5.74009 17.6788 5.48409 16.9986 5.49547 16.1948C5.50684 15.3909 5.76853 14.7107 6.28053 14.1542C6.79253 13.5977 7.41831 13.3194 8.15787 13.3194C8.89742 13.3194 9.51751 13.6039 10.0181 14.1728C10.5188 14.7416 10.7748 15.4218 10.7861 16.2133C10.7861 17.0048 10.5301 17.6788 10.0181 18.2354C9.50613 18.7919 8.88035 19.0701 8.1408 19.0701ZM7.936 27.8261C8.32284 25.7237 9.28427 23.9799 10.8203 22.5948C12.3563 21.2097 14.154 20.5109 16.2133 20.4986C18.2727 20.4862 20.0704 21.1849 21.6064 22.5948C23.1424 24.0046 24.1038 25.7484 24.4907 27.8261H7.936ZM16.2133 18.1983C15.269 18.1983 14.4725 17.852 13.824 17.1594C13.1755 16.4669 12.8569 15.6073 12.8683 14.5809C12.8796 13.5544 13.1982 12.6949 13.824 12.0023C14.4498 11.3098 15.2462 10.9511 16.2133 10.9264C17.1804 10.9016 17.9712 11.2479 18.5856 11.9652C19.2 12.6825 19.5186 13.542 19.5413 14.5438C19.5413 15.5702 19.2228 16.4359 18.5856 17.1409C17.9484 17.8458 17.1577 18.1983 16.2133 18.1983ZM24.2517 19.0701C23.5236 19.0701 22.9035 18.7919 22.3915 18.2354C21.8795 17.6788 21.6235 16.9986 21.6235 16.1948C21.6235 15.3909 21.8795 14.7107 22.3915 14.1542C22.9035 13.5977 23.5292 13.3194 24.2688 13.3194C25.0084 13.3194 25.6341 13.6039 26.1461 14.1728C26.6581 14.7416 26.9141 15.4218 26.9141 16.2133C26.9141 17.0048 26.6524 17.6788 26.1291 18.2354C25.6057 18.7919 24.9799 19.0701 24.2517 19.0701ZM26.5216 27.8261C26.2599 26.4781 25.8219 25.2352 25.2075 24.0974C24.5931 22.9596 23.8023 21.9331 22.8352 21.018C23.0855 20.9438 23.3244 20.8943 23.552 20.8696C23.7796 20.8448 24.0185 20.8325 24.2688 20.8325C25.7365 20.8325 27.0336 21.3024 28.16 22.2423C29.2864 23.1822 30.0544 24.3757 30.464 25.8226C30.6119 26.3297 30.5152 26.7934 30.1739 27.2139C29.8325 27.6344 29.3945 27.8385 28.8597 27.8261H26.5216Z"/></svg>',
    pending_actions: '<path d="M17 12c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zm1.65 7.35L16.5 17.2V14h1v2.79l1.85 1.85-.7.71zM18 3h-3.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H6c-1.1 0-2 .9-2 2v15c0 1.1.9 2 2 2h6.11a6.743 6.743 0 0 1-1.42-2H6V5h2v3h8V5h2v5.08c.71.1 1.38.31 2 .6V5c0-1.1-.9-2-2-2zm-6 2c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/>',
    check: '<path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>',
    timer: '<path d="M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61 1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.962 8.962 0 0 0 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9a8.994 8.994 0 0 0 7.03-14.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/>',
    refresh: '<path d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/>',
    wifi_off: '<path d="m21 11 2-2c-3.73-3.73-8.87-5.15-13.7-4.31l2.58 2.58c3.3-.02 6.61 1.22 9.12 3.73zm-2 2a9.895 9.895 0 0 0-3.72-2.33l3.02 3.02.7-.69zM9 17l3 3 3-3a4.237 4.237 0 0 0-6 0zM3.41 1.64 2 3.05 5.05 6.1C3.59 6.83 2.22 7.79 1 9l2 2c1.23-1.23 2.65-2.16 4.17-2.78l2.24 2.24A9.823 9.823 0 0 0 5 13l2 2a6.999 6.999 0 0 1 4.89-2.06l7.08 7.08 1.41-1.41L3.41 1.64z"/>',
    emoji_events: '<path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm7 6c-1.65 0-3-1.35-3-3V5h6v6c0 1.65-1.35 3-3 3zm7-6c0 1.3-.84 2.4-2 2.82V7h2v1z"/>',
    logout: '<path d="m17 8-1.41 1.41L17.17 11H9v2h8.17l-1.58 1.58L17 16l4-4-4-4zM5 5h7V3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h7v-2H5V5z"/>',
    info: '<path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>',
    check_circle: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z"/>',
    group: '<path d="M9 13.75c-2.34 0-7 1.17-7 3.5V19h14v-1.75c0-2.33-4.66-3.5-7-3.5zM4.34 17c.84-.58 2.87-1.25 4.66-1.25s3.82.67 4.66 1.25H4.34zM9 12c1.93 0 3.5-1.57 3.5-3.5S10.93 5 9 5 5.5 6.57 5.5 8.5 7.07 12 9 12zm0-5c.83 0 1.5.67 1.5 1.5S9.83 10 9 10s-1.5-.67-1.5-1.5S8.17 7 9 7zm7.04 6.81c1.16.84 1.96 1.96 1.96 3.44V19h4v-1.75c0-2.02-3.5-3.17-5.96-3.44zM15 12c1.93 0 3.5-1.57 3.5-3.5S16.93 5 15 5c-.54 0-1.04.13-1.5.35.63.89 1 1.98 1 3.15s-.37 2.26-1 3.15c.46.22.96.35 1.5.35z"/>',
    play_arrow: '<path d="M8 5v14l11-7z"/>',
    // the coordinator's Download report button
    file_download: '<path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>',
    expand_more: '<path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/>',
};
/**
 * an icon's whole SVG document, in the text colour. An entry is the paths of a 24 x 24 icon, or a whole `<svg>` with
 * its own viewBox (icons exported from Figma or Material Symbols).
 */
function liIconSvg(name) {
    const icon = LI_ICONS[name] || '';
    const own = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(icon);
    const viewBox = own && /viewBox="([^"]+)"/.exec(own[1]);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox ? viewBox[1] : '0 0 24 24'}" fill="currentColor">${own ? own[2] : icon}</svg>`;
}
/**
 * Registers LI_ICONS with MatIconRegistry once per app. A screen that uses `li:` icons injects it; the SVGs are this
 * file's constants, never user input, so they are marked trusted.
 */
class LiIcons {
    constructor(registry, sanitizer) {
        Object.keys(LI_ICONS).forEach(name => {
            registry.addSvgIconLiteralInNamespace(LI_ICON_NAMESPACE, name, sanitizer.bypassSecurityTrustHtml(liIconSvg(name)));
        });
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiIcons, deps: [{ token: i2.MatIconRegistry }, { token: i2$1.DomSanitizer }], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiIcons, providedIn: 'root' }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiIcons, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i2.MatIconRegistry }, { type: i2$1.DomSanitizer }] });

/** how many responded, 0 when the report does not say or the question did not run */
function liReportTotal(report) {
    const total = report ? Number(report.total) : 0;
    return isFinite(total) && total > 0 ? Math.floor(total) : 0;
}
/**
 * "N% correct" for a graded question: the report's correctCount over the responses; for a graded single choice
 * without it, the correct option's count over the responses. null when it is not known (poll, word cloud,
 * open-ended, multiple choice without correctCount, no responses).
 */
function liReportPercentCorrect(question, report) {
    const total = liReportTotal(report);
    if (!question || !question.graded || !report || !total) {
        return null;
    }
    const correctCount = Number(report.correctCount);
    if (report.correctCount !== undefined && report.correctCount !== null && isFinite(correctCount) && correctCount >= 0) {
        return liPercent(correctCount, total);
    }
    if (question.type === 'SINGLE' && question.correctIds.length) {
        const at = question.options.findIndex(option => option.id === question.correctIds[0]);
        if (at >= 0) {
            return liPercent(liOptionCounts(question.options, report.counts)[at], total);
        }
    }
    return null;
}
/** "Single choice · graded", "Multiple choice · graded", "Single choice · poll", "Word cloud", "Open-ended" */
function liReportTypeLine(question, labels) {
    const type = liQuestionTypeLabel(question, labels);
    if (question && (question.type === 'SINGLE' || question.type === 'MULTI')) {
        return `${type} · ${question.graded ? labels.graded : labels.poll}`;
    }
    return type;
}
const LI_REPORT_TYPE_ICONS = {
    SINGLE: 'radio_button_checked',
    MULTI: 'check_box',
    WORD_CLOUD: 'cloud_queue',
    TEXT: 'notes',
};
/** the cache key of a request: the option id, or '*' for everyone */
function cacheKey(optionId) {
    return optionId === null ? '*' : `o:${optionId}`;
}
let liReportQuestionSeq = 0;
/**
 * One question of the report (screens spec §2.5, frames 13–14): purple number badge, the question, its type line,
 * "N responses" and "N% correct", the results (purple / green bars, word cloud, open-ended answer cards with
 * the learner's name, six until View more) and the coordinator-only "Who responded" drill-down (not for open-ended). Respondents load on demand through respondentsLoader, once per
 * question and option; each request has its own loading, empty and error (Retry) state. Without a loader, or with
 * no responses, the toggle is hidden.
 */
class LiReportQuestionComponent {
    constructor() {
        this.question = null;
        /** null: the question did not run, so it has no responses */
        this.report = null;
        this.respondentsLoader = null;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        this.reportAction = new EventEmitter();
        /** the Who responded panel is open */
        this.open = signal(false, ...(ngDevMode ? [{ debugName: "open" }] : []));
        /** the selected option in the panel; null for everyone (word cloud, open-ended) */
        this.selected = signal(null, ...(ngDevMode ? [{ debugName: "selected" }] : []));
        this.cache = signal({}, ...(ngDevMode ? [{ debugName: "cache" }] : []));
        /** the people for the panel's selection, as far as they have loaded */
        this.current = computed(() => this.cache()[cacheKey(this.selected())] || { status: 'loading', people: [] }, ...(ngDevMode ? [{ debugName: "current" }] : []));
        this.uid = `li-rq-${++liReportQuestionSeq}`;
        this.total = 0;
        this.results = null;
        this.textItems = [];
        this.typeLine = '';
        this.typeIcon = '';
        this.responsesText = '';
        /** "80% correct", or null */
        this.correctText = null;
        this.optionRows = [];
        this.subs = new Map();
    }
    get isChoice() {
        return !!this.question && (this.question.type === 'SINGLE' || this.question.type === 'MULTI');
    }
    /** open-ended: each card carries its learner's name, so there is no Who responded */
    get isText() {
        return !!this.question && this.question.type === 'TEXT';
    }
    get number() {
        return this.question ? this.question.index + 1 : 0;
    }
    ngOnChanges() {
        const question = this.question;
        const report = this.report;
        const labels = this.labels;
        this.total = liReportTotal(report);
        this.results = report ? { total: this.total, counts: report.counts, words: report.words } : null;
        this.textItems = (report && Array.isArray(report.textAnswers) ? report.textAnswers : [])
            .filter(answer => !!answer && typeof answer.text === 'string')
            .map(answer => answer.name ? { text: answer.text, name: answer.name } : { text: answer.text });
        this.typeLine = liReportTypeLine(question, labels);
        this.typeIcon = question ? LI_REPORT_TYPE_ICONS[question.type] || '' : '';
        this.responsesText = (this.total === 1 ? labels.reportResponse : labels.reportResponses).replace('{n}', String(this.total));
        const percent = liReportPercentCorrect(question, report);
        this.correctText = percent === null ? null : labels.reportCorrect.replace('{n}', String(percent));
        if (question && this.isChoice) {
            const counts = liOptionCounts(question.options, report ? report.counts : null);
            this.optionRows = question.options.map((option, index) => ({
                id: option.id,
                text: option.text,
                imageUrl: option.imageUrl || null,
                count: counts[index],
                correct: question.correctIds.indexOf(option.id) >= 0,
            }));
        }
        else {
            this.optionRows = [];
        }
    }
    ngOnDestroy() {
        this.subs.forEach(sub => sub.unsubscribe());
        this.subs.clear();
    }
    /** Who responded / Hide respondents (only with responses, never open-ended); the panel opens on the first option */
    toggle() {
        if (!this.question || !this.respondentsLoader || !this.total || this.isText) {
            return;
        }
        const index = this.question.index;
        if (this.open()) {
            this.open.set(false);
            this.reportAction.emit({ action: 'close', questionIndex: index });
            return;
        }
        const first = this.isChoice && this.optionRows.length ? this.optionRows[0].id : null;
        this.selected.set(first);
        this.open.set(true);
        this.reportAction.emit({ action: 'open', questionIndex: index });
        this.ensure(first);
    }
    /** an answer was tapped: its people show, loaded once */
    selectOption(optionId) {
        if (!this.question || optionId === this.selected()) {
            return;
        }
        this.selected.set(optionId);
        this.reportAction.emit({ action: 'option', questionIndex: this.question.index, optionId });
        this.ensure(optionId);
    }
    /** Retry after the selection's respondents failed to load */
    retry() {
        if (!this.question) {
            return;
        }
        const optionId = this.selected();
        const action = { action: 'retry', questionIndex: this.question.index };
        if (optionId !== null) {
            action.optionId = optionId;
        }
        this.reportAction.emit(action);
        this.load(optionId);
    }
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text, index) {
        return liOptionImageAlt(text, index, this.labels.optionImageAlt);
    }
    trackByOption(_index, row) {
        return row.id;
    }
    trackByUser(index, person) {
        return person && person.userId ? person.userId : String(index);
    }
    /** loads the selection's people unless they are loaded, loading or failed (a failure waits for Retry) */
    ensure(optionId) {
        if (!this.cache()[cacheKey(optionId)]) {
            this.load(optionId);
        }
    }
    load(optionId) {
        const loader = this.respondentsLoader;
        const question = this.question;
        if (!loader || !question) {
            return;
        }
        const key = cacheKey(optionId);
        const previous = this.subs.get(key);
        if (previous) {
            previous.unsubscribe();
            this.subs.delete(key);
        }
        this.setState(key, { status: 'loading', people: [] });
        let source;
        try {
            source = optionId === null ? loader(question.index) : loader(question.index, optionId);
        }
        catch {
            this.setState(key, { status: 'error', people: [] });
            return;
        }
        if (!source || typeof source.subscribe !== 'function') {
            this.setState(key, { status: 'error', people: [] });
            return;
        }
        const sub = source.pipe(take(1)).subscribe({
            next: people => this.setState(key, {
                status: 'ready',
                people: (Array.isArray(people) ? people : []).filter(person => !!person),
            }),
            error: () => this.setState(key, { status: 'error', people: [] }),
            complete: () => {
                // a source that completes without a value: nobody
                if (this.cache()[key] && this.cache()[key].status === 'loading') {
                    this.setState(key, { status: 'ready', people: [] });
                }
            },
        });
        if (!sub.closed) {
            this.subs.set(key, sub);
        }
    }
    setState(key, state) {
        this.cache.update(cache => ({ ...cache, [key]: state }));
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportQuestionComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiReportQuestionComponent, isStandalone: false, selector: "sb-uic-li-report-question", inputs: { question: "question", report: "report", respondentsLoader: "respondentsLoader", labels: "labels" }, outputs: { reportAction: "reportAction" }, usesOnChanges: true, ngImport: i0, template: "<article class=\"li-rq\" [attr.data-index]=\"question?.index\">\n  <header class=\"li-rq-head\">\n    <span class=\"li-rq-badge\" aria-hidden=\"true\">{{ number }}</span>\n    <div class=\"li-rq-title\">\n      <div class=\"li-rq-text\" [innerHTML]=\"question?.text || ''\"></div>\n      <p class=\"li-rq-type\">\n        <mat-icon *ngIf=\"typeIcon\" aria-hidden=\"true\">{{ typeIcon }}</mat-icon>\n        <span>{{ typeLine }}</span>\n      </p>\n    </div>\n    <div class=\"li-rq-stats\">\n      <span class=\"li-rq-responses\">{{ responsesText }}</span>\n      <span *ngIf=\"correctText\" class=\"li-rq-correct\">{{ correctText }}</span>\n    </div>\n  </header>\n\n  <div class=\"li-rq-body\">\n    <p *ngIf=\"!total\" class=\"li-rq-empty\">{{ labels.reportNoResponses }}</p>\n    <sb-uic-li-results *ngIf=\"total\" [question]=\"question\" [results]=\"results\" [total]=\"total\" variant=\"report\"\n      [columns]=\"3\" [showNames]=\"true\" [textItems]=\"textItems\" [anonymousLabel]=\"labels.anonymous\"\n      [textLimit]=\"6\" [viewMoreLabel]=\"labels.viewMore\" [viewLessLabel]=\"labels.viewLess\"\n      [emptyLabel]=\"labels.reportNoResponses\" [correctLabel]=\"labels.correctAnswer\">\n    </sb-uic-li-results>\n  </div>\n\n  <ng-container *ngIf=\"respondentsLoader && total > 0 && !isText\">\n    <button type=\"button\" class=\"li-rq-toggle\" [attr.aria-expanded]=\"open()\" [attr.aria-controls]=\"uid + '-panel'\"\n      (click)=\"toggle()\">\n      <mat-icon aria-hidden=\"true\">{{ open() ? 'expand_less' : 'expand_more' }}</mat-icon>\n      <span>{{ open() ? labels.hideRespondents : labels.whoResponded }}</span>\n    </button>\n\n    <section *ngIf=\"open()\" class=\"li-rq-panel\" [id]=\"uid + '-panel'\">\n      <p class=\"li-rq-panel-hint\">\n        <mat-icon aria-hidden=\"true\">lock</mat-icon>\n        <span>{{ labels.respondentsHint }}</span>\n      </p>\n      <div class=\"li-rq-panel-body\" [class.li-rq-panel-body--choice]=\"isChoice\">\n        <ul *ngIf=\"isChoice\" class=\"li-rq-options\">\n          <li *ngFor=\"let row of optionRows; let i = index; trackBy: trackByOption\">\n            <button type=\"button\" class=\"li-rq-option\" [class.li-rq-option--selected]=\"selected() === row.id\"\n              [class.li-rq-option--correct]=\"row.correct\" [attr.aria-pressed]=\"selected() === row.id\"\n              [attr.data-option-id]=\"row.id\" (click)=\"selectOption(row.id)\">\n              <span *ngIf=\"row.correct\" class=\"li-rq-check\" aria-hidden=\"true\">\u2713</span>\n              <span class=\"li-rq-option-text\" [innerHTML]=\"row.text\"></span>\n              <img *ngIf=\"row.imageUrl\" class=\"li-option-img\" [src]=\"row.imageUrl\" [alt]=\"imageAlt(row.text, i)\" loading=\"lazy\" />\n              <span *ngIf=\"row.correct\" class=\"li-sr-only\">({{ labels.correctAnswer }})</span>\n              <span class=\"li-rq-option-count\">{{ row.count }}</span>\n            </button>\n          </li>\n        </ul>\n\n        <div class=\"li-rq-people\" aria-live=\"polite\">\n          <ng-container [ngSwitch]=\"current().status\">\n            <p *ngSwitchCase=\"'loading'\" class=\"li-rq-people-loading\" role=\"status\">\n              <span class=\"li-rq-spinner\" aria-hidden=\"true\"></span>{{ labels.respondentsLoading }}\n            </p>\n            <div *ngSwitchCase=\"'error'\" class=\"li-rq-people-error\" role=\"alert\">\n              <span>{{ labels.respondentsFailed }}</span>\n              <button type=\"button\" class=\"li-btn li-rq-retry\" (click)=\"retry()\">{{ labels.retry }}</button>\n            </div>\n            <ng-container *ngSwitchDefault>\n              <p *ngIf=\"!current().people.length\" class=\"li-rq-people-empty\">{{ labels.reportNoResponses }}</p>\n              <ul *ngIf=\"current().people.length\" class=\"li-rq-people-list\">\n                <li *ngFor=\"let person of current().people; trackBy: trackByUser\" class=\"li-rq-person\"\n                  [attr.data-user-id]=\"person.userId\">\n                  <sb-uic-li-person-row [name]=\"person.name\" [avatarUrl]=\"person.avatarUrl || null\"\n                    [idText]=\"person.code || null\">\n                  </sb-uic-li-person-row>\n                </li>\n              </ul>\n            </ng-container>\n          </ng-container>\n        </div>\n      </div>\n    </section>\n  </ng-container>\n</article>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-rq{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;padding:20px 24px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq{animation:none!important;transition:none!important}}@media(max-width:767px){.li-rq{padding:16px}}.li-rq-head{display:flex;align-items:flex-start;gap:12px}@media(max-width:767px){.li-rq-head{flex-wrap:wrap}}.li-rq-badge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:32px;padding:0 8px;border-radius:8px;background:linear-gradient(135deg,var(--li-report, #7b61ff),var(--li-report-end, #5b45d6));font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:14px;font-weight:700;color:#fff}.li-rq-title{flex:1 1 auto;min-width:0}.li-rq-text{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:600;line-height:24px;overflow-wrap:anywhere}.li-rq-text ::ng-deep p{margin:0}.li-rq-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-rq-type{display:flex;align-items:center;gap:6px;margin:4px 0 0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-type .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-report, #7b61ff)}.li-rq-stats{display:flex;flex:0 0 auto;flex-direction:column;align-items:flex-end;gap:2px;font-size:13px;line-height:18px;text-align:right}@media(max-width:767px){.li-rq-stats{flex:1 1 100%;flex-direction:row;gap:12px;align-items:center;text-align:left}}.li-rq-responses{font-weight:600;color:var(--li-text, #1f1f1f)}.li-rq-correct{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-rq-empty{margin:8px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}@media(max-width:767px){.li-rq-body ::ng-deep .li-answers{grid-template-columns:minmax(0,1fr)!important}}.li-rq-toggle{display:inline-flex;align-self:flex-start;align-items:center;gap:4px;margin:0;padding:0;border:0;background:none;font-family:inherit;font-size:13px;font-weight:700;color:var(--li-report, #7b61ff);cursor:pointer}.li-rq-toggle .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-rq-toggle:hover{text-decoration:underline}.li-rq-panel{display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-page-bg, #f5f7fa);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq-panel{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-rq-panel-hint{display:flex;align-items:center;gap:6px;margin:0;font-size:12px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-panel-hint .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}.li-rq-panel-body{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.li-rq-panel-body.li-rq-panel-body--choice{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}@media(max-width:767px){.li-rq-panel-body.li-rq-panel-body--choice{grid-template-columns:minmax(0,1fr)}}.li-rq-options{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}.li-rq-option{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:10px 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:13px;line-height:18px;text-align:left;color:var(--li-text, #1f1f1f);cursor:pointer;transition-property:border-color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-rq-option{animation:none!important;transition:none!important}}.li-rq-option:hover{border-color:var(--li-report, #7b61ff)}.li-rq-option.li-rq-option--correct{color:var(--li-correct, #1e8a2e)}.li-rq-option.li-rq-option--selected{border-color:var(--li-report, #7b61ff);background:#7b61ff14;box-shadow:inset 3px 0 0 var(--li-report, #7b61ff)}.li-rq-check{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-rq-option-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.li-rq-option-text ::ng-deep p{margin:0}.li-rq-option-text ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-rq-option-count{flex:0 0 auto;font-weight:700}.li-rq-people{min-width:0}.li-rq-people-list{max-height:360px;margin:0;padding:0 4px 0 0;overflow-y:auto;list-style:none}.li-rq-person{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq-person{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-rq-person:last-child{border-bottom:0}.li-rq-people-loading,.li-rq-people-empty{display:flex;align-items:center;justify-content:center;gap:8px;margin:16px 0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-rq-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-rq-people-error{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;margin:16px 0;font-size:13px;color:var(--li-error, #b3261e)}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;max-height:64px}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "directive", type: i1.NgSwitchDefault, selector: "[ngSwitchDefault]" }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiPersonRowComponent, selector: "sb-uic-li-person-row", inputs: ["name", "subtitle", "avatarUrl", "time", "chip", "chipLabel", "idText", "muted"] }, { kind: "component", type: LiResultsComponent, selector: "sb-uic-li-results", inputs: ["question", "results", "total", "revealed", "correctIds", "variant", "textItems", "showNames", "columns", "highlightId", "emptyLabel", "anonymousLabel", "textLimit", "viewMoreLabel", "viewLessLabel", "correctLabel"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportQuestionComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-report-question', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<article class=\"li-rq\" [attr.data-index]=\"question?.index\">\n  <header class=\"li-rq-head\">\n    <span class=\"li-rq-badge\" aria-hidden=\"true\">{{ number }}</span>\n    <div class=\"li-rq-title\">\n      <div class=\"li-rq-text\" [innerHTML]=\"question?.text || ''\"></div>\n      <p class=\"li-rq-type\">\n        <mat-icon *ngIf=\"typeIcon\" aria-hidden=\"true\">{{ typeIcon }}</mat-icon>\n        <span>{{ typeLine }}</span>\n      </p>\n    </div>\n    <div class=\"li-rq-stats\">\n      <span class=\"li-rq-responses\">{{ responsesText }}</span>\n      <span *ngIf=\"correctText\" class=\"li-rq-correct\">{{ correctText }}</span>\n    </div>\n  </header>\n\n  <div class=\"li-rq-body\">\n    <p *ngIf=\"!total\" class=\"li-rq-empty\">{{ labels.reportNoResponses }}</p>\n    <sb-uic-li-results *ngIf=\"total\" [question]=\"question\" [results]=\"results\" [total]=\"total\" variant=\"report\"\n      [columns]=\"3\" [showNames]=\"true\" [textItems]=\"textItems\" [anonymousLabel]=\"labels.anonymous\"\n      [textLimit]=\"6\" [viewMoreLabel]=\"labels.viewMore\" [viewLessLabel]=\"labels.viewLess\"\n      [emptyLabel]=\"labels.reportNoResponses\" [correctLabel]=\"labels.correctAnswer\">\n    </sb-uic-li-results>\n  </div>\n\n  <ng-container *ngIf=\"respondentsLoader && total > 0 && !isText\">\n    <button type=\"button\" class=\"li-rq-toggle\" [attr.aria-expanded]=\"open()\" [attr.aria-controls]=\"uid + '-panel'\"\n      (click)=\"toggle()\">\n      <mat-icon aria-hidden=\"true\">{{ open() ? 'expand_less' : 'expand_more' }}</mat-icon>\n      <span>{{ open() ? labels.hideRespondents : labels.whoResponded }}</span>\n    </button>\n\n    <section *ngIf=\"open()\" class=\"li-rq-panel\" [id]=\"uid + '-panel'\">\n      <p class=\"li-rq-panel-hint\">\n        <mat-icon aria-hidden=\"true\">lock</mat-icon>\n        <span>{{ labels.respondentsHint }}</span>\n      </p>\n      <div class=\"li-rq-panel-body\" [class.li-rq-panel-body--choice]=\"isChoice\">\n        <ul *ngIf=\"isChoice\" class=\"li-rq-options\">\n          <li *ngFor=\"let row of optionRows; let i = index; trackBy: trackByOption\">\n            <button type=\"button\" class=\"li-rq-option\" [class.li-rq-option--selected]=\"selected() === row.id\"\n              [class.li-rq-option--correct]=\"row.correct\" [attr.aria-pressed]=\"selected() === row.id\"\n              [attr.data-option-id]=\"row.id\" (click)=\"selectOption(row.id)\">\n              <span *ngIf=\"row.correct\" class=\"li-rq-check\" aria-hidden=\"true\">\u2713</span>\n              <span class=\"li-rq-option-text\" [innerHTML]=\"row.text\"></span>\n              <img *ngIf=\"row.imageUrl\" class=\"li-option-img\" [src]=\"row.imageUrl\" [alt]=\"imageAlt(row.text, i)\" loading=\"lazy\" />\n              <span *ngIf=\"row.correct\" class=\"li-sr-only\">({{ labels.correctAnswer }})</span>\n              <span class=\"li-rq-option-count\">{{ row.count }}</span>\n            </button>\n          </li>\n        </ul>\n\n        <div class=\"li-rq-people\" aria-live=\"polite\">\n          <ng-container [ngSwitch]=\"current().status\">\n            <p *ngSwitchCase=\"'loading'\" class=\"li-rq-people-loading\" role=\"status\">\n              <span class=\"li-rq-spinner\" aria-hidden=\"true\"></span>{{ labels.respondentsLoading }}\n            </p>\n            <div *ngSwitchCase=\"'error'\" class=\"li-rq-people-error\" role=\"alert\">\n              <span>{{ labels.respondentsFailed }}</span>\n              <button type=\"button\" class=\"li-btn li-rq-retry\" (click)=\"retry()\">{{ labels.retry }}</button>\n            </div>\n            <ng-container *ngSwitchDefault>\n              <p *ngIf=\"!current().people.length\" class=\"li-rq-people-empty\">{{ labels.reportNoResponses }}</p>\n              <ul *ngIf=\"current().people.length\" class=\"li-rq-people-list\">\n                <li *ngFor=\"let person of current().people; trackBy: trackByUser\" class=\"li-rq-person\"\n                  [attr.data-user-id]=\"person.userId\">\n                  <sb-uic-li-person-row [name]=\"person.name\" [avatarUrl]=\"person.avatarUrl || null\"\n                    [idText]=\"person.code || null\">\n                  </sb-uic-li-person-row>\n                </li>\n              </ul>\n            </ng-container>\n          </ng-container>\n        </div>\n      </div>\n    </section>\n  </ng-container>\n</article>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-rq{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;padding:20px 24px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq{animation:none!important;transition:none!important}}@media(max-width:767px){.li-rq{padding:16px}}.li-rq-head{display:flex;align-items:flex-start;gap:12px}@media(max-width:767px){.li-rq-head{flex-wrap:wrap}}.li-rq-badge{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:32px;height:32px;padding:0 8px;border-radius:8px;background:linear-gradient(135deg,var(--li-report, #7b61ff),var(--li-report-end, #5b45d6));font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:14px;font-weight:700;color:#fff}.li-rq-title{flex:1 1 auto;min-width:0}.li-rq-text{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:600;line-height:24px;overflow-wrap:anywhere}.li-rq-text ::ng-deep p{margin:0}.li-rq-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-rq-type{display:flex;align-items:center;gap:6px;margin:4px 0 0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-type .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px;color:var(--li-report, #7b61ff)}.li-rq-stats{display:flex;flex:0 0 auto;flex-direction:column;align-items:flex-end;gap:2px;font-size:13px;line-height:18px;text-align:right}@media(max-width:767px){.li-rq-stats{flex:1 1 100%;flex-direction:row;gap:12px;align-items:center;text-align:left}}.li-rq-responses{font-weight:600;color:var(--li-text, #1f1f1f)}.li-rq-correct{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-rq-empty{margin:8px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}@media(max-width:767px){.li-rq-body ::ng-deep .li-answers{grid-template-columns:minmax(0,1fr)!important}}.li-rq-toggle{display:inline-flex;align-self:flex-start;align-items:center;gap:4px;margin:0;padding:0;border:0;background:none;font-family:inherit;font-size:13px;font-weight:700;color:var(--li-report, #7b61ff);cursor:pointer}.li-rq-toggle .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-rq-toggle:hover{text-decoration:underline}.li-rq-panel{display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-page-bg, #f5f7fa);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq-panel{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-rq-panel-hint{display:flex;align-items:center;gap:6px;margin:0;font-size:12px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-panel-hint .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}.li-rq-panel-body{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.li-rq-panel-body.li-rq-panel-body--choice{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}@media(max-width:767px){.li-rq-panel-body.li-rq-panel-body--choice{grid-template-columns:minmax(0,1fr)}}.li-rq-options{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}.li-rq-option{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:10px 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:13px;line-height:18px;text-align:left;color:var(--li-text, #1f1f1f);cursor:pointer;transition-property:border-color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-rq-option{animation:none!important;transition:none!important}}.li-rq-option:hover{border-color:var(--li-report, #7b61ff)}.li-rq-option.li-rq-option--correct{color:var(--li-correct, #1e8a2e)}.li-rq-option.li-rq-option--selected{border-color:var(--li-report, #7b61ff);background:#7b61ff14;box-shadow:inset 3px 0 0 var(--li-report, #7b61ff)}.li-rq-check{font-weight:700;color:var(--li-correct, #1e8a2e)}.li-rq-option-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.li-rq-option-text ::ng-deep p{margin:0}.li-rq-option-text ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-rq-option-count{flex:0 0 auto;font-weight:700}.li-rq-people{min-width:0}.li-rq-people-list{max-height:360px;margin:0;padding:0 4px 0 0;overflow-y:auto;list-style:none}.li-rq-person{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-rq-person{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-rq-person:last-child{border-bottom:0}.li-rq-people-loading,.li-rq-people-empty{display:flex;align-items:center;justify-content:center;gap:8px;margin:16px 0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-rq-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-rq-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-rq-people-error{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;margin:16px 0;font-size:13px;color:var(--li-error, #b3261e)}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain;max-height:64px}\n"] }]
        }], propDecorators: { question: [{
                type: Input
            }], report: [{
                type: Input
            }], respondentsLoader: [{
                type: Input
            }], labels: [{
                type: Input
            }], reportAction: [{
                type: Output
            }] } });

/**
 * The Reports tab (screens spec §2.5). The server decides whether a run has ended (the store's status can lag, as
 * on a fresh page load), so the report loads whenever the tab opens outside a live run, and the view follows the
 * load: while live, a pointer to the Question Deck; then loading, the report, or its error; a load refused as
 * "not ended yet" (notEnded) shows the empty state. With nothing loaded: ENDED offers Retry, any other status the
 * empty state. Without a report API: "not available" once ENDED, else the empty state.
 */
function liReportsView(status, available, loading, error, report, notEnded = false) {
    if (status === 'LIVE' || status === 'PAUSED') {
        return 'live';
    }
    if (!available) {
        return status === 'ENDED' ? 'unavailable' : 'waiting';
    }
    if (loading) {
        return 'loading';
    }
    if (report) {
        return 'report';
    }
    if (error) {
        return notEnded ? 'waiting' : 'error';
    }
    // ended with nothing loading and no report: no load is under way, so offer Retry rather than a spinner
    return status === 'ENDED' ? 'error' : 'waiting';
}
/**
 * The Reports tab body (screens spec §2.5): "QUESTION BY QUESTION" and one sb-uic-li-report-question per form
 * question, in form order; a question the report lacks shows 0 responses. The coordinator owns the loading and
 * passes its state in; this piece only shows it.
 */
class LiReportsComponent {
    constructor(_icons) {
        this.status = null;
        /** the host can load a report (LI_PLAY_HOST.getReport) */
        this.available = true;
        this.loading = false;
        this.error = false;
        this.report = null;
        /** the form's questions, in form order */
        this.questions = [];
        /** null: Who responded is hidden */
        this.respondentsLoader = null;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        /** the load error's own text (a refusal such as "too many requests"); null: labels.reportsFailed */
        this.errorText = null;
        /** the last load was refused because the run has not ended: shows the empty state, not an error */
        this.notEnded = false;
        /** why the last download (the tab row's Download report) failed; null: it did not */
        this.downloadError = null;
        /** Retry after "Couldn't load the report" */
        this.retry = new EventEmitter();
        /** the Question Deck link while the run is live */
        this.openDeck = new EventEmitter();
        /** a card's drill-down action, for telemetry */
        this.reportAction = new EventEmitter();
        this.view = 'waiting';
        /** "Live now: see {deck}" around its link */
        this.liveHint = { before: '', after: '' };
        this.byIndex = new Map();
    }
    ngOnChanges() {
        this.view = liReportsView(this.status, this.available, this.loading, this.error, this.report, this.notEnded);
        const parts = (this.labels.reportsLive || '').split('{deck}');
        this.liveHint = { before: parts[0] || '', after: parts.slice(1).join('') };
        this.byIndex = new Map();
        const questions = this.report && Array.isArray(this.report.questions) ? this.report.questions : [];
        questions.forEach(question => {
            if (question && typeof question.questionIndex === 'number') {
                this.byIndex.set(question.questionIndex, question);
            }
        });
    }
    /** the report's numbers for a form question; null when it did not run */
    reportFor(index) {
        return this.byIndex.get(index) || null;
    }
    trackByIndex(_index, question) {
        return question.index;
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportsComponent, deps: [{ token: LiIcons }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiReportsComponent, isStandalone: false, selector: "sb-uic-li-reports", inputs: { status: "status", available: "available", loading: "loading", error: "error", report: "report", questions: "questions", respondentsLoader: "respondentsLoader", labels: "labels", errorText: "errorText", notEnded: "notEnded", downloadError: "downloadError" }, outputs: { retry: "retry", openDeck: "openDeck", reportAction: "reportAction" }, usesOnChanges: true, ngImport: i0, template: "<section class=\"li-reports\" [attr.data-view]=\"view\">\n  <p *ngIf=\"downloadError\" class=\"li-reports-download-error\" role=\"alert\">{{ downloadError }}</p>\n  <ng-container [ngSwitch]=\"view\">\n    <p *ngSwitchCase=\"'waiting'\" class=\"li-reports-state li-reports-waiting\">\n      <mat-icon aria-hidden=\"true\">bar_chart</mat-icon>\n      <span>{{ labels.reportsBeforeEnd }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'live'\" class=\"li-reports-state li-reports-live\">\n      <mat-icon aria-hidden=\"true\">sensors</mat-icon>\n      <span>{{ liveHint.before }}<button type=\"button\" class=\"li-reports-link\"\n          (click)=\"openDeck.emit()\">{{ labels.tabDeck }}</button>{{ liveHint.after }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'unavailable'\" class=\"li-reports-state li-reports-unavailable\">\n      <mat-icon aria-hidden=\"true\">hourglass_empty</mat-icon>\n      <span>{{ labels.reportsUnavailable }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'loading'\" class=\"li-reports-state li-reports-loading\" role=\"status\">\n      <span class=\"li-reports-spinner\" aria-hidden=\"true\"></span>\n      <span>{{ labels.reportsLoading }}</span>\n    </p>\n\n    <div *ngSwitchCase=\"'error'\" class=\"li-reports-state li-reports-error\" role=\"alert\">\n      <mat-icon aria-hidden=\"true\">error_outline</mat-icon>\n      <span>{{ errorText || labels.reportsFailed }}</span>\n      <button type=\"button\" class=\"li-btn li-reports-retry\" (click)=\"retry.emit()\">{{ labels.retry }}</button>\n    </div>\n\n    <ng-container *ngSwitchCase=\"'report'\">\n      <h2 class=\"li-reports-heading\">{{ labels.reportsHeading }}</h2>\n      <p *ngIf=\"!questions.length\" class=\"li-reports-state li-reports-empty\">{{ labels.noQuestions }}</p>\n      <ol *ngIf=\"questions.length\" class=\"li-reports-list\">\n        <li *ngFor=\"let question of questions; trackBy: trackByIndex\" class=\"li-reports-item\">\n          <sb-uic-li-report-question [question]=\"question\" [report]=\"reportFor(question.index)\"\n            [respondentsLoader]=\"respondentsLoader\" [labels]=\"labels\" (reportAction)=\"reportAction.emit($event)\">\n          </sb-uic-li-report-question>\n        </li>\n      </ol>\n    </ng-container>\n  </ng-container>\n</section>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-reports{display:flex;flex-direction:column;gap:var(--li-gap, 16px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-reports{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-reports-download-error{margin:0;font-size:13px;font-weight:600;color:var(--li-error, #b3261e)}.li-reports-heading{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;line-height:20px;letter-spacing:.08em;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-reports-list{display:flex;flex-direction:column;gap:var(--li-gap, 16px);margin:0;padding:0;list-style:none}.li-reports-state{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:320px;margin:0;padding:24px;border:1px dashed var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-size:15px;font-weight:600;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-reports-state .mat-icon{color:var(--li-report, #7b61ff)}.li-reports-error,.li-reports-error .mat-icon{color:var(--li-error, #b3261e)}button.li-reports-link{margin:0;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--li-report, #7b61ff);text-decoration:underline;cursor:pointer}.li-reports-spinner{color:var(--li-report, #7b61ff);box-sizing:border-box;display:inline-block;width:24px;height:24px;border:3px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-reports-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiReportQuestionComponent, selector: "sb-uic-li-report-question", inputs: ["question", "report", "respondentsLoader", "labels"], outputs: ["reportAction"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportsComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-reports', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<section class=\"li-reports\" [attr.data-view]=\"view\">\n  <p *ngIf=\"downloadError\" class=\"li-reports-download-error\" role=\"alert\">{{ downloadError }}</p>\n  <ng-container [ngSwitch]=\"view\">\n    <p *ngSwitchCase=\"'waiting'\" class=\"li-reports-state li-reports-waiting\">\n      <mat-icon aria-hidden=\"true\">bar_chart</mat-icon>\n      <span>{{ labels.reportsBeforeEnd }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'live'\" class=\"li-reports-state li-reports-live\">\n      <mat-icon aria-hidden=\"true\">sensors</mat-icon>\n      <span>{{ liveHint.before }}<button type=\"button\" class=\"li-reports-link\"\n          (click)=\"openDeck.emit()\">{{ labels.tabDeck }}</button>{{ liveHint.after }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'unavailable'\" class=\"li-reports-state li-reports-unavailable\">\n      <mat-icon aria-hidden=\"true\">hourglass_empty</mat-icon>\n      <span>{{ labels.reportsUnavailable }}</span>\n    </p>\n\n    <p *ngSwitchCase=\"'loading'\" class=\"li-reports-state li-reports-loading\" role=\"status\">\n      <span class=\"li-reports-spinner\" aria-hidden=\"true\"></span>\n      <span>{{ labels.reportsLoading }}</span>\n    </p>\n\n    <div *ngSwitchCase=\"'error'\" class=\"li-reports-state li-reports-error\" role=\"alert\">\n      <mat-icon aria-hidden=\"true\">error_outline</mat-icon>\n      <span>{{ errorText || labels.reportsFailed }}</span>\n      <button type=\"button\" class=\"li-btn li-reports-retry\" (click)=\"retry.emit()\">{{ labels.retry }}</button>\n    </div>\n\n    <ng-container *ngSwitchCase=\"'report'\">\n      <h2 class=\"li-reports-heading\">{{ labels.reportsHeading }}</h2>\n      <p *ngIf=\"!questions.length\" class=\"li-reports-state li-reports-empty\">{{ labels.noQuestions }}</p>\n      <ol *ngIf=\"questions.length\" class=\"li-reports-list\">\n        <li *ngFor=\"let question of questions; trackBy: trackByIndex\" class=\"li-reports-item\">\n          <sb-uic-li-report-question [question]=\"question\" [report]=\"reportFor(question.index)\"\n            [respondentsLoader]=\"respondentsLoader\" [labels]=\"labels\" (reportAction)=\"reportAction.emit($event)\">\n          </sb-uic-li-report-question>\n        </li>\n      </ol>\n    </ng-container>\n  </ng-container>\n</section>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-reports{display:flex;flex-direction:column;gap:var(--li-gap, 16px);font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-reports{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-reports-download-error{margin:0;font-size:13px;font-weight:600;color:var(--li-error, #b3261e)}.li-reports-heading{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:13px;font-weight:700;line-height:20px;letter-spacing:.08em;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-reports-list{display:flex;flex-direction:column;gap:var(--li-gap, 16px);margin:0;padding:0;list-style:none}.li-reports-state{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:320px;margin:0;padding:24px;border:1px dashed var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);font-size:15px;font-weight:600;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-reports-state .mat-icon{color:var(--li-report, #7b61ff)}.li-reports-error,.li-reports-error .mat-icon{color:var(--li-error, #b3261e)}button.li-reports-link{margin:0;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--li-report, #7b61ff);text-decoration:underline;cursor:pointer}.li-reports-spinner{color:var(--li-report, #7b61ff);box-sizing:border-box;display:inline-block;width:24px;height:24px;border:3px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-reports-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}\n"] }]
        }], ctorParameters: () => [{ type: LiIcons }], propDecorators: { status: [{
                type: Input
            }], available: [{
                type: Input
            }], loading: [{
                type: Input
            }], error: [{
                type: Input
            }], report: [{
                type: Input
            }], questions: [{
                type: Input
            }], respondentsLoader: [{
                type: Input
            }], labels: [{
                type: Input
            }], errorText: [{
                type: Input
            }], notEnded: [{
                type: Input
            }], downloadError: [{
                type: Input
            }], retry: [{
                type: Output
            }], openDeck: [{
                type: Output
            }], reportAction: [{
                type: Output
            }] } });

/**
 * "Download report": a button that opens a menu of the two CSV reports (Respondents, Question results); picking
 * one emits its type. The coordinator shows it in the tab row while Reports is open and does the download.
 */
class LiReportDownloadComponent {
    constructor(host, cdr, _icons) {
        this.host = host;
        this.cdr = cdr;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        /** the report being downloaded; the button waits meanwhile */
        this.downloading = null;
        /** no download now (the run is live) */
        this.disabled = false;
        /** a menu option */
        this.download = new EventEmitter();
        /** the menu is open */
        this.menuOpen = false;
        this.downloadTypes = LI_REPORT_DOWNLOAD_TYPES;
    }
    ngOnChanges() {
        if (this.disabled || this.downloading) {
            this.menuOpen = false;
        }
    }
    /** an option's label */
    downloadLabel(type) {
        return type === 'RESPONDENTS' ? this.labels.downloadRespondents : this.labels.downloadQuestionResults;
    }
    toggleMenu() {
        if (this.disabled || this.downloading) {
            return;
        }
        this.menuOpen = !this.menuOpen;
        if (this.menuOpen) {
            // the first option takes the focus, so the menu works from the keyboard
            setTimeout(() => this.focusItem(0));
        }
    }
    pick(type) {
        this.menuOpen = false;
        this.download.emit(type);
    }
    /** arrows move between the options; Escape closes the menu and gives the focus back to its button */
    onMenuKey(event) {
        const items = this.menuItems();
        const at = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            this.focusItem(((at < 0 ? 0 : at + step) + items.length) % items.length);
        }
        else if (event.key === 'Escape') {
            event.preventDefault();
            this.closeMenu(true);
        }
        else if (event.key === 'Tab') {
            this.closeMenu(false);
        }
    }
    onDocumentClick(event) {
        if (this.menuOpen && !this.host.nativeElement.contains(event.target)) {
            this.closeMenu(false);
        }
    }
    onEscape() {
        if (this.menuOpen) {
            this.closeMenu(true);
        }
    }
    closeMenu(focusButton) {
        this.menuOpen = false;
        this.cdr.markForCheck();
        if (focusButton) {
            const button = this.host.nativeElement.querySelector('.li-reports-download-btn');
            if (button) {
                button.focus();
            }
        }
    }
    menuItems() {
        return Array.from(this.host.nativeElement.querySelectorAll('.li-reports-download-item'));
    }
    focusItem(index) {
        const item = this.menuItems()[index];
        if (item) {
            item.focus();
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportDownloadComponent, deps: [{ token: i0.ElementRef }, { token: i0.ChangeDetectorRef }, { token: LiIcons }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiReportDownloadComponent, isStandalone: false, selector: "sb-uic-li-report-download", inputs: { labels: "labels", downloading: "downloading", disabled: "disabled" }, outputs: { download: "download" }, host: { listeners: { "document:click": "onDocumentClick($event)", "document:keydown.escape": "onEscape()" } }, usesOnChanges: true, ngImport: i0, template: "<div class=\"li-reports-download\">\n  <button type=\"button\" class=\"li-btn li-reports-download-btn\" aria-haspopup=\"menu\" [attr.aria-expanded]=\"menuOpen\"\n    [attr.aria-busy]=\"!!downloading\" [disabled]=\"disabled || !!downloading\" (click)=\"toggleMenu()\">\n    <span *ngIf=\"downloading\" class=\"li-reports-download-spinner\" aria-hidden=\"true\"></span>\n    <mat-icon *ngIf=\"!downloading\" svgIcon=\"li:file_download\" aria-hidden=\"true\"></mat-icon>\n    <span>{{ downloading ? labels.downloadPreparing : labels.downloadReport }}</span>\n    <mat-icon svgIcon=\"li:expand_more\" class=\"li-reports-download-caret\" [class.li-open]=\"menuOpen\"\n      aria-hidden=\"true\"></mat-icon>\n  </button>\n  <div *ngIf=\"menuOpen\" class=\"li-reports-download-menu\" role=\"menu\" [attr.aria-label]=\"labels.downloadReport\"\n    (keydown)=\"onMenuKey($event)\">\n    <button *ngFor=\"let type of downloadTypes\" type=\"button\" role=\"menuitem\" class=\"li-reports-download-item\"\n      [attr.data-type]=\"type\" (click)=\"pick(type)\">{{ downloadLabel(type) }}</button>\n  </div>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:inline-block;flex:0 0 auto}.li-reports-download{position:relative;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}.li-reports-download-caret{transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-reports-download-caret{animation:none!important;transition:none!important}}.li-reports-download-caret.li-open{transform:rotate(180deg)}.li-reports-download-spinner{color:currentColor;box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-reports-download-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-reports-download-menu{position:absolute;top:calc(100% + 4px);right:0;z-index:10;display:flex;flex-direction:column;min-width:100%;padding:4px 0;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:#fff;box-shadow:0 4px 12px #0000001f;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-reports-download-menu{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}button.li-reports-download-item{box-sizing:border-box;height:32px;margin:0;padding:0 14px;border:0;background:none;font-family:inherit;font-size:12px;font-weight:600;text-align:left;white-space:nowrap;color:var(--li-text, #1f1f1f);cursor:pointer}button.li-reports-download-item:hover,button.li-reports-download-item:focus-visible{background:#eef2fa;outline:none}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiReportDownloadComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-report-download', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-reports-download\">\n  <button type=\"button\" class=\"li-btn li-reports-download-btn\" aria-haspopup=\"menu\" [attr.aria-expanded]=\"menuOpen\"\n    [attr.aria-busy]=\"!!downloading\" [disabled]=\"disabled || !!downloading\" (click)=\"toggleMenu()\">\n    <span *ngIf=\"downloading\" class=\"li-reports-download-spinner\" aria-hidden=\"true\"></span>\n    <mat-icon *ngIf=\"!downloading\" svgIcon=\"li:file_download\" aria-hidden=\"true\"></mat-icon>\n    <span>{{ downloading ? labels.downloadPreparing : labels.downloadReport }}</span>\n    <mat-icon svgIcon=\"li:expand_more\" class=\"li-reports-download-caret\" [class.li-open]=\"menuOpen\"\n      aria-hidden=\"true\"></mat-icon>\n  </button>\n  <div *ngIf=\"menuOpen\" class=\"li-reports-download-menu\" role=\"menu\" [attr.aria-label]=\"labels.downloadReport\"\n    (keydown)=\"onMenuKey($event)\">\n    <button *ngFor=\"let type of downloadTypes\" type=\"button\" role=\"menuitem\" class=\"li-reports-download-item\"\n      [attr.data-type]=\"type\" (click)=\"pick(type)\">{{ downloadLabel(type) }}</button>\n  </div>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:inline-block;flex:0 0 auto}.li-reports-download{position:relative;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif)}.li-reports-download-caret{transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-reports-download-caret{animation:none!important;transition:none!important}}.li-reports-download-caret.li-open{transform:rotate(180deg)}.li-reports-download-spinner{color:currentColor;box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-reports-download-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-reports-download-menu{position:absolute;top:calc(100% + 4px);right:0;z-index:10;display:flex;flex-direction:column;min-width:100%;padding:4px 0;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:#fff;box-shadow:0 4px 12px #0000001f;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-reports-download-menu{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}button.li-reports-download-item{box-sizing:border-box;height:32px;margin:0;padding:0 14px;border:0;background:none;font-family:inherit;font-size:12px;font-weight:600;text-align:left;white-space:nowrap;color:var(--li-text, #1f1f1f);cursor:pointer}button.li-reports-download-item:hover,button.li-reports-download-item:focus-visible{background:#eef2fa;outline:none}\n"] }]
        }], ctorParameters: () => [{ type: i0.ElementRef }, { type: i0.ChangeDetectorRef }, { type: LiIcons }], propDecorators: { labels: [{
                type: Input
            }], downloading: [{
                type: Input
            }], disabled: [{
                type: Input
            }], download: [{
                type: Output
            }], onDocumentClick: [{
                type: HostListener,
                args: ['document:click', ['$event']]
            }], onEscape: [{
                type: HostListener,
                args: ['document:keydown.escape']
            }] } });

/** true when both name the same Live Interaction of the same batch session */
function liSameContext(a, b) {
    if (!a || !b) {
        return a === b;
    }
    return a.programId === b.programId && a.batchId === b.batchId && a.sessionId === b.sessionId && a.groupId === b.groupId;
}
const LI_COORDINATOR_TABS = ['lobby', 'deck', 'reports'];
/** a completed question's position: questionIndex (B14), else its questionId looked up in the form's ids */
function summaryIndex(summary, formIds) {
    if (typeof summary.questionIndex === 'number') {
        return summary.questionIndex;
    }
    return liQuestionIndexFromId(summary.questionId, formIds);
}
/** how often "1 min ago" is refreshed */
const LI_RELATIVE_TIME_TICK_MS = 30000;
/** how often the deck's "00:12 ago" times are refreshed while a question runs */
const LI_DECK_TICK_MS = 1000;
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
class LiCoordinatorComponent {
    /** the open tab, e.g. from ?tab=; anything else opens the lobby */
    set tab(value) {
        const given = LI_COORDINATOR_TABS.indexOf(value) >= 0;
        this.tabGiven = given;
        this.activeTab.set(given ? value : 'lobby');
        this.syncReport();
    }
    constructor(store, clock, stageChannel, dialog, snackBar, zone, telemetry, user, host, configInput, connectionFactory, runMemory) {
        this.store = store;
        this.clock = clock;
        this.stageChannel = stageChannel;
        this.dialog = dialog;
        this.snackBar = snackBar;
        this.zone = zone;
        this.telemetry = telemetry;
        this.user = user;
        this.host = host;
        /** which Live Interaction of which batch session */
        this.context = null;
        /** a tab was picked; the host may sync ?tab= */
        this.tabChange = new EventEmitter();
        /** back was confirmed (or nothing was running); the host navigates away */
        this.back = new EventEmitter();
        /** open or focus the stage tab: the header switch, or Display QR in Stage View */
        this.openStage = new EventEmitter();
        this.activeTab = signal('lobby', ...(ngDevMode ? [{ debugName: "activeTab" }] : []));
        this.group = signal(null, ...(ngDevMode ? [{ debugName: "group" }] : []));
        /** the read says this form's run in this batch session has ended */
        this.groupEnded = computed(() => {
            const group = this.group();
            return !!group && String(group.liveStatus || '').toUpperCase() === 'ENDED';
        }, ...(ngDevMode ? [{ debugName: "groupEnded" }] : []));
        /** the connect key (getRtsCode): the socket's and the stage channel's; not shown */
        this.rtsCode = signal(null, ...(ngDevMode ? [{ debugName: "rtsCode" }] : []));
        /** the batch session's 6-digit join code from validate, shown under the QR */
        this.joinCode = signal(null, ...(ngDevMode ? [{ debugName: "joinCode" }] : []));
        this.qrUrl = signal(null, ...(ngDevMode ? [{ debugName: "qrUrl" }] : []));
        /** Launch in flight: validate, the socket, then START_SESSION, until its reply */
        this.launching = signal(false, ...(ngDevMode ? [{ debugName: "launching" }] : []));
        /** a refresh found this tab's launched run and is rejoining it (no Launch, no START_SESSION) */
        this.rejoining = signal(false, ...(ngDevMode ? [{ debugName: "rejoining" }] : []));
        /** the join code could not be read */
        this.setupFailed = signal(false, ...(ngDevMode ? [{ debugName: "setupFailed" }] : []));
        this.tick = signal(0, ...(ngDevMode ? [{ debugName: "tick" }] : []));
        this.deckTick = signal(0, ...(ngDevMode ? [{ debugName: "deckTick" }] : []));
        // Question Deck
        /** the selected question (0-based): "Question n of N", the filled badge */
        this.cursor = signal(0, ...(ngDevMode ? [{ debugName: "cursor" }] : []));
        this.timerOn = signal(true, ...(ngDevMode ? [{ debugName: "timerOn" }] : []));
        this.timerSec = signal(30, ...(ngDevMode ? [{ debugName: "timerSec" }] : []));
        /** the deck request in flight (its button stays disabled until the reply) */
        this.pending = signal(null, ...(ngDevMode ? [{ debugName: "pending" }] : []));
        // Reports
        /** getReport is in flight */
        this.reportLoading = signal(false, ...(ngDevMode ? [{ debugName: "reportLoading" }] : []));
        /** the last getReport failed */
        this.reportError = signal(false, ...(ngDevMode ? [{ debugName: "reportError" }] : []));
        /** the ended run's report, once loaded */
        this.report = signal(null, ...(ngDevMode ? [{ debugName: "report" }] : []));
        /** the last getReport's refusal in words (too many requests); null: "Couldn't load the report" */
        this.reportErrorText = signal(null, ...(ngDevMode ? [{ debugName: "reportErrorText" }] : []));
        /** the last getReport was refused because the run has not ended: Reports shows its empty state */
        this.reportNotEnded = signal(false, ...(ngDevMode ? [{ debugName: "reportNotEnded" }] : []));
        /** the CSV report being downloaded */
        this.reportDownloading = signal(null, ...(ngDevMode ? [{ debugName: "reportDownloading" }] : []));
        /** why the last download failed */
        this.reportDownloadError = signal(null, ...(ngDevMode ? [{ debugName: "reportDownloadError" }] : []));
        /** the form's questions as the deck shows them */
        this.questions = computed(() => {
            const group = this.group();
            return (group && Array.isArray(group.questions) ? group.questions : []).map((question, index) => liPlayQuestionFrom(question, index));
        }, ...(ngDevMode ? [{ debugName: "questions" }] : []));
        /** the run is (or was) on this socket: the deck's controls, results and respondents show */
        this.launched = computed(() => this.store.status() === 'LIVE' || this.store.status() === 'PAUSED' || this.store.status() === 'ENDED', ...(ngDevMode ? [{ debugName: "launched" }] : []));
        /**
         * "Live interaction is yet to be launched": before Launch (no socket yet) and while the room is WAITING; not for a
         * run the read says has ended
         */
        this.deckNotLaunched = computed(() => !this.launched() && !this.ended(), ...(ngDevMode ? [{ debugName: "deckNotLaunched" }] : []));
        /** the not-launched hint around its View Lobby link */
        this.lobbyHint = computed(() => {
            const parts = this.labels.deckNotLaunchedHint.split('{lobby}');
            return { before: parts[0] || '', after: parts.slice(1).join('') };
        }, ...(ngDevMode ? [{ debugName: "lobbyHint" }] : []));
        /** by question index: Currently Showing (the live one), Completed, or nothing */
        this.statuses = computed(() => {
            const live = this.store.isRunning() ? this.store.pushIndex() : null;
            const completed = this.store.completedIndexes();
            return this.questions().map(question => question.index === live ? 'showing'
                : completed.indexOf(question.index) >= 0 ? 'completed' : null);
        }, ...(ngDevMode ? [{ debugName: "statuses" }] : []));
        /** the cursor is on the live (or, once ended, the last) question */
        this.cursorIsLive = computed(() => !!this.store.push() && this.store.pushIndex() === this.cursor(), ...(ngDevMode ? [{ debugName: "cursorIsLive" }] : []));
        /** what this page saw of the cursor question when it ran before (B14 / client memory) */
        this.cursorSummary = computed(() => {
            const cursor = this.cursor();
            const matches = this.store.pushes().filter(summary => summaryIndex(summary, this.store.formQuestionIds()) === cursor);
            return matches.length ? matches[matches.length - 1] : null;
        }, ...(ngDevMode ? [{ debugName: "cursorSummary" }] : []));
        this.cursorQuestion = computed(() => {
            const question = this.questions()[this.cursor()];
            if (question) {
                return question;
            }
            const push = this.store.push();
            return push && this.cursorIsLive() ? liPlayQuestionFromPush(push) : null;
        }, ...(ngDevMode ? [{ debugName: "cursorQuestion" }] : []));
        this.questionOfText = computed(() => {
            const total = this.questions().length;
            return this.labels.questionOf
                .replace('{n}', String(total ? Math.min(this.cursor() + 1, total) : 0))
                .replace('{total}', String(total));
        }, ...(ngDevMode ? [{ debugName: "questionOfText" }] : []));
        this.canPrev = computed(() => this.cursor() > 0, ...(ngDevMode ? [{ debugName: "canPrev" }] : []));
        this.canNext = computed(() => this.cursor() < this.questions().length - 1, ...(ngDevMode ? [{ debugName: "canNext" }] : []));
        this.primary = computed(() => {
            const busy = !!this.pending();
            if (this.cursorIsLive() && this.store.isRunning()) {
                return this.store.answersOpen()
                    ? { action: 'stop', label: this.labels.stop, disabled: busy }
                    : { action: 'resume', label: this.labels.resume, disabled: busy };
            }
            const completed = this.statuses()[this.cursor()] === 'completed';
            return {
                action: 'start',
                label: this.labels.start,
                disabled: busy || this.store.status() !== 'LIVE' || !this.questions()[this.cursor()] || completed,
            };
        }, ...(ngDevMode ? [{ debugName: "primary" }] : []));
        /**
         * graded single / multiple choice, live, not yet revealed (R9), and no longer taking answers: the coordinator
         * stopped them or the time ran out (closeOnTimer stops them at 0), so the key never shows while learners can answer
         */
        this.canReveal = computed(() => {
            const question = this.cursorQuestion();
            return this.store.isRunning() && this.cursorIsLive() && !!question && question.graded && !this.store.revealed()
                && !this.store.answersOpen() && !this.pending();
        }, ...(ngDevMode ? [{ debugName: "canReveal" }] : []));
        /** Close Session shows on the last question (R14, frame 9) */
        this.showCloseSession = computed(() => this.launched() && this.cursor() >= this.questions().length - 1, ...(ngDevMode ? [{ debugName: "showCloseSession" }] : []));
        /** Show live results applies to the live question */
        this.resultsToggleDisabled = computed(() => {
            if (!this.store.isRunning() || !this.store.push() || !!this.pending()) {
                return true;
            }
            return this.store.resultsShown() && !this.config.features.hideResults;
        }, ...(ngDevMode ? [{ debugName: "resultsToggleDisabled" }] : []));
        /** once shown, results cannot be hidden again without B12 */
        this.resultsOneWay = computed(() => this.store.resultsShown() && !this.config.features.hideResults, ...(ngDevMode ? [{ debugName: "resultsOneWay" }] : []));
        /** the respondents of the cursor question, with "00:12 ago" (B8) */
        this.respondentRows = computed(() => {
            this.deckTick();
            const now = this.clock.now();
            let people = [];
            if (this.cursorIsLive()) {
                people = this.store.respondents();
            }
            else if (this.cursorSummary()) {
                people = this.cursorSummary().respondents || [];
            }
            return people.map(person => ({ person, time: liElapsedAgo(person.joinedAt, now, this.labels) }));
        }, ...(ngDevMode ? [{ debugName: "respondentRows" }] : []));
        /** "{n} learners responded", without respondents (B8 off) */
        this.respondedCountText = computed(() => this.labels.respondedCount.replace('{n}', String(this.cardCounts().responded)), ...(ngDevMode ? [{ debugName: "respondedCountText" }] : []));
        this.cardCounts = computed(() => {
            if (this.cursorIsLive()) {
                return { responded: this.store.responded() };
            }
            const summary = this.cursorSummary();
            return { responded: summary && typeof summary.total === 'number' ? summary.total : 0 };
        }, ...(ngDevMode ? [{ debugName: "cardCounts" }] : []));
        /** the live results card for the cursor question: live, completed (read-only) or not run yet (empty bars) */
        this.card = computed(() => {
            this.deckTick();
            const question = this.cursorQuestion();
            const options = {
                labels: this.labels,
                endingSoonSec: this.config.endingSoonSec,
                clockOffset: this.clock.offsetMs,
                now: this.clock.now(),
                showNames: true,
            };
            if (this.cursorIsLive()) {
                return liLiveCardState(question, liLiveCardValues(this.store), options);
            }
            const base = liEmptyCardState(question, this.store.connected(), options);
            let timerSec;
            if (this.cursorSummary()) {
                const summary = this.cursorSummary();
                const correct = liCorrectIds(question ? question.options : [], summary.correct || null);
                Object.assign(base, {
                    responded: typeof summary.total === 'number' ? summary.total : 0,
                    status: { kind: 'completed', label: this.labels.completed },
                    results: summary.results || null,
                    revealed: !!summary.revealed,
                    correctIds: correct.length ? correct : base.correctIds,
                    textItems: liTextAnswerItems(summary.textAnswers || [], options.now, this.labels),
                    resultsClosed: true,
                });
                timerSec = undefined;
            }
            else {
                timerSec = this.timerOn() ? this.timerSec() : null;
                if (question && this.store.isRunning()) {
                    base.status = { kind: 'waiting', label: this.labels.preview };
                }
            }
            base.meta = liCardMeta(question, base.responded, timerSec, this.labels);
            return base;
        }, ...(ngDevMode ? [{ debugName: "card" }] : []));
        /**
         * When the selected question is not the one learners see: "Learners still see Q1. Press Start to show Q2." for a
         * question not run yet, "Q1 is completed. Learners still see Q3." for a completed one; null otherwise
         */
        this.cursorHint = computed(() => {
            if (!this.store.isRunning() || !this.store.push() || this.cursorIsLive()) {
                return null;
            }
            const live = this.store.pushIndex();
            if (live === null) {
                return null;
            }
            const template = this.statuses()[this.cursor()] === 'completed' ? this.labels.completedHint : this.labels.previewHint;
            return template.replace(/\{live\}/g, String(live + 1)).replace(/\{n\}/g, String(this.cursor() + 1));
        }, ...(ngDevMode ? [{ debugName: "cursorHint" }] : []));
        this.questionCount = computed(() => {
            const group = this.group();
            if (!group) {
                return null;
            }
            if (typeof group.questionCount === 'number') {
                return group.questionCount;
            }
            return group.questions ? group.questions.length : null;
        }, ...(ngDevMode ? [{ debugName: "questionCount" }] : []));
        /** the QR is sharp only while the run is LIVE or PAUSED */
        this.qrBlurred = computed(() => !this.store.isRunning(), ...(ngDevMode ? [{ debugName: "qrBlurred" }] : []));
        /**
         * The run has ended: SESSION_ENDED on the socket, or the question group read says ENDED (a run that ended before
         * this page opened, which LAUNCH would only be refused for), unless this socket has it running
         */
        this.ended = computed(() => {
            const status = this.store.status();
            return status === 'ENDED' || (this.groupEnded() && status !== 'LIVE' && status !== 'PAUSED');
        }, ...(ngDevMode ? [{ debugName: "ended" }] : []));
        /**
         * Launch is offered before any socket (it validates, then connects) and on an open room still WAITING (a START_SESSION
         * that failed); not while connecting, once running, or after the socket gave up (the banner's Retry reconnects)
         */
        this.canLaunch = computed(() => {
            if (!this.rtsCode() || this.launching() || this.ended()) {
                return false;
            }
            const connection = this.store.connection();
            if (connection === 'open') {
                return this.store.status() === 'WAITING';
            }
            return connection === 'idle';
        }, ...(ngDevMode ? [{ debugName: "canLaunch" }] : []));
        this.statusPill = computed(() => {
            if (this.ended()) {
                return { kind: 'ended', label: this.labels.ended };
            }
            switch (this.store.status()) {
                case 'WAITING': return { kind: 'waiting', label: this.labels.waiting };
                case 'LIVE': return { kind: 'live', label: this.labels.live };
                case 'PAUSED': return { kind: 'paused', label: this.labels.paused };
                case 'ENDED': return { kind: 'ended', label: this.labels.ended };
                // no socket yet (before Launch): not started
                default: return this.store.connection() === 'idle' ? { kind: 'waiting', label: this.labels.waiting } : null;
            }
        }, ...(ngDevMode ? [{ debugName: "statusPill" }] : []));
        this.banner = computed(() => {
            if (this.setupFailed() || this.store.connectionProblem() === 'UNREACHABLE') {
                return { tone: 'error', text: this.labels.unreachable, action: this.labels.retry };
            }
            if (this.store.connectionProblem() === 'FULL') {
                return { tone: 'error', text: this.labels.sessionFull, action: null };
            }
            if (this.store.connection() === 'reconnecting') {
                return { tone: 'warn', text: this.labels.reconnecting, action: null };
            }
            if (this.store.connection() === 'connecting') {
                return { tone: 'info', text: this.labels.connecting, action: null };
            }
            return null;
        }, ...(ngDevMode ? [{ debugName: "banner" }] : []));
        this.rows = computed(() => {
            this.tick();
            const now = this.clock.now();
            return this.store.participants().map(person => ({
                person,
                time: this.clock.relative(person.joinedAt, this.labels, now),
                chip: person.connected ? 'joined' : 'left',
                chipLabel: person.connected ? this.labels.joined : this.labels.left,
            }));
        }, ...(ngDevMode ? [{ debugName: "rows" }] : []));
        this.started = false;
        /** a tab was asked for (?tab=) or picked: a run that has ended then does not switch to Reports by itself */
        this.tabGiven = false;
        this.destroyed = false;
        this.subs = new Subscription();
        /** the work for the current context; dropped when the context changes */
        this.runSubs = new Subscription();
        /** bumped when the context changes, so replies for the old room are ignored */
        this.run = 0;
        /** Launch opened the socket: on its SESSION_STATE, START_SESSION if the room is WAITING */
        this.startOnOpen = false;
        /** the coordinator agreed to leave (or ended the run): later asks, e.g. the host's route guard, say yes at once */
        this.leaveApproved = false;
        this.tickTimer = null;
        this.lastPushId = null;
        this.deckTimer = null;
        /** the push and deadline this page last closed with reason TIMER */
        this.timerStoppedKey = null;
        /**
         * The deadline this page last asked for on the open push (a timer change while answers are open), so quick +10s add
         * up before the server's new endsAt comes back. Dropped on a new push, a resume, a stop or a failed change.
         */
        this.extendedEnd = null;
        /** Reports is open outside a live run: the report loads when this turns true */
        this.reportWanted = false;
        /** the run status syncReport last saw, to load again when the run ends with Reports open */
        this.reportStatus = null;
        this.reportSub = null;
        this.downloadSub = null;
        this.runMemory = runMemory || new LiRunMemory();
        this.config = resolveLiPlayConfig(configInput);
        this.labels = this.config.labels;
        this.tabs = [
            { key: 'lobby', label: this.labels.tabLobby },
            { key: 'deck', label: this.labels.tabDeck },
            { key: 'reports', label: this.labels.tabReports },
        ];
        this.timerSec.set(this.config.timer.defaultSec);
        // the server names questions by their stored id: the form says where each one is
        this.store.bindQuestionIds(() => this.questions().map(question => question.questionId));
        this.reportsAvailable = !!host && typeof host.getReport === 'function';
        this.downloadAvailable = this.reportsAvailable && !!host && typeof host.downloadReport === 'function';
        this.respondentsLoader = host && typeof host.getRespondents === 'function'
            ? (questionIndex, optionId) => this.loadRespondents(questionIndex, optionId)
            : null;
        // the deck's socket: COORDINATOR, as the signed-in user (query mode puts both in the URL)
        this.connection = (connectionFactory || liSocketConnectionFactory)({
            host, config: this.config, role: 'COORDINATOR', view: 'DECK', user: () => this.user.get(),
        });
        this.store.attach(this.connection);
        this.subs.add(this.store.errors$.subscribe(error => this.toast(error.message || error.code)));
        // after the store's own subscription, so the state already has the frame
        this.subs.add(this.connection.events$.subscribe(frame => {
            this.followLivePush(frame);
            this.syncReport();
            if (frame.event === 'SESSION_STATE') {
                this.onLaunchConnected();
            }
            this.rememberRun();
        }));
        this.subs.add(this.connection.closed$.subscribe(info => this.onLaunchClosed(info)));
    }
    ngOnChanges(changes) {
        const change = changes['context'];
        if (!change) {
            return;
        }
        if (this.started && !change.firstChange && !liSameContext(change.previousValue, change.currentValue)) {
            this.resetRun();
        }
        this.start();
    }
    ngOnInit() {
        this.start();
        // outside Angular, so the page counts as stable (tests, whenStable) between ticks
        this.zone.runOutsideAngular(() => {
            this.tickTimer = setInterval(() => this.zone.run(() => this.tick.update(value => value + 1)), LI_RELATIVE_TIME_TICK_MS);
            this.deckTimer = setInterval(() => {
                if (this.activeTab() === 'deck' && this.store.push() && this.store.isRunning()) {
                    this.zone.run(() => this.deckTick.update(value => value + 1));
                }
                this.closeOnTimer();
            }, LI_DECK_TICK_MS);
        });
    }
    ngOnDestroy() {
        this.destroyed = true;
        if (this.tickTimer) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
        }
        if (this.deckTimer) {
            clearInterval(this.deckTimer);
            this.deckTimer = null;
        }
        this.subs.unsubscribe();
        this.runSubs.unsubscribe();
        this.dropReportLoad();
        this.dropDownload();
        // leaving the page (not a refresh, which never gets here): nothing to rejoin
        this.runMemory.clear(this.rtsCode());
        this.connection.leave();
        this.store.detach();
        this.stageChannel.close();
    }
    /** a tab was picked: the header's tabs, or a link to one from the lobby or the deck (`from`, for telemetry) */
    /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
    currentUser() {
        return this.user.get();
    }
    selectTab(tab, from = 'header') {
        if (tab !== this.activeTab()) {
            this.telemetry.interact(from, liTabAction(tab));
            this.tabGiven = true;
            this.activeTab.set(tab);
            this.tabChange.emit(tab);
            this.syncReport();
        }
    }
    onViewChange(view) {
        if (view === 'stage') {
            this.telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewStage);
            this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'switch' });
        }
    }
    /** Display QR in Stage View: the host opens or focuses the stage tab, which is told to show the QR */
    displayQrInStage() {
        this.telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.displayQrStage);
        this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'qr' });
        this.stageChannel.post('SHOW_QR');
    }
    /** Back asks first while the run is live (R12); leaving sends LEAVE when the page is destroyed */
    onBack() {
        this.confirmLeave().subscribe(leave => {
            if (leave) {
                this.back.emit();
            }
        });
    }
    /**
     * Whether leaving now would drop a live run (LIVE, PAUSED, or a launch in flight) that the coordinator has not
     * agreed to leave. A host reads it for the browser's own refresh / close prompt (beforeunload).
     */
    get leaveNeedsConfirm() {
        return !this.leaveApproved && (this.store.isRunning() || this.launching());
    }
    /**
     * Asks before leaving a live run (R12), for Back and for a host's route guard (browser back, other navigation):
     * Stay; Leave (the run carries on while another coordinator is in it, otherwise it ends); or End for everyone
     * (END_SESSION). Emits true when the page may go. Without a live run, or once agreed, it says yes at once.
     */
    confirmLeave() {
        if (!this.leaveNeedsConfirm) {
            return of(true);
        }
        const run = this.run;
        return new Observable(subscriber => {
            const done = (leave) => {
                if (leave) {
                    this.leaveApproved = true;
                }
                subscriber.next(leave);
                subscriber.complete();
            };
            const sub = this.openDialog({
                iconName: 'warning',
                type: 'warning',
                description: this.labels.leaveConfirm,
                confirmLabel: this.labels.leaveConfirmYes,
                cancelLabel: this.labels.leaveStay,
                extraLabel: this.labels.leaveEndForAll,
            }).subscribe(result => {
                // Escape or a backdrop click stays, as Stay does
                this.telemetry.interact('leave-dialog', result === true ? LI_TELEMETRY_ACTIONS.leave
                    : result === 'extra' ? LI_TELEMETRY_ACTIONS.leaveEndAll : LI_TELEMETRY_ACTIONS.leaveStay);
                if (result !== 'extra') {
                    done(result === true);
                    return;
                }
                this.connection.request('END_SESSION', {}).then(() => done(true), (error) => {
                    if (run === this.run && !this.destroyed) {
                        this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed);
                    }
                    done(false);
                });
            });
            return () => sub.unsubscribe();
        });
    }
    /**
     * Launch Live Interaction: confirm, then validate (LAUNCH, DECK), open the socket with its pass and START_SESSION;
     * the button spins until the reply. On an open room still WAITING, only START_SESSION is sent again.
     */
    launch() {
        if (!this.canLaunch()) {
            return;
        }
        this.confirm(this.labels.launchConfirm, this.labels.launchConfirmYes, 'primary', 'play_circle').subscribe(confirmed => {
            if (confirmed && this.canLaunch()) {
                this.telemetry.interact('lobby', LI_TELEMETRY_ACTIONS.launch);
                if (this.store.connection() === 'open') {
                    this.startSession();
                }
                else {
                    this.validateAndConnect();
                }
            }
        });
    }
    viewReport() {
        this.selectTab('reports', 'lobby');
    }
    /** Download report waits while the run is live: the server refuses then */
    downloadDisabled() {
        const status = this.store ? this.store.status() : null;
        return status === 'LIVE' || status === 'PAUSED';
    }
    /** Retry after "Couldn't load the report" */
    retryReport() {
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRetry);
        this.loadReport();
    }
    /** a Download report option: the host fetches the CSV and the browser saves it; one download at a time */
    downloadReport(type) {
        const context = this.context;
        const host = this.host;
        if (this.destroyed || !context || !host || typeof host.downloadReport !== 'function' || this.reportDownloading()
            || this.downloadDisabled()) {
            return;
        }
        this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportDownload, { pageid: type });
        const run = this.run;
        this.reportDownloading.set(type);
        this.reportDownloadError.set(null);
        const done = (error, failed) => {
            if (run !== this.run || this.destroyed || this.reportDownloading() !== type) {
                return;
            }
            this.downloadSub = null;
            this.reportDownloading.set(null);
            this.reportDownloadError.set(failed ? this.reportRefusalText(error) || this.labels.downloadFailed : null);
        };
        try {
            this.downloadSub = host.downloadReport(context, type).pipe(take(1)).subscribe({
                error: error => done(error, true),
                complete: () => done(null, false),
            });
        }
        catch (error) {
            done(error, true);
        }
    }
    /** a report card's Who responded drill-down: telemetry only, the card loads its own respondents */
    onReportAction(event) {
        if (!event || typeof event.questionIndex !== 'number') {
            return;
        }
        const target = liQuestionTarget(event.questionIndex);
        switch (event.action) {
            case 'open':
                this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRespondentsOpen, { target });
                break;
            case 'close':
                this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRespondentsClose, { target });
                break;
            case 'option':
                this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportOption, { target, pageid: event.optionId });
                break;
            case 'retry':
                this.telemetry.interact('reports', LI_TELEMETRY_ACTIONS.reportRetry, { target, pageid: event.optionId });
                break;
        }
    }
    /** Retry after "Can't reach live service" */
    retry() {
        if (this.setupFailed() || !this.rtsCode()) {
            this.setupFailed.set(false);
            this.started = false;
            this.start();
            return;
        }
        this.connection.retry();
    }
    // Question Deck
    prev() {
        this.moveCursor(this.cursor() - 1, LI_TELEMETRY_ACTIONS.prev);
    }
    next() {
        this.moveCursor(this.cursor() + 1, LI_TELEMETRY_ACTIONS.next);
    }
    /** moves the cursor only; nothing is sent */
    selectQuestion(index) {
        this.moveCursor(index, LI_TELEMETRY_ACTIONS.selectQuestion);
    }
    /** Start pushes the cursor question; on the live question the same button stops and resumes its answers */
    onPrimary() {
        const primary = this.primary();
        if (primary.disabled) {
            return;
        }
        if (primary.action === 'start') {
            this.startQuestion();
            return;
        }
        const push = this.store.push();
        if (!push) {
            return;
        }
        this.telemetry.interact('question-deck', primary.action === 'stop' ? LI_TELEMETRY_ACTIONS.stopAnswers
            : LI_TELEMETRY_ACTIONS.resumeAnswers, { target: liQuestionTarget(this.cursor()) });
        if (primary.action === 'stop') {
            this.extendedEnd = null;
            this.deckRequest('STOP_ANSWERS', { pushId: push.pushId, reason: 'BY_COORDINATOR' });
        }
        else {
            const data = { pushId: push.pushId };
            if (this.timerOn()) {
                data.timerSec = this.timerSec();
            }
            this.extendedEnd = null;
            this.deckRequest('RESUME_ANSWERS', data, () => {
                this.store.setPushTimer(push.pushId, data.timerSec !== undefined ? data.timerSec : null);
            });
        }
    }
    /** Reveal Answer: the correct option turns green on every screen */
    reveal() {
        const push = this.store.push();
        if (this.canReveal() && push) {
            this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.revealAnswer);
            this.deckRequest('REVEAL_ANSWER', { pushId: push.pushId });
        }
    }
    /** Show live results on learners' device: on → SHOW_RESULTS; off → HIDE_RESULTS (B12 only) */
    toggleResults() {
        const push = this.store.push();
        if (this.resultsToggleDisabled() || !push) {
            return;
        }
        if (!this.store.resultsShown()) {
            this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.showResults);
            this.deckRequest('SHOW_RESULTS', { pushId: push.pushId });
        }
        else if (this.config.features.hideResults) {
            this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.hideResults);
            this.deckRequest('HIDE_RESULTS', { pushId: push.pushId });
        }
    }
    onTimerEnabled(enabled) {
        if (enabled !== this.timerOn()) {
            this.telemetry.interact('question-deck', enabled ? LI_TELEMETRY_ACTIONS.timerOn : LI_TELEMETRY_ACTIONS.timerOff);
        }
        const wasOn = this.timerOn();
        this.timerOn.set(enabled);
        if (enabled !== wasOn) {
            this.timerChanged(enabled ? null : 0);
        }
    }
    onTimerSeconds(seconds) {
        const { minSec, maxSec } = this.config.timer;
        const value = Math.min(maxSec, Math.max(minSec, seconds));
        if (value !== this.timerSec()) {
            this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.timerChange, { pageid: String(value) });
        }
        const previous = this.timerSec();
        this.timerSec.set(value);
        if (value !== previous && this.timerOn()) {
            this.timerChanged(value - previous);
        }
    }
    /** Close Session: confirm, then END_SESSION for everyone */
    closeSession() {
        if (!this.launched() || this.ended() || this.pending()) {
            return;
        }
        const run = this.run;
        this.confirm(this.labels.closeSessionConfirm, this.labels.closeSessionConfirmYes, 'warning', 'stop_circle')
            .subscribe(confirmed => {
            // the room may have changed while the dialog was open
            if (confirmed && run === this.run && !this.ended()) {
                this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.closeSession);
                this.deckRequest('END_SESSION', {});
            }
        });
    }
    trackByRespondent(_index, row) {
        return row.person.userId;
    }
    trackByTab(_index, tab) {
        return tab.key;
    }
    trackByUser(_index, row) {
        return row.person.userId;
    }
    start() {
        const context = this.context;
        if (this.started || this.destroyed || !context) {
            return;
        }
        this.started = true;
        this.telemetry.setContext(context);
        if (!this.group()) {
            this.runSubs.add(this.host.getQuestionGroup(context.programId, context.groupId).pipe(take(1)).subscribe({
                next: group => this.onGroup(group || null),
                error: () => this.group.set(null),
            }));
        }
        this.runSubs.add(this.host.getRtsCode(context).pipe(take(1)).subscribe({
            next: code => code ? this.onRtsCode(code) : this.setupFailed.set(true),
            error: () => this.setupFailed.set(true),
        }));
    }
    /** the form from the read; a run it says has ended opens on Reports, unless a tab was asked for */
    onGroup(group) {
        this.group.set(group);
        if (this.groupEnded() && this.ended() && !this.tabGiven && this.activeTab() === 'lobby') {
            this.activeTab.set('reports');
            this.tabChange.emit('reports');
            this.syncReport();
        }
    }
    onRtsCode(code) {
        if (this.destroyed) {
            return;
        }
        // the key only: the socket waits for Launch (validate first), and the QR comes with validate
        this.rtsCode.set(code);
        this.stageChannel.open(code);
        this.resumeFromMemory(code);
    }
    /**
     * After a refresh: the completed questions this tab saw come back (SESSION_STATE carries only the current one), and
     * a run this tab launched is rejoined at once, as the server waits for its coordinator (PAUSED) and resumes the
     * room when the deck reconnects. The room's state then comes from SESSION_STATE: LIVE / PAUSED carry on, ENDED
     * shows the end.
     */
    resumeFromMemory(code) {
        const memory = this.runMemory.read(code);
        if (!memory) {
            return;
        }
        this.store.restorePushes(memory.roomId, memory.pushes);
        if (memory.launched && this.store.connection() !== 'open' && !this.launching()) {
            this.rejoining.set(true);
            this.validateAndConnect();
        }
    }
    /**
     * Keeps the tab's memory of the run in step: launched while it is LIVE or PAUSED, with the completed questions;
     * forgotten once it has ended
     */
    rememberRun() {
        const code = this.rtsCode();
        const status = this.store.status();
        if (status === 'ENDED') {
            this.runMemory.clear(code);
            return;
        }
        if (status === 'LIVE' || status === 'PAUSED') {
            // what the deck shows read-only; the respondents' names stay out of the tab's storage
            const pushes = this.store.pushes().map(summary => {
                const kept = { ...summary };
                delete kept.respondents;
                return kept;
            });
            this.runMemory.write(code, { roomId: this.store.state().roomId, launched: true, pushes });
        }
    }
    /** Launch's validate (LAUNCH, DECK); on success the join code and QR, then the socket with that pass */
    validateAndConnect() {
        const code = this.rtsCode();
        if (!code) {
            return;
        }
        const run = this.run;
        this.launching.set(true);
        this.runSubs.add(this.host.join(code, { role: 'COORDINATOR', view: 'DECK' }).pipe(take(1)).subscribe({
            next: (join) => {
                if (run !== this.run || this.destroyed) {
                    return;
                }
                if (!join || !join.pass) {
                    this.launchFailed('');
                    return;
                }
                this.joinCode.set(join.rtsCode || null);
                if (join.qrImage) {
                    this.qrUrl.set(join.qrImage);
                }
                else {
                    this.runSubs.add(this.host.getQrImageUrl(join.rtsCode || code).pipe(take(1)).subscribe({
                        next: url => this.qrUrl.set(url || null),
                        error: () => this.qrUrl.set(null),
                    }));
                }
                this.startOnOpen = true;
                this.connection.connect(code, join);
            },
            error: (error) => {
                if (run === this.run && !this.destroyed) {
                    if (this.rejoining()) {
                        // the remembered run could not be rejoined (ended, or no longer ours): the lobby, with Launch, quietly
                        this.rejoining.set(false);
                        this.runMemory.clear(code);
                        this.startOnOpen = false;
                        this.launching.set(false);
                        return;
                    }
                    this.launchFailed(liValidateErrorMessage(error));
                }
            },
        }));
    }
    /** the socket Launch opened is in: start the room if it is still WAITING (another coordinator may have) */
    onLaunchConnected() {
        if (!this.startOnOpen) {
            return;
        }
        this.startOnOpen = false;
        this.rejoining.set(false);
        if (this.store.status() === 'WAITING') {
            this.startSession();
        }
        else {
            this.launching.set(false);
        }
    }
    /** the socket Launch opened could not get in (gave up, or a stop code): Launch is offered again */
    onLaunchClosed(info) {
        if (this.startOnOpen && info && !info.willRetry) {
            this.startOnOpen = false;
            this.launching.set(false);
            if (this.rejoining()) {
                this.rejoining.set(false);
                this.runMemory.clear(this.rtsCode());
            }
        }
    }
    launchFailed(message) {
        this.startOnOpen = false;
        this.launching.set(false);
        this.toast(message || this.labels.launchFailed);
    }
    /** another room: leave this one, clear what belongs to it, and start again */
    resetRun() {
        this.run += 1;
        this.runSubs.unsubscribe();
        this.runSubs = new Subscription();
        this.connection.leave();
        this.stageChannel.close();
        this.group.set(null);
        this.rtsCode.set(null);
        this.joinCode.set(null);
        this.qrUrl.set(null);
        this.setupFailed.set(false);
        this.launching.set(false);
        this.startOnOpen = false;
        this.store.reset();
        this.telemetry.setContext(null);
        this.started = false;
        this.cursor.set(0);
        this.pending.set(null);
        this.extendedEnd = null;
        this.lastPushId = null;
        this.leaveApproved = false;
        this.dropReportLoad();
        this.dropDownload();
        this.reportWanted = false;
        this.reportStatus = null;
        this.report.set(null);
        this.reportError.set(false);
        this.reportErrorText.set(null);
        this.reportNotEnded.set(false);
        this.reportLoading.set(false);
        this.reportDownloading.set(null);
        this.reportDownloadError.set(null);
    }
    /**
     * The report loads each time Reports opens, unless the run is LIVE or PAUSED (the server always refuses then).
     * The store's status is not trusted beyond that: on a fresh page nothing has connected, so the run may well have
     * ended; the server answers, and "not ended yet" shows the empty state. With the tab open, the report loads again
     * when the run turns ENDED and none is shown yet.
     */
    syncReport() {
        if (!this.store) {
            return;
        }
        const status = this.store.status();
        const wanted = this.activeTab() === 'reports' && status !== 'LIVE' && status !== 'PAUSED';
        const turnedOn = wanted && !this.reportWanted;
        const ended = wanted && !turnedOn && status === 'ENDED' && this.reportStatus !== 'ENDED' && !this.report();
        this.reportWanted = wanted;
        this.reportStatus = status;
        if (turnedOn || ended) {
            this.loadReport();
        }
    }
    /** getReport for this run; a newer load replaces one in flight */
    loadReport() {
        const context = this.context;
        const host = this.host;
        if (this.destroyed || !context || !host || typeof host.getReport !== 'function') {
            return;
        }
        this.dropReportLoad();
        const run = this.run;
        this.report.set(null);
        this.reportError.set(false);
        this.reportErrorText.set(null);
        this.reportNotEnded.set(false);
        this.reportDownloadError.set(null);
        this.reportLoading.set(true);
        const done = (report, failed, error) => {
            if (run !== this.run || this.destroyed || !this.reportLoading()) {
                return;
            }
            this.reportLoading.set(false);
            this.reportError.set(failed);
            this.reportNotEnded.set(failed && liReportRefusal(error) === 'NOT_ENDED');
            this.reportErrorText.set(failed ? this.reportRefusalText(error) : null);
            this.report.set(failed ? null : report || { questions: [] });
        };
        try {
            const roomId = this.store.state().roomId;
            const source = roomId ? host.getReport(context, roomId) : host.getReport(context);
            this.reportSub = source.pipe(take(1)).subscribe({
                next: report => done(report && Array.isArray(report.questions) ? report : { ...(report || {}), questions: [] }, false),
                error: error => done(null, true, error),
                // completed without a report: an empty one
                complete: () => done({ questions: [] }, false),
            });
        }
        catch (error) {
            done(null, true, error);
        }
    }
    /** a Reports call's refusal in the screen's words: not ended yet, or too many requests; null for any other error */
    reportRefusalText(error) {
        const refusal = liReportRefusal(error);
        if (refusal === 'NOT_ENDED') {
            return this.labels.reportNotEnded;
        }
        return refusal === 'TOO_MANY' ? this.labels.reportTooManyRequests : null;
    }
    dropDownload() {
        if (this.downloadSub) {
            this.downloadSub.unsubscribe();
            this.downloadSub = null;
        }
    }
    dropReportLoad() {
        if (this.reportSub) {
            this.reportSub.unsubscribe();
            this.reportSub = null;
        }
    }
    /** the host's respondents for this run's context */
    loadRespondents(questionIndex, optionId) {
        const context = this.context;
        const host = this.host;
        if (!context || !host || typeof host.getRespondents !== 'function') {
            return of([]);
        }
        return optionId === undefined ? host.getRespondents(context, questionIndex) : host.getRespondents(context, questionIndex, optionId);
    }
    /** PUSH_QUESTION for the cursor question, with the timer when it is on */
    startQuestion() {
        const index = this.cursor();
        const group = this.group();
        const question = group && group.questions ? group.questions[index] : undefined;
        if (!question) {
            return;
        }
        this.telemetry.interact('question-deck', LI_TELEMETRY_ACTIONS.pushQuestion, { target: liQuestionTarget(index) });
        const view = this.questions()[index];
        const timerSec = this.timerOn() ? this.timerSec() : null;
        const body = liPushQuestionBody(question, index, timerSec, this.questions().length);
        this.deckRequest('PUSH_QUESTION', body, reply => {
            const pushId = reply && reply.data && reply.data.pushId;
            this.extendedEnd = null;
            if (pushId !== undefined && pushId !== null) {
                // the reply may carry only pushId and endsAt: this page knows what it pushed
                this.store.annotatePush(String(pushId), {
                    questionId: body.questionId,
                    questionIndex: index,
                    type: view.type,
                    mode: view.mode,
                    text: view.text,
                    options: view.options,
                    maxChars: view.maxChars,
                    maxWords: view.maxWords,
                    timerSec,
                });
                this.lastPushId = String(pushId);
                this.cursor.set(index);
            }
        });
    }
    /** Prev / Next / a list row: the cursor moves (nothing is sent), and the move is raised with its new question */
    moveCursor(index, action) {
        const total = this.questions().length;
        if (total && index >= 0 && index < total) {
            if (index !== this.cursor()) {
                this.telemetry.interact('question-deck', action, { target: liQuestionTarget(index) });
            }
            this.cursor.set(index);
        }
    }
    /**
     * A timer change while answers are open applies to the live question at once, on every screen: +10 with 5 s left
     * leaves 15 s. deltaSec is the change in seconds; null when the timer was turned on (the full time from now), 0 when
     * it was turned off (no limit). The server has no UPDATE_TIMER (protocol §8), so it is RESUME_ANSWERS on the open
     * push, which sets endsAt and keeps the answers (ANSWERS_RESUMED to all); UPDATE_TIMER only with B7.
     */
    timerChanged(deltaSec) {
        const push = this.store.push();
        if (!push || !this.store.answersOpen() || this.store.status() !== 'LIVE') {
            return;
        }
        const now = this.clock.now();
        let timerSec = null;
        let total = null;
        if (this.timerOn()) {
            const pending = this.extendedEnd && this.extendedEnd.pushId === push.pushId ? this.extendedEnd : null;
            const end = pending ? pending.endMs : liToMillis(push.endsAt);
            if (deltaSec === null || end === null) {
                timerSec = this.timerSec();
                total = timerSec;
            }
            else {
                timerSec = Math.max(1, Math.ceil((end + deltaSec * 1000 - now) / 1000));
                const before = pending ? pending.totalSec : push.timerSec || this.timerSec() - deltaSec;
                total = Math.max(timerSec, before + deltaSec);
            }
            this.extendedEnd = { pushId: push.pushId, endMs: now + timerSec * 1000, totalSec: total };
        }
        else {
            this.extendedEnd = null;
        }
        const event = this.config.features.updateTimer ? 'UPDATE_TIMER' : 'RESUME_ANSWERS';
        const data = { pushId: push.pushId };
        if (timerSec !== null || event === 'UPDATE_TIMER') {
            data.timerSec = timerSec;
        }
        const run = this.run;
        this.connection.request(event, data)
            .then(() => {
            if (run === this.run) {
                this.store.setPushTimer(push.pushId, total);
            }
        })
            .catch((error) => {
            if (run === this.run && !this.destroyed) {
                this.extendedEnd = null;
                this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed);
            }
        });
    }
    /** one deck request at a time: its button is disabled until the reply; a failure toasts and enables it again */
    /**
     * The server keeps no question timer (cb-ext-rts-service protocol §8): when the countdown reaches 0 the coordinator
     * closes answers with STOP_ANSWERS reason TIMER, once per push and deadline (a resume with a new timer closes again).
     * Any tab; another coordinator's stop first is fine (the first close wins).
     */
    closeOnTimer() {
        const push = this.store.push();
        if (!push || !push.answersOpen || this.store.status() !== 'LIVE' || this.connection.role === 'PARTICIPANT') {
            return;
        }
        const left = this.clock.remaining(push.endsAt);
        const key = `${push.pushId}|${push.endsAt}`;
        if (left === null || left > 0 || this.timerStoppedKey === key) {
            return;
        }
        this.timerStoppedKey = key;
        this.connection.request('STOP_ANSWERS', { pushId: push.pushId, reason: 'TIMER' }).catch(() => undefined);
    }
    deckRequest(event, data, onOk) {
        const run = this.run;
        this.pending.set(event);
        this.connection.request(event, data).then(reply => {
            if (run !== this.run) {
                return;
            }
            this.pending.set(null);
            if (onOk) {
                onOk(reply);
            }
        }, (error) => {
            if (run !== this.run) {
                return;
            }
            this.pending.set(null);
            if (!this.destroyed) {
                this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.actionFailed);
            }
        });
    }
    /**
     * The cursor follows a new live question (another coordinator's push), and jumps to the live one whenever
     * SESSION_STATE rebuilds the page (a reconnect or a refresh)
     */
    followLivePush(frame) {
        if (frame.event === 'SESSION_STATE') {
            this.lastPushId = null;
        }
        const push = this.store.push();
        if (!push || push.pushId === this.lastPushId) {
            return;
        }
        const index = this.store.pushIndex();
        if (index === null) {
            return;
        }
        this.lastPushId = push.pushId;
        this.cursor.set(index);
    }
    startSession() {
        const run = this.run;
        this.launching.set(true);
        this.connection.request('START_SESSION', {}).then(() => {
            if (run === this.run) {
                this.launching.set(false);
            }
        }, (error) => {
            if (run !== this.run) {
                return;
            }
            this.launching.set(false);
            if (!this.destroyed) {
                this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.launchFailed);
            }
        });
    }
    confirm(description, yes, type, iconName) {
        return new Observable(subscriber => {
            const sub = this.openDialog({ iconName, type, description, confirmLabel: yes, cancelLabel: this.labels.cancel })
                .subscribe(result => {
                subscriber.next(result === true);
                subscriber.complete();
            });
            return () => sub.unsubscribe();
        });
    }
    /** the confirmation dialog; Escape or a backdrop click closes it with undefined */
    openDialog(data) {
        return new Observable(subscriber => {
            const ref = this.dialog.open(LiConfirmDialogComponent, { width: '420px', autoFocus: false, data });
            const sub = ref.afterClosed().pipe(take(1)).subscribe(result => {
                subscriber.next(result);
                subscriber.complete();
            });
            this.subs.add(sub);
            return () => sub.unsubscribe();
        });
    }
    toast(message) {
        if (message) {
            this.snackBar.open(message, undefined, { duration: 4000 });
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCoordinatorComponent, deps: [{ token: RtsSessionStore }, { token: LiClock }, { token: LiStageChannel }, { token: i1$1.MatDialog }, { token: i5.MatSnackBar }, { token: i0.NgZone }, { token: LiTelemetry }, { token: LiCurrentUser }, { token: LI_PLAY_HOST }, { token: LIVE_INTERACTION_PLAY_CONFIG, optional: true }, { token: LI_RTS_CONNECTION_FACTORY, optional: true }, { token: LI_RUN_MEMORY, optional: true }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiCoordinatorComponent, isStandalone: false, selector: "sb-uic-li-coordinator", inputs: { context: "context", tab: "tab" }, outputs: { tabChange: "tabChange", back: "back", openStage: "openStage" }, providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser], usesOnChanges: true, ngImport: i0, template: "<div class=\"li-coordinator\">\n  <sb-uic-li-play-header class=\"li-coordinator-header\" [title]=\"group()?.title || ''\" [questionCount]=\"questionCount()\"\n    [createdOn]=\"group()?.createdOn || null\" view=\"coordinator\" [showViewSwitch]=\"!ended()\" [labels]=\"labels\" (back)=\"onBack()\"\n    (viewChange)=\"onViewChange($event)\">\n  </sb-uic-li-play-header>\n\n  <div class=\"li-tabs-row\">\n    <nav class=\"li-tabs\" role=\"tablist\">\n      <button *ngFor=\"let item of tabs; trackBy: trackByTab\" type=\"button\" role=\"tab\" class=\"li-tab\"\n        [class.active]=\"activeTab() === item.key\" [attr.aria-selected]=\"activeTab() === item.key\"\n        (click)=\"selectTab(item.key)\">\n        {{ item.label }}\n      </button>\n    </nav>\n    <div class=\"li-tabs-actions\">\n      <sb-uic-li-report-download *ngIf=\"activeTab() === 'reports' && downloadAvailable\" class=\"li-report-download\"\n        [labels]=\"labels\" [downloading]=\"reportDownloading()\" [disabled]=\"downloadDisabled()\"\n        (download)=\"downloadReport($event)\">\n      </sb-uic-li-report-download>\n      <sb-uic-li-status-pill *ngIf=\"statusPill() as pill\" class=\"li-run-status\" [kind]=\"pill.kind\" [label]=\"pill.label\">\n      </sb-uic-li-status-pill>\n    </div>\n  </div>\n\n  <sb-uic-li-banner *ngIf=\"banner() as notice\" class=\"li-coordinator-banner\" [tone]=\"notice.tone\" [text]=\"notice.text\"\n    [actionLabel]=\"notice.action\" (action)=\"retry()\">\n  </sb-uic-li-banner>\n\n  <ng-container [ngSwitch]=\"activeTab()\">\n    <div *ngSwitchCase=\"'lobby'\" class=\"li-lobby\" role=\"tabpanel\">\n      <sb-uic-li-qr-panel class=\"li-lobby-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\" [code]=\"joinCode()\"\n        [codeLabel]=\"labels.joinCode\" [blurred]=\"qrBlurred()\" [ctaLabel]=\"ended() ? null : labels.launch\"\n        [ctaBusy]=\"launching()\" [ctaBusyLabel]=\"labels.launching\" [ctaDisabled]=\"!canLaunch()\"\n        [message]=\"ended() ? labels.sessionEnded : null\" [messageActionLabel]=\"labels.viewReport\"\n        [stageLabel]=\"labels.displayQr\" [stageNote]=\"ended() ? labels.sessionCompleted : null\" [stageDisabled]=\"!rtsCode()\" (cta)=\"launch()\" (stage)=\"displayQrInStage()\"\n        (messageAction)=\"viewReport()\">\n      </sb-uic-li-qr-panel>\n\n      <section class=\"li-lobby-people\">\n        <h2 class=\"li-lobby-heading\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon>\n          <span>{{ labels.usersJoined }}: <span class=\"li-lobby-count\" aria-live=\"polite\">{{ store.connected() }}</span></span>\n        </h2>\n        <p *ngIf=\"!rows().length\" class=\"li-lobby-empty\">{{ labels.noneJoined }}</p>\n        <ul *ngIf=\"rows().length\" class=\"li-lobby-list\">\n          <li *ngFor=\"let row of rows(); trackBy: trackByUser\" class=\"li-lobby-row\" [attr.data-user-id]=\"row.person.userId\">\n            <sb-uic-li-person-row [name]=\"row.person.name\" [subtitle]=\"row.person.designation || null\"\n              [avatarUrl]=\"row.person.avatarUrl || null\" [time]=\"row.time || null\" [chip]=\"row.chip\"\n              [chipLabel]=\"row.chipLabel\" [muted]=\"!row.person.connected\">\n            </sb-uic-li-person-row>\n          </li>\n        </ul>\n      </section>\n    </div>\n\n    <div *ngSwitchCase=\"'deck'\" class=\"li-deck\" role=\"tabpanel\">\n      <div class=\"li-deck-main\">\n        <sb-uic-li-banner *ngIf=\"deckNotLaunched()\" class=\"li-deck-banner li-deck-banner--waiting\" tone=\"info\">\n          <strong>{{ labels.deckNotLaunched }}</strong> {{ lobbyHint().before }}<button type=\"button\"\n            class=\"li-deck-link\" (click)=\"selectTab('lobby', 'question-deck')\">{{ labels.tabLobby }}</button>{{ lobbyHint().after }}\n        </sb-uic-li-banner>\n        <sb-uic-li-banner *ngIf=\"ended()\" class=\"li-deck-banner li-deck-banner--closed\" tone=\"ended\"\n          [text]=\"labels.sessionClosed\">\n        </sb-uic-li-banner>\n\n        <ng-container *ngIf=\"launched()\">\n          <div class=\"li-deck-controls\" role=\"toolbar\" [attr.aria-label]=\"labels.tabDeck\">\n            <button *ngIf=\"canPrev()\" type=\"button\" class=\"li-btn li-deck-prev\" (click)=\"prev()\">\n              <mat-icon aria-hidden=\"true\">chevron_left</mat-icon>{{ labels.prev }}\n            </button>\n            <button type=\"button\" class=\"li-btn li-deck-next\" [disabled]=\"!canNext()\" (click)=\"next()\">\n              {{ labels.next }}<mat-icon aria-hidden=\"true\">chevron_right</mat-icon>\n            </button>\n            <button type=\"button\" class=\"li-btn li-btn-primary li-deck-primary\" [attr.data-action]=\"primary().action\"\n              [disabled]=\"primary().disabled\" (click)=\"onPrimary()\">\n              {{ primary().label }}\n            </button>\n            <button type=\"button\" class=\"li-btn li-deck-reveal\" [disabled]=\"!canReveal()\" (click)=\"reveal()\">\n              {{ labels.revealAnswer }}\n            </button>\n            <button *ngIf=\"showCloseSession()\" type=\"button\" class=\"li-btn li-deck-close\"\n              [disabled]=\"ended() || !!pending()\" (click)=\"closeSession()\">\n              {{ labels.closeSession }}\n            </button>\n            <span class=\"li-deck-spacer\"></span>\n            <sb-uic-li-timer-control class=\"li-deck-timer\" [enabled]=\"timerOn()\" [seconds]=\"timerSec()\"\n              [step]=\"config.timer.stepSec\" [min]=\"config.timer.minSec\" [max]=\"config.timer.maxSec\"\n              [disabled]=\"!store.isRunning()\" [labels]=\"labels\" (enabledChange)=\"onTimerEnabled($event)\"\n              (secondsChange)=\"onTimerSeconds($event)\">\n            </sb-uic-li-timer-control>\n          </div>\n\n          <div class=\"li-deck-show\">\n            <div class=\"li-deck-show-text\">\n              <p class=\"li-deck-show-title\">{{ labels.showResults }}</p>\n              <p class=\"li-deck-show-hint\">{{ resultsOneWay() ? labels.showResultsOneWay : labels.showResultsHint }}</p>\n            </div>\n            <button type=\"button\" class=\"li-switch li-deck-show-toggle\" role=\"switch\" [attr.aria-label]=\"labels.showResults\"\n              [attr.aria-checked]=\"store.resultsShown()\" [class.li-switch--on]=\"store.resultsShown()\"\n              [disabled]=\"resultsToggleDisabled()\" (click)=\"toggleResults()\">\n              <span class=\"li-switch-knob\" aria-hidden=\"true\"></span>\n            </button>\n          </div>\n\n          <sb-uic-li-banner *ngIf=\"cursorHint() as hint\" class=\"li-deck-banner li-deck-banner--preview\" tone=\"info\"\n            [text]=\"hint\"></sb-uic-li-banner>\n\n          <sb-uic-li-live-results-card class=\"li-deck-card\" [state]=\"card()\" [labels]=\"labels\">\n          </sb-uic-li-live-results-card>\n        </ng-container>\n\n        <section class=\"li-deck-questions\">\n          <h2 class=\"li-deck-heading\">{{ labels.questionsHeading }}</h2>\n          <p *ngIf=\"!questions().length\" class=\"li-deck-empty\">{{ labels.noQuestions }}</p>\n          <sb-uic-li-question-list *ngIf=\"questions().length\" [questions]=\"questions()\" [cursor]=\"cursor()\"\n            [statuses]=\"statuses()\" [labels]=\"labels\" (questionSelect)=\"selectQuestion($event)\">\n          </sb-uic-li-question-list>\n        </section>\n      </div>\n\n      <aside class=\"li-deck-panel\">\n        <span class=\"li-deck-chip\">{{ questionOfText() }}</span>\n        <h2 class=\"li-deck-panel-heading\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon>\n          <span>{{ labels.participants }}</span>\n        </h2>\n        <div *ngIf=\"cursorQuestion() as question\" class=\"li-deck-panel-question\" [innerHTML]=\"question.text\"></div>\n        <ng-container *ngIf=\"launched()\">\n          <ng-container *ngIf=\"config.features.respondents; else respondedOnly\">\n            <p *ngIf=\"!respondentRows().length\" class=\"li-deck-panel-empty\">{{ labels.noResponses }}</p>\n            <ul *ngIf=\"respondentRows().length\" class=\"li-deck-respondents\" aria-live=\"polite\">\n              <li *ngFor=\"let row of respondentRows(); trackBy: trackByRespondent\" class=\"li-deck-respondent\"\n                [attr.data-user-id]=\"row.person.userId\">\n                <sb-uic-li-person-row [name]=\"row.person.name\" [subtitle]=\"row.person.designation || null\"\n                  [avatarUrl]=\"row.person.avatarUrl || null\" [time]=\"row.time || null\">\n                </sb-uic-li-person-row>\n              </li>\n            </ul>\n          </ng-container>\n          <ng-template #respondedOnly>\n            <p class=\"li-deck-responded-count\" aria-live=\"polite\">{{ respondedCountText() }}</p>\n          </ng-template>\n        </ng-container>\n      </aside>\n    </div>\n\n    <sb-uic-li-reports *ngSwitchDefault class=\"li-reports-tab\" role=\"tabpanel\" [status]=\"store.status()\"\n      [available]=\"reportsAvailable\" [loading]=\"reportLoading()\" [error]=\"reportError()\" [report]=\"report()\"\n      [questions]=\"questions()\" [respondentsLoader]=\"respondentsLoader\" [labels]=\"labels\" [errorText]=\"reportErrorText()\"\n      [notEnded]=\"reportNotEnded()\" [downloadError]=\"reportDownloadError()\" (retry)=\"retryReport()\"\n      (openDeck)=\"selectTab('deck', 'reports')\" (reportAction)=\"onReportAction($event)\">\n    </sb-uic-li-reports>\n  </ng-container>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block;min-height:100%;background:var(--li-page-bg, #f5f7fa)}.li-coordinator{box-sizing:border-box;display:flex;flex-direction:column;gap:var(--li-gap, 16px);max-width:1440px;margin:0 auto;padding:20px 24px 32px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-tabs-row{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--li-border, #e0e4ea)}.li-tabs-actions{display:flex;flex:0 0 auto;align-items:center;gap:12px}.li-tabs{display:flex;gap:4px;overflow-x:auto}.li-tab{position:relative;height:40px;margin:0;padding:0 16px;border:0;background:transparent;font-family:inherit;font-size:14px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6));white-space:nowrap;cursor:pointer;transition-property:color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-tab{animation:none!important;transition:none!important}}.li-tab:after{content:\"\";position:absolute;right:12px;bottom:-1px;left:12px;height:3px;border-radius:3px 3px 0 0;background:transparent;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-tab:after{animation:none!important;transition:none!important}}.li-tab.active{color:var(--li-primary, #1b4ca1)}.li-tab.active:after{background:var(--li-primary, #1b4ca1)}.li-tab:hover:not(.active){color:var(--li-text, #1f1f1f)}.li-lobby{display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,2fr);gap:var(--li-gap, 16px);min-height:480px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-lobby{animation:none!important;transition:none!important}}@media(max-width:900px){.li-lobby{grid-template-columns:minmax(0,1fr)}}.li-lobby-people{box-sizing:border-box;display:flex;flex-direction:column;min-height:0;max-height:640px;padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-lobby-heading{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-lobby-heading .mat-icon{color:var(--li-primary, #1b4ca1)}.li-lobby-empty{margin:24px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-lobby-list{flex:1 1 auto;min-height:0;margin:0;padding:0;overflow-y:auto;list-style:none}.li-lobby-row{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-lobby-row{animation:none!important;transition:none!important}}.li-lobby-row:last-child{border-bottom:0}.li-deck{display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,1fr);align-items:start;gap:var(--li-gap, 16px);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-deck{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}@media(max-width:1000px){.li-deck{grid-template-columns:minmax(0,1fr)}}.li-deck-main{display:flex;flex-direction:column;gap:var(--li-gap, 16px);min-width:0}button.li-deck-link{margin:0;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--li-primary, #1b4ca1);text-decoration:underline;cursor:pointer}.li-deck-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-spacer{flex:1 1 auto}button.li-btn.li-deck-close{border-color:var(--li-live, #d93025);color:var(--li-live, #d93025)}button.li-btn.li-deck-close:hover:not(:disabled){background:var(--li-live-bg, #fdecea)}.li-deck-hint{margin:-8px 0 0;font-size:12px;text-align:right;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-deck-show{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 16px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-show-title{margin:0;font-size:14px;font-weight:700;line-height:20px}.li-deck-show-hint{margin:2px 0 0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}button.li-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;margin:0;padding:0;border:0;border-radius:10px;background:#b0b7c3;cursor:pointer;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch{animation:none!important;transition:none!important}}button.li-switch .li-switch-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px #0003;transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch .li-switch-knob{animation:none!important;transition:none!important}}button.li-switch.li-switch--on{background:var(--li-primary, #1b4ca1)}button.li-switch.li-switch--on .li-switch-knob{transform:translate(16px)}button.li-switch:disabled{cursor:default;opacity:.55}.li-deck-questions{display:flex;flex-direction:column;gap:10px}.li-deck-heading,.li-deck-panel-heading{display:flex;align-items:center;gap:8px;margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-deck-heading .mat-icon,.li-deck-panel-heading .mat-icon{color:var(--li-primary, #1b4ca1)}.li-deck-empty,.li-deck-panel-empty,.li-deck-responded-count{margin:12px 0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-deck-panel{position:sticky;top:16px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 32px);padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-chip{align-self:flex-start;padding:4px 10px;border-radius:var(--li-radius-pill, 999px);background:var(--li-primary-soft, #e8eef8);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1)}.li-deck-panel-question{font-size:14px;font-weight:600;line-height:20px;display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow-wrap:anywhere}.li-deck-panel-question ::ng-deep p{margin:0}.li-deck-panel-question ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-deck-respondents{flex:1 1 auto;min-height:0;margin:0;padding:0;overflow-y:auto;list-style:none}.li-deck-respondent{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-deck-respondent{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-deck-respondent:last-child{border-bottom:0}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "directive", type: i1.NgSwitchDefault, selector: "[ngSwitchDefault]" }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiStatusPillComponent, selector: "sb-uic-li-status-pill", inputs: ["kind", "label", "count"] }, { kind: "component", type: LiPersonRowComponent, selector: "sb-uic-li-person-row", inputs: ["name", "subtitle", "avatarUrl", "time", "chip", "chipLabel", "idText", "muted"] }, { kind: "component", type: LiQrPanelComponent, selector: "sb-uic-li-qr-panel", inputs: ["imageUrl", "qrAlt", "code", "codeLabel", "blurred", "ctaLabel", "ctaBusy", "ctaBusyLabel", "ctaDisabled", "message", "messageActionLabel", "stageLabel", "stageDisabled", "stageNote"], outputs: ["cta", "stage", "messageAction"] }, { kind: "component", type: LiBannerComponent, selector: "sb-uic-li-banner", inputs: ["tone", "text", "actionLabel", "actionDisabled"], outputs: ["action"] }, { kind: "component", type: LiPlayHeaderComponent, selector: "sb-uic-li-play-header", inputs: ["title", "questionCount", "createdOn", "view", "showBack", "showViewSwitch", "labels"], outputs: ["back", "viewChange"] }, { kind: "component", type: LiTimerControlComponent, selector: "sb-uic-li-timer-control", inputs: ["enabled", "seconds", "step", "min", "max", "disabled", "labels"], outputs: ["enabledChange", "secondsChange"] }, { kind: "component", type: LiLiveResultsCardComponent, selector: "sb-uic-li-live-results-card", inputs: ["state", "labels", "showHint", "large"] }, { kind: "component", type: LiQuestionListComponent, selector: "sb-uic-li-question-list", inputs: ["questions", "cursor", "statuses", "expandable", "labels"], outputs: ["questionSelect"] }, { kind: "component", type: LiReportsComponent, selector: "sb-uic-li-reports", inputs: ["status", "available", "loading", "error", "report", "questions", "respondentsLoader", "labels", "errorText", "notEnded", "downloadError"], outputs: ["retry", "openDeck", "reportAction"] }, { kind: "component", type: LiReportDownloadComponent, selector: "sb-uic-li-report-download", inputs: ["labels", "downloading", "disabled"], outputs: ["download"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiCoordinatorComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-coordinator', changeDetection: ChangeDetectionStrategy.OnPush, providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser], standalone: false, template: "<div class=\"li-coordinator\">\n  <sb-uic-li-play-header class=\"li-coordinator-header\" [title]=\"group()?.title || ''\" [questionCount]=\"questionCount()\"\n    [createdOn]=\"group()?.createdOn || null\" view=\"coordinator\" [showViewSwitch]=\"!ended()\" [labels]=\"labels\" (back)=\"onBack()\"\n    (viewChange)=\"onViewChange($event)\">\n  </sb-uic-li-play-header>\n\n  <div class=\"li-tabs-row\">\n    <nav class=\"li-tabs\" role=\"tablist\">\n      <button *ngFor=\"let item of tabs; trackBy: trackByTab\" type=\"button\" role=\"tab\" class=\"li-tab\"\n        [class.active]=\"activeTab() === item.key\" [attr.aria-selected]=\"activeTab() === item.key\"\n        (click)=\"selectTab(item.key)\">\n        {{ item.label }}\n      </button>\n    </nav>\n    <div class=\"li-tabs-actions\">\n      <sb-uic-li-report-download *ngIf=\"activeTab() === 'reports' && downloadAvailable\" class=\"li-report-download\"\n        [labels]=\"labels\" [downloading]=\"reportDownloading()\" [disabled]=\"downloadDisabled()\"\n        (download)=\"downloadReport($event)\">\n      </sb-uic-li-report-download>\n      <sb-uic-li-status-pill *ngIf=\"statusPill() as pill\" class=\"li-run-status\" [kind]=\"pill.kind\" [label]=\"pill.label\">\n      </sb-uic-li-status-pill>\n    </div>\n  </div>\n\n  <sb-uic-li-banner *ngIf=\"banner() as notice\" class=\"li-coordinator-banner\" [tone]=\"notice.tone\" [text]=\"notice.text\"\n    [actionLabel]=\"notice.action\" (action)=\"retry()\">\n  </sb-uic-li-banner>\n\n  <ng-container [ngSwitch]=\"activeTab()\">\n    <div *ngSwitchCase=\"'lobby'\" class=\"li-lobby\" role=\"tabpanel\">\n      <sb-uic-li-qr-panel class=\"li-lobby-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\" [code]=\"joinCode()\"\n        [codeLabel]=\"labels.joinCode\" [blurred]=\"qrBlurred()\" [ctaLabel]=\"ended() ? null : labels.launch\"\n        [ctaBusy]=\"launching()\" [ctaBusyLabel]=\"labels.launching\" [ctaDisabled]=\"!canLaunch()\"\n        [message]=\"ended() ? labels.sessionEnded : null\" [messageActionLabel]=\"labels.viewReport\"\n        [stageLabel]=\"labels.displayQr\" [stageNote]=\"ended() ? labels.sessionCompleted : null\" [stageDisabled]=\"!rtsCode()\" (cta)=\"launch()\" (stage)=\"displayQrInStage()\"\n        (messageAction)=\"viewReport()\">\n      </sb-uic-li-qr-panel>\n\n      <section class=\"li-lobby-people\">\n        <h2 class=\"li-lobby-heading\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon>\n          <span>{{ labels.usersJoined }}: <span class=\"li-lobby-count\" aria-live=\"polite\">{{ store.connected() }}</span></span>\n        </h2>\n        <p *ngIf=\"!rows().length\" class=\"li-lobby-empty\">{{ labels.noneJoined }}</p>\n        <ul *ngIf=\"rows().length\" class=\"li-lobby-list\">\n          <li *ngFor=\"let row of rows(); trackBy: trackByUser\" class=\"li-lobby-row\" [attr.data-user-id]=\"row.person.userId\">\n            <sb-uic-li-person-row [name]=\"row.person.name\" [subtitle]=\"row.person.designation || null\"\n              [avatarUrl]=\"row.person.avatarUrl || null\" [time]=\"row.time || null\" [chip]=\"row.chip\"\n              [chipLabel]=\"row.chipLabel\" [muted]=\"!row.person.connected\">\n            </sb-uic-li-person-row>\n          </li>\n        </ul>\n      </section>\n    </div>\n\n    <div *ngSwitchCase=\"'deck'\" class=\"li-deck\" role=\"tabpanel\">\n      <div class=\"li-deck-main\">\n        <sb-uic-li-banner *ngIf=\"deckNotLaunched()\" class=\"li-deck-banner li-deck-banner--waiting\" tone=\"info\">\n          <strong>{{ labels.deckNotLaunched }}</strong> {{ lobbyHint().before }}<button type=\"button\"\n            class=\"li-deck-link\" (click)=\"selectTab('lobby', 'question-deck')\">{{ labels.tabLobby }}</button>{{ lobbyHint().after }}\n        </sb-uic-li-banner>\n        <sb-uic-li-banner *ngIf=\"ended()\" class=\"li-deck-banner li-deck-banner--closed\" tone=\"ended\"\n          [text]=\"labels.sessionClosed\">\n        </sb-uic-li-banner>\n\n        <ng-container *ngIf=\"launched()\">\n          <div class=\"li-deck-controls\" role=\"toolbar\" [attr.aria-label]=\"labels.tabDeck\">\n            <button *ngIf=\"canPrev()\" type=\"button\" class=\"li-btn li-deck-prev\" (click)=\"prev()\">\n              <mat-icon aria-hidden=\"true\">chevron_left</mat-icon>{{ labels.prev }}\n            </button>\n            <button type=\"button\" class=\"li-btn li-deck-next\" [disabled]=\"!canNext()\" (click)=\"next()\">\n              {{ labels.next }}<mat-icon aria-hidden=\"true\">chevron_right</mat-icon>\n            </button>\n            <button type=\"button\" class=\"li-btn li-btn-primary li-deck-primary\" [attr.data-action]=\"primary().action\"\n              [disabled]=\"primary().disabled\" (click)=\"onPrimary()\">\n              {{ primary().label }}\n            </button>\n            <button type=\"button\" class=\"li-btn li-deck-reveal\" [disabled]=\"!canReveal()\" (click)=\"reveal()\">\n              {{ labels.revealAnswer }}\n            </button>\n            <button *ngIf=\"showCloseSession()\" type=\"button\" class=\"li-btn li-deck-close\"\n              [disabled]=\"ended() || !!pending()\" (click)=\"closeSession()\">\n              {{ labels.closeSession }}\n            </button>\n            <span class=\"li-deck-spacer\"></span>\n            <sb-uic-li-timer-control class=\"li-deck-timer\" [enabled]=\"timerOn()\" [seconds]=\"timerSec()\"\n              [step]=\"config.timer.stepSec\" [min]=\"config.timer.minSec\" [max]=\"config.timer.maxSec\"\n              [disabled]=\"!store.isRunning()\" [labels]=\"labels\" (enabledChange)=\"onTimerEnabled($event)\"\n              (secondsChange)=\"onTimerSeconds($event)\">\n            </sb-uic-li-timer-control>\n          </div>\n\n          <div class=\"li-deck-show\">\n            <div class=\"li-deck-show-text\">\n              <p class=\"li-deck-show-title\">{{ labels.showResults }}</p>\n              <p class=\"li-deck-show-hint\">{{ resultsOneWay() ? labels.showResultsOneWay : labels.showResultsHint }}</p>\n            </div>\n            <button type=\"button\" class=\"li-switch li-deck-show-toggle\" role=\"switch\" [attr.aria-label]=\"labels.showResults\"\n              [attr.aria-checked]=\"store.resultsShown()\" [class.li-switch--on]=\"store.resultsShown()\"\n              [disabled]=\"resultsToggleDisabled()\" (click)=\"toggleResults()\">\n              <span class=\"li-switch-knob\" aria-hidden=\"true\"></span>\n            </button>\n          </div>\n\n          <sb-uic-li-banner *ngIf=\"cursorHint() as hint\" class=\"li-deck-banner li-deck-banner--preview\" tone=\"info\"\n            [text]=\"hint\"></sb-uic-li-banner>\n\n          <sb-uic-li-live-results-card class=\"li-deck-card\" [state]=\"card()\" [labels]=\"labels\">\n          </sb-uic-li-live-results-card>\n        </ng-container>\n\n        <section class=\"li-deck-questions\">\n          <h2 class=\"li-deck-heading\">{{ labels.questionsHeading }}</h2>\n          <p *ngIf=\"!questions().length\" class=\"li-deck-empty\">{{ labels.noQuestions }}</p>\n          <sb-uic-li-question-list *ngIf=\"questions().length\" [questions]=\"questions()\" [cursor]=\"cursor()\"\n            [statuses]=\"statuses()\" [labels]=\"labels\" (questionSelect)=\"selectQuestion($event)\">\n          </sb-uic-li-question-list>\n        </section>\n      </div>\n\n      <aside class=\"li-deck-panel\">\n        <span class=\"li-deck-chip\">{{ questionOfText() }}</span>\n        <h2 class=\"li-deck-panel-heading\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon>\n          <span>{{ labels.participants }}</span>\n        </h2>\n        <div *ngIf=\"cursorQuestion() as question\" class=\"li-deck-panel-question\" [innerHTML]=\"question.text\"></div>\n        <ng-container *ngIf=\"launched()\">\n          <ng-container *ngIf=\"config.features.respondents; else respondedOnly\">\n            <p *ngIf=\"!respondentRows().length\" class=\"li-deck-panel-empty\">{{ labels.noResponses }}</p>\n            <ul *ngIf=\"respondentRows().length\" class=\"li-deck-respondents\" aria-live=\"polite\">\n              <li *ngFor=\"let row of respondentRows(); trackBy: trackByRespondent\" class=\"li-deck-respondent\"\n                [attr.data-user-id]=\"row.person.userId\">\n                <sb-uic-li-person-row [name]=\"row.person.name\" [subtitle]=\"row.person.designation || null\"\n                  [avatarUrl]=\"row.person.avatarUrl || null\" [time]=\"row.time || null\">\n                </sb-uic-li-person-row>\n              </li>\n            </ul>\n          </ng-container>\n          <ng-template #respondedOnly>\n            <p class=\"li-deck-responded-count\" aria-live=\"polite\">{{ respondedCountText() }}</p>\n          </ng-template>\n        </ng-container>\n      </aside>\n    </div>\n\n    <sb-uic-li-reports *ngSwitchDefault class=\"li-reports-tab\" role=\"tabpanel\" [status]=\"store.status()\"\n      [available]=\"reportsAvailable\" [loading]=\"reportLoading()\" [error]=\"reportError()\" [report]=\"report()\"\n      [questions]=\"questions()\" [respondentsLoader]=\"respondentsLoader\" [labels]=\"labels\" [errorText]=\"reportErrorText()\"\n      [notEnded]=\"reportNotEnded()\" [downloadError]=\"reportDownloadError()\" (retry)=\"retryReport()\"\n      (openDeck)=\"selectTab('deck', 'reports')\" (reportAction)=\"onReportAction($event)\">\n    </sb-uic-li-reports>\n  </ng-container>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block;min-height:100%;background:var(--li-page-bg, #f5f7fa)}.li-coordinator{box-sizing:border-box;display:flex;flex-direction:column;gap:var(--li-gap, 16px);max-width:1440px;margin:0 auto;padding:20px 24px 32px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-tabs-row{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--li-border, #e0e4ea)}.li-tabs-actions{display:flex;flex:0 0 auto;align-items:center;gap:12px}.li-tabs{display:flex;gap:4px;overflow-x:auto}.li-tab{position:relative;height:40px;margin:0;padding:0 16px;border:0;background:transparent;font-family:inherit;font-size:14px;font-weight:600;color:var(--li-text-muted, rgba(0, 0, 0, .6));white-space:nowrap;cursor:pointer;transition-property:color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-tab{animation:none!important;transition:none!important}}.li-tab:after{content:\"\";position:absolute;right:12px;bottom:-1px;left:12px;height:3px;border-radius:3px 3px 0 0;background:transparent;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-tab:after{animation:none!important;transition:none!important}}.li-tab.active{color:var(--li-primary, #1b4ca1)}.li-tab.active:after{background:var(--li-primary, #1b4ca1)}.li-tab:hover:not(.active){color:var(--li-text, #1f1f1f)}.li-lobby{display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,2fr);gap:var(--li-gap, 16px);min-height:480px;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-lobby{animation:none!important;transition:none!important}}@media(max-width:900px){.li-lobby{grid-template-columns:minmax(0,1fr)}}.li-lobby-people{box-sizing:border-box;display:flex;flex-direction:column;min-height:0;max-height:640px;padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-lobby-heading{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-lobby-heading .mat-icon{color:var(--li-primary, #1b4ca1)}.li-lobby-empty{margin:24px 0;font-size:13px;text-align:center;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-lobby-list{flex:1 1 auto;min-height:0;margin:0;padding:0;overflow-y:auto;list-style:none}.li-lobby-row{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-lobby-row{animation:none!important;transition:none!important}}.li-lobby-row:last-child{border-bottom:0}.li-deck{display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,1fr);align-items:start;gap:var(--li-gap, 16px);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-deck{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}@media(max-width:1000px){.li-deck{grid-template-columns:minmax(0,1fr)}}.li-deck-main{display:flex;flex-direction:column;gap:var(--li-gap, 16px);min-width:0}button.li-deck-link{margin:0;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--li-primary, #1b4ca1);text-decoration:underline;cursor:pointer}.li-deck-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-spacer{flex:1 1 auto}button.li-btn.li-deck-close{border-color:var(--li-live, #d93025);color:var(--li-live, #d93025)}button.li-btn.li-deck-close:hover:not(:disabled){background:var(--li-live-bg, #fdecea)}.li-deck-hint{margin:-8px 0 0;font-size:12px;text-align:right;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-deck-show{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 16px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-show-title{margin:0;font-size:14px;font-weight:700;line-height:20px}.li-deck-show-hint{margin:2px 0 0;font-size:12px;line-height:16px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}button.li-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;margin:0;padding:0;border:0;border-radius:10px;background:#b0b7c3;cursor:pointer;transition-property:background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch{animation:none!important;transition:none!important}}button.li-switch .li-switch-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px #0003;transition-property:transform;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){button.li-switch .li-switch-knob{animation:none!important;transition:none!important}}button.li-switch.li-switch--on{background:var(--li-primary, #1b4ca1)}button.li-switch.li-switch--on .li-switch-knob{transform:translate(16px)}button.li-switch:disabled{cursor:default;opacity:.55}.li-deck-questions{display:flex;flex-direction:column;gap:10px}.li-deck-heading,.li-deck-panel-heading{display:flex;align-items:center;gap:8px;margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:16px;font-weight:700;line-height:24px}.li-deck-heading .mat-icon,.li-deck-panel-heading .mat-icon{color:var(--li-primary, #1b4ca1)}.li-deck-empty,.li-deck-panel-empty,.li-deck-responded-count{margin:12px 0;font-size:13px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-deck-panel{position:sticky;top:16px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 32px);padding:16px 20px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff)}.li-deck-chip{align-self:flex-start;padding:4px 10px;border-radius:var(--li-radius-pill, 999px);background:var(--li-primary-soft, #e8eef8);font-size:12px;font-weight:700;color:var(--li-primary, #1b4ca1)}.li-deck-panel-question{font-size:14px;font-weight:600;line-height:20px;display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow-wrap:anywhere}.li-deck-panel-question ::ng-deep p{margin:0}.li-deck-panel-question ::ng-deep img{max-width:100%;max-height:80px;object-fit:contain}.li-deck-respondents{flex:1 1 auto;min-height:0;margin:0;padding:0;overflow-y:auto;list-style:none}.li-deck-respondent{border-bottom:1px solid var(--li-border, #e0e4ea);animation:li-slide-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-deck-respondent{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-deck-respondent:last-child{border-bottom:0}\n"] }]
        }], ctorParameters: () => [{ type: RtsSessionStore }, { type: LiClock }, { type: LiStageChannel }, { type: i1$1.MatDialog }, { type: i5.MatSnackBar }, { type: i0.NgZone }, { type: LiTelemetry }, { type: LiCurrentUser }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [LI_PLAY_HOST]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LIVE_INTERACTION_PLAY_CONFIG]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LI_RTS_CONNECTION_FACTORY]
                }] }, { type: LiRunMemory, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LI_RUN_MEMORY]
                }] }], propDecorators: { context: [{
                type: Input
            }], tab: [{
                type: Input
            }], tabChange: [{
                type: Output
            }], back: [{
                type: Output
            }], openStage: [{
                type: Output
            }] } });

/**
 * The learner's "Leave the live session?" (learner spec §3.5): opened from the stage's Leave session, the PiP's ×, and
 * by the host for back / logout while joined. Closes with true for Leave session; Stay in session, × and Escape close
 * with false.
 */
class LiLeaveDialogComponent {
    constructor(dialogRef, data) {
        this.dialogRef = dialogRef;
        this.labels = (data && data.labels) || LI_PLAY_DEFAULT_LABELS;
    }
    close(leave) {
        this.dialogRef.close(leave);
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLeaveDialogComponent, deps: [{ token: i1$1.MatDialogRef }, { token: MAT_DIALOG_DATA }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiLeaveDialogComponent, isStandalone: false, selector: "sb-uic-li-leave-dialog", ngImport: i0, template: "<div class=\"li-leave\" role=\"alertdialog\" aria-labelledby=\"li-leave-title\" aria-describedby=\"li-leave-body\">\n  <button type=\"button\" class=\"li-leave-close\" [attr.aria-label]=\"labels.leaveDialogClose\" (click)=\"close(false)\">\n    <mat-icon aria-hidden=\"true\">close</mat-icon>\n  </button>\n  <span class=\"li-leave-icon\" aria-hidden=\"true\"><mat-icon>exit_to_app</mat-icon></span>\n  <h2 id=\"li-leave-title\" class=\"li-leave-title\">{{ labels.leaveDialogTitle }}</h2>\n  <p id=\"li-leave-body\" class=\"li-leave-body\">{{ labels.leaveDialogBody }}</p>\n  <div class=\"li-leave-actions\">\n    <button type=\"button\" class=\"li-leave-btn li-leave-btn--leave\" (click)=\"close(true)\">{{ labels.leaveDialogLeave }}</button>\n    <button type=\"button\" class=\"li-leave-btn li-leave-btn--stay\" cdkFocusInitial (click)=\"close(false)\">{{ labels.leaveDialogStay }}</button>\n  </div>\n</div>\n", styles: [".li-leave{position:relative;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 20px 20px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);text-align:center;color:var(--li-text, #1f1f1f)}.li-leave-close{position:absolute;top:4px;right:4px;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:pointer}.li-leave-close:hover{background:#0000000f}.li-leave-close:focus-visible{outline:2px solid var(--li-primary, #1b4ca1)}.li-leave-close .mat-icon{width:20px;height:20px;font-size:20px}.li-leave-icon{display:inline-flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:var(--li-error-bg, #fdecea);color:var(--li-error, #b3261e)}.li-leave-icon .mat-icon{width:28px;height:28px;font-size:28px}.li-leave-title{margin:4px 0 0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:18px;font-weight:700;line-height:26px}.li-leave-body{margin:0;font-size:14px;line-height:21px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-leave-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;width:100%;margin-top:8px}button.li-leave-btn{box-sizing:border-box;flex:1 1 140px;height:40px;margin:0;padding:0 20px;border-radius:20px;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}button.li-leave-btn:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}button.li-leave-btn--leave{border:1px solid var(--li-error, #b3261e);background:var(--li-surface, #ffffff);color:var(--li-error, #b3261e)}button.li-leave-btn--leave:hover{background:var(--li-error-bg, #fdecea)}button.li-leave-btn--stay{border:1px solid var(--li-primary, #1b4ca1);background:var(--li-primary, #1b4ca1);color:#fff}button.li-leave-btn--stay:hover{background:var(--li-primary-hover, #163f86)}\n"], dependencies: [{ kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLeaveDialogComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-leave-dialog', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-leave\" role=\"alertdialog\" aria-labelledby=\"li-leave-title\" aria-describedby=\"li-leave-body\">\n  <button type=\"button\" class=\"li-leave-close\" [attr.aria-label]=\"labels.leaveDialogClose\" (click)=\"close(false)\">\n    <mat-icon aria-hidden=\"true\">close</mat-icon>\n  </button>\n  <span class=\"li-leave-icon\" aria-hidden=\"true\"><mat-icon>exit_to_app</mat-icon></span>\n  <h2 id=\"li-leave-title\" class=\"li-leave-title\">{{ labels.leaveDialogTitle }}</h2>\n  <p id=\"li-leave-body\" class=\"li-leave-body\">{{ labels.leaveDialogBody }}</p>\n  <div class=\"li-leave-actions\">\n    <button type=\"button\" class=\"li-leave-btn li-leave-btn--leave\" (click)=\"close(true)\">{{ labels.leaveDialogLeave }}</button>\n    <button type=\"button\" class=\"li-leave-btn li-leave-btn--stay\" cdkFocusInitial (click)=\"close(false)\">{{ labels.leaveDialogStay }}</button>\n  </div>\n</div>\n", styles: [".li-leave{position:relative;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 20px 20px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);text-align:center;color:var(--li-text, #1f1f1f)}.li-leave-close{position:absolute;top:4px;right:4px;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--li-text-muted, rgba(0, 0, 0, .6));cursor:pointer}.li-leave-close:hover{background:#0000000f}.li-leave-close:focus-visible{outline:2px solid var(--li-primary, #1b4ca1)}.li-leave-close .mat-icon{width:20px;height:20px;font-size:20px}.li-leave-icon{display:inline-flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:var(--li-error-bg, #fdecea);color:var(--li-error, #b3261e)}.li-leave-icon .mat-icon{width:28px;height:28px;font-size:28px}.li-leave-title{margin:4px 0 0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:18px;font-weight:700;line-height:26px}.li-leave-body{margin:0;font-size:14px;line-height:21px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-leave-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;width:100%;margin-top:8px}button.li-leave-btn{box-sizing:border-box;flex:1 1 140px;height:40px;margin:0;padding:0 20px;border-radius:20px;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}button.li-leave-btn:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}button.li-leave-btn--leave{border:1px solid var(--li-error, #b3261e);background:var(--li-surface, #ffffff);color:var(--li-error, #b3261e)}button.li-leave-btn--leave:hover{background:var(--li-error-bg, #fdecea)}button.li-leave-btn--stay{border:1px solid var(--li-primary, #1b4ca1);background:var(--li-primary, #1b4ca1);color:#fff}button.li-leave-btn--stay:hover{background:var(--li-primary-hover, #163f86)}\n"] }]
        }], ctorParameters: () => [{ type: i1$1.MatDialogRef }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MAT_DIALOG_DATA]
                }] }] });
/** Opens the leave dialog; emits once: true to leave, false to stay (however it was closed) */
function liAskToLeave(dialog, labels) {
    const ref = dialog.open(LiLeaveDialogComponent, {
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
        autoFocus: false,
        data: { labels },
    });
    return ref.afterClosed().pipe(take(1), map(result => result === true));
}

// The learner side of a Live Interaction (LEARNER_OFFLINE_SESSION_SPEC.md §3.3 – §5): what the stage and the PiP show,
// what the learner sends, and the learner's data source.
const LI_LEARNER_HOST = new InjectionToken('LI_LEARNER_HOST');

const RUN_STATUSES = ['WAITING', 'LIVE', 'PAUSED', 'ENDED'];
/** the screens of a learner still in the live room */
const UNLOAD_WARN_SCREENS = [
    'connecting', 'not-started', 'waiting', 'question', 'recorded', 'results', 'revealed', 'times-up', 'reconnecting',
];
/**
 * The learner's one Live Interaction connection (LEARNER_OFFLINE_SESSION_SPEC.md §5.2). Provided once at the portal's
 * root, so it outlives the player route: the stage (sb-uic-li-participant) and the PiP (sb-uic-li-pip) read it; neither
 * owns the socket. One Live Interaction at a time.
 *
 * Before Join it asks the host for the run's status (B10) every statusPollMs; Join gets the join code, opens the socket
 * and follows it in its own RtsSessionStore. The learner's answers are kept here, so "Response recorded" survives a
 * reconnect even though the server's myAnswer is only {status} (B11).
 */
class LiLearnerSession {
    constructor(host, configInput, connectionFactory, injector) {
        this.clock = new LiClock();
        this.store = new RtsSessionStore(this.clock);
        this.contextSignal = signal(null, ...(ngDevMode ? [{ debugName: "contextSignal" }] : []));
        this.titleSignal = signal('', ...(ngDevMode ? [{ debugName: "titleSignal" }] : []));
        this.joinedSignal = signal(false, ...(ngDevMode ? [{ debugName: "joinedSignal" }] : []));
        this.onStageSignal = signal(false, ...(ngDevMode ? [{ debugName: "onStageSignal" }] : []));
        this.minimizedSignal = signal(false, ...(ngDevMode ? [{ debugName: "minimizedSignal" }] : []));
        this.preStatusSignal = signal(null, ...(ngDevMode ? [{ debugName: "preStatusSignal" }] : []));
        this.joinProblemSignal = signal(null, ...(ngDevMode ? [{ debugName: "joinProblemSignal" }] : []));
        this.codeProblemSignal = signal(null, ...(ngDevMode ? [{ debugName: "codeProblemSignal" }] : []));
        this.submissionSignal = signal(null, ...(ngDevMode ? [{ debugName: "submissionSignal" }] : []));
        this.expandSubject = new Subject();
        /** where Expand goes back to, as the host gave it */
        this.returnTo = null;
        /** the open Live Interaction, null when none */
        this.context = this.contextSignal.asReadonly();
        /** the form's title, for the PiP header */
        this.title = this.titleSignal.asReadonly();
        this.joined = this.joinedSignal.asReadonly();
        /** the stage is on screen (the PiP hides, unless minimized) */
        this.onStage = this.onStageSignal.asReadonly();
        /** the learner minimized the stage: the PiP shows even on the player */
        this.minimized = this.minimizedSignal.asReadonly();
        /** the status lookup's answer before Join (B10) */
        this.preStatus = this.preStatusSignal.asReadonly();
        this.joinProblem = this.joinProblemSignal.asReadonly();
        /** the last Join's code was refused (wrong code, or too many tries); cleared by the next Join */
        this.codeProblem = this.codeProblemSignal.asReadonly();
        /** this learner's answer to the live (or last) push */
        this.submission = this.submissionSignal.asReadonly();
        /** the live push as a question, without the answer key */
        this.question = computed(() => {
            const push = this.store.push();
            return push ? liPlayQuestionFromPush(push) : null;
        }, ...(ngDevMode ? [{ debugName: "question" }] : []));
        this.screen = computed(() => liLearnerScreen({
            open: !!this.contextSignal(),
            joined: this.joinedSignal(),
            statusLookup: this.statusLookup,
            preStatus: this.preStatusSignal(),
            joinProblem: this.joinProblemSignal(),
            state: this.store.state(),
            submission: this.submissionSignal(),
        }), ...(ngDevMode ? [{ debugName: "screen" }] : []));
        /** the coordinator dropped: the banner shows and the form is off */
        this.paused = computed(() => this.joinedSignal() && this.store.status() === 'PAUSED', ...(ngDevMode ? [{ debugName: "paused" }] : []));
        this.canAnswer = computed(() => {
            const push = this.store.push();
            return liCanAnswer(this.screen(), this.store.status(), this.submissionSignal(), push ? push.pushId : null);
        }, ...(ngDevMode ? [{ debugName: "canAnswer" }] : []));
        /**
         * Before Join only a status lookup knows the run is live; without one (the learner portal calls nothing before Join)
         * an opened, not joined Live Interaction has no PiP, so leaving its page shows nothing until the learner joins.
         */
        this.pipView = computed(() => this.joinedSignal() || this.statusLookup
            ? liPipView(this.screen(), this.joinedSignal()) : null, ...(ngDevMode ? [{ debugName: "pipView" }] : []));
        /** the PiP shows: a Live Interaction is open, it has something to say, and its stage is off screen or minimized */
        this.pipVisible = computed(() => !!this.contextSignal() && this.pipView() !== null
            && (!this.onStageSignal() || this.minimizedSignal()), ...(ngDevMode ? [{ debugName: "pipVisible" }] : []));
        /**
         * The learner is in a live room: refresh or closing the tab would drop them, so the host warns (beforeunload).
         * Not after the end, nor when the connection is lost, refused or full.
         */
        this.warnOnUnload = computed(() => this.joinedSignal()
            && UNLOAD_WARN_SCREENS.indexOf(this.screen()) >= 0, ...(ngDevMode ? [{ debugName: "warnOnUnload" }] : []));
        /** Expand: the host navigates back to the player at this Live Interaction (returnTo, or a route of its own) */
        this.expand$ = this.expandSubject.asObservable();
        this.connection = null;
        this.pollTimer = null;
        this.statusSub = null;
        this.codeSub = null;
        /** the 6-digit code the learner joined with; sent with every JOIN of this run (reconnects too) */
        this.joinCode = '';
        this.user = injector ? new LiCurrentUser(injector) : null;
        this.host = host;
        this.config = resolveLiPlayConfig(configInput);
        this.connectionFactory = connectionFactory || liSocketConnectionFactory;
        this.statusLookup = !!host && typeof host.getStatus === 'function';
    }
    /**
     * Open a Live Interaction on the stage. The same one again changes nothing; another one replaces it unless the
     * learner is joined to the current one ('busy': the stage asks first, then calls switchTo). returnTo is anything
     * the host wants back on Expand, e.g. the player URL at this resource.
     */
    open(ctx, title = '', returnTo = null) {
        const current = this.contextSignal();
        if (current && liSameContext(current, ctx)) {
            if (title) {
                this.titleSignal.set(title);
            }
            if (returnTo !== null && returnTo !== undefined) {
                this.returnTo = returnTo;
            }
            return 'same';
        }
        if (current && this.joinedSignal()) {
            return 'busy';
        }
        this.reset();
        this.contextSignal.set(ctx);
        this.titleSignal.set(title);
        this.returnTo = returnTo === undefined ? null : returnTo;
        this.startPolling();
        return 'opened';
    }
    /** leave the joined one, then open this one (after the learner confirmed) */
    switchTo(ctx, title = '', returnTo = null) {
        this.leave(true);
        this.open(ctx, title, returnTo);
    }
    /**
     * Join: the join code, then the socket. The stage shows connecting until SESSION_STATE. rtsCode is the coordinator's
     * 6-digit code (config.learnerJoinCode), sent with JOIN; a wrong one brings the learner back to Started with
     * codeProblem set.
     */
    join(rtsCode) {
        const ctx = this.contextSignal();
        if (!ctx || this.joinedSignal()) {
            return;
        }
        this.joinCode = (rtsCode || '').trim();
        this.stopPolling();
        this.joinedSignal.set(true);
        this.joinProblemSignal.set(null);
        this.codeProblemSignal.set(null);
        this.connectWithCode(ctx);
    }
    /**
     * Send the answer to the live question. Resolves with what the server said; a second submit for the same push, or
     * one the form would not allow, resolves with what is on record without sending.
     */
    submit(answer) {
        const push = this.store.push();
        const question = this.question();
        if (!push || !this.connection || !this.canAnswer() || !liAnswerValid(question, answer)) {
            return Promise.resolve(this.submissionSignal());
        }
        const sending = { pushId: push.pushId, status: 'SENDING', answer };
        this.submissionSignal.set(sending);
        return this.connection.request('SUBMIT_ANSWER', liSubmitAnswerBody(push, answer)).then(frame => this.settle(sending, liSubmissionResult(frame)), (error) => this.settle(sending, { status: 'NOT_RECORDED', reason: error && error.code ? error.code : 'ERROR' }));
    }
    /**
     * Leave (confirmed): LEAVE, close the socket. The stage goes back to Started → Join; forget (the PiP's ×, logout)
     * also closes the Live Interaction, so the PiP goes away.
     */
    leave(forget = false) {
        this.dropConnection(true);
        this.joinedSignal.set(false);
        this.submissionSignal.set(null);
        this.joinProblemSignal.set(null);
        if (forget) {
            this.reset();
            return;
        }
        if (this.contextSignal()) {
            this.startPolling();
        }
    }
    /**
     * The page is going (pagehide: the learner confirmed leaving, logged out, or closed the tab): send LEAVE while the
     * socket is still there. Best effort; a LEAVE that does not get out counts as a drop, which the server accepts.
     */
    leaveOnUnload() {
        if (this.joinedSignal() && this.connection) {
            this.leave();
        }
    }
    /** Rejoin after "Connection lost" */
    rejoin() {
        const ctx = this.contextSignal();
        if (!ctx || !this.joinedSignal()) {
            return;
        }
        this.joinProblemSignal.set(null);
        if (this.connection) {
            this.connection.retry();
        }
        else {
            this.connectWithCode(ctx);
        }
    }
    /** the stage is on screen (true) or gone (false); the PiP hides while it is */
    setOnStage(onStage) {
        this.onStageSignal.set(onStage);
    }
    /** the stage's Minimize: the run goes to the PiP while the learner stays on the page */
    minimize() {
        if (this.contextSignal()) {
            this.minimizedSignal.set(true);
        }
    }
    /** back to the full stage (the stage's Restore, or a stage opened again) */
    restore() {
        this.minimizedSignal.set(false);
    }
    /**
     * The PiP's Expand: back to the full stage. On the player (stage on screen, minimized) that is all; elsewhere the
     * host also navigates back (expand$).
     */
    expand() {
        const ctx = this.contextSignal();
        this.minimizedSignal.set(false);
        if (ctx) {
            this.expandSubject.next({ context: ctx, returnTo: this.returnTo });
        }
    }
    /** the ended run has been shown long enough: close it, so the PiP goes away */
    dismiss() {
        this.reset();
    }
    ngOnDestroy() {
        this.reset();
        this.store.ngOnDestroy();
        this.expandSubject.complete();
    }
    settle(sending, result) {
        const settled = { ...sending, ...result };
        // a newer push may have arrived meanwhile: only the answer to this push is updated
        const current = this.submissionSignal();
        if (current && current.pushId === sending.pushId) {
            this.submissionSignal.set(settled);
        }
        return settled;
    }
    connectWithCode(ctx) {
        this.cancelCode();
        let settled = false;
        const sub = this.host.getRtsCode(ctx).pipe(take(1)).subscribe({
            next: code => {
                settled = true;
                this.codeSub = null;
                if (!liSameContext(this.contextSignal(), ctx) || !this.joinedSignal()) {
                    return;
                }
                this.openConnection(code);
            },
            error: () => {
                settled = true;
                this.codeSub = null;
                this.joinProblemSignal.set('UNREACHABLE');
            },
        });
        // a host that answers synchronously has settled already: keep only a pending lookup
        if (!settled) {
            this.codeSub = sub;
        }
    }
    openConnection(code) {
        this.dropConnection(false);
        this.store.reset();
        // a refused join is final, not a reason to reconnect: not enrolled; not started yet or over (back to the status)
        const host = {
            join: (rtsCode, options) => this.host.join(rtsCode, this.withJoinCode(options)).pipe(catchError(error => {
                const refusal = liJoinRefusal(error);
                if (refusal) {
                    // closed first, so the connection does not schedule a reconnect for this error
                    if (this.connection) {
                        this.connection.close();
                    }
                    this.onJoinRefused(refusal);
                }
                return throwError(error);
            })),
        };
        // a learner's socket: PARTICIPANT, as the signed-in user (query mode puts both in the URL)
        const connection = this.connectionFactory({
            host, config: this.config, role: 'PARTICIPANT', user: () => this.user ? this.user.get() : null,
        });
        this.connection = connection;
        this.store.attach(connection);
        connection.connect(code);
    }
    /** the join options with this run's code, when the learner gave one */
    withJoinCode(options) {
        return this.joinCode ? { ...(options || {}), rtsCode: this.joinCode } : options;
    }
    /**
     * validate said no: not enrolled stays on screen; a wrong code (or too many tries) goes back to Started to enter it
     * again; not live / over goes back to the status before Join
     */
    onJoinRefused(refusal) {
        if (refusal === 'NOT_ENROLLED') {
            this.joinProblemSignal.set('NOT_ENROLLED');
            return;
        }
        this.dropConnection(false);
        this.joinedSignal.set(false);
        if (refusal === 'INVALID_CODE' || refusal === 'TOO_MANY') {
            this.codeProblemSignal.set(refusal);
            this.preStatusSignal.set('LIVE');
            this.startPolling();
            return;
        }
        if (refusal === 'NOT_LIVE' && !this.statusLookup) {
            // no lookup to wait on: back to Started (the code field), saying it has not started yet
            this.codeProblemSignal.set('NOT_LIVE');
            return;
        }
        this.preStatusSignal.set(refusal === 'ENDED' ? 'ENDED' : 'WAITING');
        if (refusal === 'NOT_LIVE') {
            this.startPolling();
        }
    }
    dropConnection(sendLeave) {
        this.cancelCode();
        const connection = this.connection;
        this.connection = null;
        if (connection) {
            this.store.detach();
            if (sendLeave) {
                connection.leave();
            }
            else {
                connection.close();
            }
        }
        this.store.reset();
    }
    startPolling() {
        this.stopPolling();
        if (!this.statusLookup) {
            return;
        }
        // the timer first: a lookup that answers ENDED at once must be able to stop it
        this.pollTimer = setInterval(() => this.lookUpStatus(), this.config.statusPollMs);
        this.lookUpStatus();
    }
    lookUpStatus() {
        const ctx = this.contextSignal();
        if (!ctx || this.joinedSignal() || !this.host.getStatus || this.statusSub) {
            return;
        }
        let settled = false;
        const sub = this.host.getStatus(ctx).pipe(take(1)).subscribe({
            next: status => {
                settled = true;
                this.statusSub = null;
                if (liSameContext(this.contextSignal(), ctx) && !this.joinedSignal() && RUN_STATUSES.indexOf(status) >= 0) {
                    this.preStatusSignal.set(status);
                    if (status === 'ENDED') {
                        // nothing more will change
                        this.stopPolling();
                    }
                }
            },
            // not enrolled is final (as on Join); any other failed lookup keeps the last answer and the next poll tries again
            error: error => {
                settled = true;
                this.statusSub = null;
                if (liJoinRefusal(error) === 'NOT_ENROLLED' && liSameContext(this.contextSignal(), ctx) && !this.joinedSignal()) {
                    this.joinProblemSignal.set('NOT_ENROLLED');
                    this.stopPolling();
                }
            },
        });
        // only a lookup still under way blocks the next poll
        if (!settled) {
            this.statusSub = sub;
        }
    }
    stopPolling() {
        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        if (this.statusSub) {
            this.statusSub.unsubscribe();
            this.statusSub = null;
        }
    }
    cancelCode() {
        if (this.codeSub) {
            this.codeSub.unsubscribe();
            this.codeSub = null;
        }
    }
    /** nothing open: no socket, no polling, no answers */
    reset() {
        this.stopPolling();
        this.dropConnection(this.joinedSignal());
        this.contextSignal.set(null);
        this.titleSignal.set('');
        this.returnTo = null;
        this.minimizedSignal.set(false);
        this.joinedSignal.set(false);
        this.preStatusSignal.set(null);
        this.joinProblemSignal.set(null);
        this.codeProblemSignal.set(null);
        this.joinCode = '';
        this.submissionSignal.set(null);
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLearnerSession, deps: [{ token: LI_LEARNER_HOST }, { token: LIVE_INTERACTION_PLAY_CONFIG, optional: true }, { token: LI_RTS_CONNECTION_FACTORY, optional: true }, { token: i0.Injector, optional: true }], target: i0.ɵɵFactoryTarget.Injectable }); }
    static { this.ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLearnerSession }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiLearnerSession, decorators: [{
            type: Injectable
        }], ctorParameters: () => [{ type: undefined, decorators: [{
                    type: Inject,
                    args: [LI_LEARNER_HOST]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LIVE_INTERACTION_PLAY_CONFIG]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LI_RTS_CONNECTION_FACTORY]
                }] }, { type: i0.Injector, decorators: [{
                    type: Optional
                }] }] });

let nextId = 0;
/**
 * The learner's answer form (learner spec §3.3, "Question open"): radio buttons for Single choice, checkboxes for
 * Multiple choice, a textarea with a counter for Open-ended, and one field for Word cloud: exactly one word, no
 * spaces (a space shows an error and keeps Submit off). Submit, or Enter in the word field, sends at once. Many
 * options scroll inside a fixed area. In review it shows the learner's answer read-only and, once the
 * answer key is revealed, marks the correct options and a wrong pick.
 *
 * The form resets when the push changes (pushId), so the same question pushed again starts empty.
 */
class LiAnswerInputComponent {
    constructor() {
        this.question = null;
        /** the push being answered; a new one empties the form */
        this.pushId = null;
        this.mode = 'answer';
        /** the form is off (paused, closed) */
        this.disabled = false;
        /** the answer is on its way */
        this.sending = false;
        /** review: the learner's answer */
        this.value = null;
        /** review, after the reveal: the correct option ids */
        this.correctIds = null;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        /** the button's text instead of answerSubmit, e.g. "Retry submit" or "Waiting for connection…" */
        this.submitLabel = null;
        this.submitted = new EventEmitter();
        /** unique per instance, for the radio group name and the ids */
        this.uid = `li-answer-${nextId += 1}`;
        this.selected = [];
        this.text = '';
        /** Word cloud: the typed word, as typed */
        this.draft = '';
        this.formKey = '';
    }
    ngOnChanges(changes) {
        if (changes['question'] || changes['pushId']) {
            const key = this.keyOf();
            if (key !== this.formKey) {
                this.formKey = key;
                this.clear();
            }
        }
    }
    get type() {
        return this.question ? this.question.type : '';
    }
    get isChoice() {
        return this.type === 'SINGLE' || this.type === 'MULTI';
    }
    get maxChars() {
        return this.question && this.question.maxChars ? this.question.maxChars : null;
    }
    /** under the word field: one word, how long */
    get wordsHint() {
        return this.labels.answerWordHintOne.replace('{max}', String(this.maxChars || LI_MAX_CHARS_LIMIT.WORD_CLOUD));
    }
    /** Word cloud: the typed answer has a space (or any blank) in it */
    get wordError() {
        return /\s/.test(this.draft) ? this.labels.answerWordNoSpaces : null;
    }
    get locked() {
        return this.disabled || this.sending || this.mode === 'review';
    }
    /** what Submit would send: the field of the question's type */
    get answer() {
        switch (this.type) {
            case 'SINGLE':
            case 'MULTI':
                return { choice: this.selected.slice() };
            case 'WORD_CLOUD':
                return { words: this.draft ? [this.draft] : [] };
            case 'TEXT':
                return { text: this.text };
            default:
                return {};
        }
    }
    get canSubmit() {
        return this.mode === 'answer' && !this.disabled && !this.sending && liAnswerValid(this.question, this.answer);
    }
    get charCount() {
        return this.labels.answerCharCount
            .replace('{n}', String(this.text.length))
            .replace('{max}', String(this.maxChars || ''));
    }
    /** review: each option with whether it was mine, correct, or a wrong pick */
    get optionViews() {
        const mine = this.value && this.value.choice ? this.value.choice : [];
        const correct = this.correctIds || [];
        const revealed = correct.length > 0;
        return (this.question ? this.question.options : []).map(option => {
            const isMine = mine.indexOf(option.id) >= 0;
            const isCorrect = correct.indexOf(option.id) >= 0;
            return { option, mine: isMine, correct: isCorrect, wrong: revealed && isMine && !isCorrect };
        });
    }
    /** review: the learner's words, or their text */
    get reviewWords() {
        return this.value && this.value.words ? this.value.words : [];
    }
    get reviewText() {
        return this.value && typeof this.value.text === 'string' ? this.value.text : '';
    }
    isSelected(id) {
        return this.selected.indexOf(id) >= 0;
    }
    pick(id) {
        if (!this.locked) {
            this.selected = [id];
        }
    }
    toggle(id) {
        if (this.locked) {
            return;
        }
        this.selected = this.isSelected(id) ? this.selected.filter(item => item !== id) : [...this.selected, id];
    }
    setText(value) {
        if (!this.locked) {
            this.text = this.maxChars ? value.slice(0, this.maxChars) : value;
        }
    }
    setDraft(value) {
        if (!this.locked) {
            this.draft = this.maxChars ? value.slice(0, this.maxChars) : value;
        }
    }
    /** Enter in the word field submits a valid word */
    onDraftKey(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.submit();
        }
    }
    /** an option image's alt: its text, or "Option {n}" for an image-only option */
    imageAlt(text, index) {
        return liOptionImageAlt(text, index, this.labels.optionImageAlt);
    }
    submit() {
        if (this.canSubmit) {
            this.submitted.emit(this.answer);
        }
    }
    trackByOption(_index, view) {
        return 'option' in view ? view.option.id : view.id;
    }
    keyOf() {
        const question = this.question;
        return question ? `${this.pushId || ''}|${question.index}|${question.questionId}|${question.type}` : '';
    }
    clear() {
        this.selected = [];
        this.text = '';
        this.draft = '';
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiAnswerInputComponent, deps: [], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiAnswerInputComponent, isStandalone: false, selector: "sb-uic-li-answer-input", inputs: { question: "question", pushId: "pushId", mode: "mode", disabled: "disabled", sending: "sending", value: "value", correctIds: "correctIds", labels: "labels", submitLabel: "submitLabel" }, outputs: { submitted: "submitted" }, usesOnChanges: true, ngImport: i0, template: "<div class=\"li-answer\" [class.li-answer--review]=\"mode === 'review'\" [class.li-answer--disabled]=\"disabled\">\n  <ng-container *ngIf=\"question\">\n\n    <!-- Single / Multiple choice -->\n    <fieldset *ngIf=\"isChoice\" class=\"li-answer-choices\" [disabled]=\"locked\">\n      <legend class=\"li-answer-hint\">{{ type === 'SINGLE' ? labels.answerPickOne : labels.answerPickMany }}</legend>\n\n      <div class=\"li-answer-options\" *ngIf=\"mode === 'answer'\">\n        <label *ngFor=\"let option of question.options; let i = index; trackBy: trackByOption\" class=\"li-answer-option\"\n          [class.li-answer-option--on]=\"isSelected(option.id)\">\n          <input *ngIf=\"type === 'SINGLE'\" type=\"radio\" [name]=\"uid\" [value]=\"option.id\"\n            [checked]=\"isSelected(option.id)\" [disabled]=\"locked\" (change)=\"pick(option.id)\" />\n          <input *ngIf=\"type === 'MULTI'\" type=\"checkbox\" [value]=\"option.id\"\n            [checked]=\"isSelected(option.id)\" [disabled]=\"locked\" (change)=\"toggle(option.id)\" />\n          <span class=\"li-answer-option-body\">\n            <span class=\"li-answer-option-text\" [innerHTML]=\"option.text\"></span>\n            <img *ngIf=\"option.imageUrl\" class=\"li-option-img\" [src]=\"option.imageUrl\" [alt]=\"imageAlt(option.text, i)\"\n              loading=\"lazy\" />\n          </span>\n        </label>\n      </div>\n\n      <ul class=\"li-answer-options\" *ngIf=\"mode === 'review'\">\n        <li *ngFor=\"let view of optionViews; let i = index; trackBy: trackByOption\" class=\"li-answer-option li-answer-option--review\"\n          [class.li-answer-option--on]=\"view.mine\" [class.li-answer-option--correct]=\"view.correct\"\n          [class.li-answer-option--wrong]=\"view.wrong\">\n          <span class=\"li-answer-mark\" aria-hidden=\"true\">\n            <ng-container *ngIf=\"view.correct\">\u2713</ng-container>\n            <ng-container *ngIf=\"view.wrong\">\u2715</ng-container>\n          </span>\n          <span class=\"li-answer-option-body\">\n            <span class=\"li-answer-option-text\" [innerHTML]=\"view.option.text\"></span>\n            <img *ngIf=\"view.option.imageUrl\" class=\"li-option-img\" [src]=\"view.option.imageUrl\"\n              [alt]=\"imageAlt(view.option.text, i)\" loading=\"lazy\" />\n          </span>\n          <span class=\"li-answer-tags\">\n            <span *ngIf=\"view.mine\" class=\"li-answer-tag li-answer-tag--mine\">{{ labels.answerYours }}</span>\n            <span *ngIf=\"view.correct\" class=\"li-answer-tag li-answer-tag--correct\">{{ labels.correctAnswer }}</span>\n            <span *ngIf=\"view.wrong\" class=\"li-sr-only\">{{ labels.answerNotCorrect }}</span>\n          </span>\n        </li>\n      </ul>\n    </fieldset>\n\n    <!-- Word cloud -->\n    <div *ngIf=\"type === 'WORD_CLOUD'\" class=\"li-answer-words\">\n      <ng-container *ngIf=\"mode === 'answer'; else wordsReview\">\n        <div class=\"li-answer-word-row\">\n          <input type=\"text\" class=\"li-answer-field\" [id]=\"uid + '-word'\" [value]=\"draft\"\n            [class.li-answer-field--invalid]=\"!!wordError\" [attr.aria-invalid]=\"wordError ? 'true' : null\"\n            [attr.maxlength]=\"maxChars\" [placeholder]=\"labels.answerWordPlaceholder\" [disabled]=\"locked\"\n            [attr.aria-describedby]=\"uid + (wordError ? '-word-error' : '-words-hint')\" autocomplete=\"off\"\n            (input)=\"setDraft($any($event.target).value)\" (keydown)=\"onDraftKey($event)\" />\n        </div>\n        <p *ngIf=\"wordError; else wordHint\" class=\"li-answer-error\" [id]=\"uid + '-word-error'\" role=\"alert\">{{ wordError }}</p>\n        <ng-template #wordHint>\n          <p class=\"li-answer-hint\" [id]=\"uid + '-words-hint'\">{{ wordsHint }}</p>\n        </ng-template>\n      </ng-container>\n      <ng-template #wordsReview>\n        <p class=\"li-answer-hint\">{{ labels.answerYours }}</p>\n        <div class=\"li-answer-chips\">\n          <span *ngFor=\"let word of reviewWords\" class=\"li-answer-chip li-answer-chip--review\">{{ word }}</span>\n        </div>\n      </ng-template>\n    </div>\n\n    <!-- Open-ended -->\n    <div *ngIf=\"type === 'TEXT'\" class=\"li-answer-text\">\n      <ng-container *ngIf=\"mode === 'answer'; else textReview\">\n        <textarea class=\"li-answer-field li-answer-textarea\" rows=\"4\" [id]=\"uid + '-text'\" [value]=\"text\"\n          [attr.maxlength]=\"maxChars\" [placeholder]=\"labels.answerTextPlaceholder\" [disabled]=\"locked\"\n          [attr.aria-describedby]=\"maxChars ? uid + '-count' : null\"\n          (input)=\"setText($any($event.target).value)\"></textarea>\n        <p *ngIf=\"maxChars\" class=\"li-answer-count\" [id]=\"uid + '-count'\" aria-live=\"polite\">{{ charCount }}</p>\n      </ng-container>\n      <ng-template #textReview>\n        <p class=\"li-answer-hint\">{{ labels.answerYours }}</p>\n        <!-- the learner's own words: always text, never HTML -->\n        <p class=\"li-answer-review-text\">{{ reviewText }}</p>\n      </ng-template>\n    </div>\n  </ng-container>\n\n  <div class=\"li-answer-actions\" *ngIf=\"question && mode === 'answer'\">\n    <button type=\"button\" class=\"li-btn li-btn-primary li-answer-submit\" [disabled]=\"!canSubmit\" (click)=\"submit()\">\n      <span *ngIf=\"sending\" class=\"li-answer-spinner\" aria-hidden=\"true\"></span>\n      {{ sending ? labels.answerSending : (submitLabel || labels.answerSubmit) }}\n    </button>\n  </div>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-answer{display:flex;flex-direction:column;gap:16px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-answer-hint{margin:0 0 8px;padding:0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-choices{min-width:0;margin:0;padding:0;border:0}.li-answer-options{display:flex;flex-direction:column;gap:8px;max-height:320px;margin:0;padding:0 4px 0 0;overflow-y:auto;list-style:none}.li-answer-option{box-sizing:border-box;display:flex;align-items:center;gap:14px;min-height:56px;padding:14px 18px;border:1px solid var(--li-border, #e0e4ea);border-radius:10px;background:var(--li-surface, #ffffff);font-size:16px;line-height:24px;cursor:pointer;transition-property:border-color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-answer-option{animation:none!important;transition:none!important}}.li-answer-option input{flex:0 0 auto;width:20px;height:20px;margin:0;accent-color:var(--li-primary, #1b4ca1);cursor:inherit}.li-answer-option:hover{border-color:var(--li-primary, #1b4ca1)}.li-answer-option:has(input:focus-visible){outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-answer-option--on{padding:13px 17px;border:2px solid var(--li-primary, #1b4ca1);background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-answer-option--review{cursor:default}.li-answer-option--review:hover{border-color:var(--li-border, #e0e4ea)}.li-answer-option--review.li-answer-option--on:hover{border-color:var(--li-primary, #1b4ca1)}.li-answer-option--correct,.li-answer-option--correct:hover{border-color:var(--li-correct, #1e8a2e);background:var(--li-completed-bg, #e8f5e9)}.li-answer-option--wrong,.li-answer-option--wrong:hover{border-color:var(--li-error, #b3261e);background:var(--li-error-bg, #fdecea)}.li-answer--disabled .li-answer-option{cursor:default;opacity:.6}.li-answer--disabled .li-answer-option:hover{border-color:var(--li-border, #e0e4ea)}.li-answer-option-body{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-answer-option-text{word-break:break-word}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain}.li-answer-mark{flex:0 0 18px;width:18px;font-weight:700;text-align:center}.li-answer-option--correct .li-answer-mark{color:var(--li-correct, #1e8a2e)}.li-answer-option--wrong .li-answer-mark{color:var(--li-error, #b3261e)}.li-answer-tags{display:inline-flex;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end;gap:6px}.li-answer-tag{padding:2px 8px;border-radius:var(--li-radius-pill, 999px);font-size:11px;font-weight:600;line-height:16px;white-space:nowrap}.li-answer-tag--mine{background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-answer-tag--correct{background:var(--li-completed-bg, #e8f5e9);color:var(--li-correct, #1e8a2e)}.li-answer-field{box-sizing:border-box;width:100%;min-width:0;padding:10px 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:15px;line-height:22px;color:var(--li-text, #1f1f1f)}.li-answer-field:focus{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:1px;border-color:var(--li-primary, #1b4ca1)}.li-answer-field:disabled{background:var(--li-page-bg, #f5f7fa);color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-textarea{min-height:112px;resize:vertical}.li-answer-count{margin:4px 0 0;font-size:12px;line-height:16px;text-align:right;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-review-text{margin:0;padding:12px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-page-bg, #f5f7fa);font-size:15px;line-height:22px;white-space:pre-wrap;word-break:break-word}.li-answer-word-row{display:flex;align-items:center;gap:8px}.li-answer-word-row .li-btn{flex:0 0 auto;height:40px;border-radius:20px}.li-answer-hint[id]{margin:6px 0 0}.li-answer-field--invalid,.li-answer-field--invalid:focus{border-color:var(--li-error, #b3261e)}.li-answer-error{margin:6px 0 0;font-size:13px;line-height:18px;color:var(--li-error, #b3261e)}.li-answer-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.li-answer-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:4px 4px 4px 12px;border-radius:var(--li-radius-pill, 999px);background:var(--li-primary-soft, #e8eef8);font-size:14px;line-height:20px;color:var(--li-primary, #1b4ca1);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-answer-chip{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-answer-chip--review{padding-right:12px}.li-answer-chip-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li-answer-chip-remove{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;font-size:16px;line-height:1;color:inherit;cursor:pointer}.li-answer-chip-remove:hover:not(:disabled){background:#1b4ca11f}.li-answer-chip-remove:focus-visible{outline:2px solid var(--li-primary, #1b4ca1)}.li-answer-chip-remove:disabled{cursor:default;opacity:.5}.li-answer-actions{display:flex;justify-content:stretch}button.li-btn.li-answer-submit{width:100%;height:48px;padding:0 24px;border-radius:24px;font-size:16px}button.li-btn.li-answer-submit:disabled{border-color:#e6e8eb;background:#e6e8eb;color:#8a9099}.li-answer-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-answer-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}@media only screen and (max-width:599px){.li-answer-actions{justify-content:stretch}.li-answer-actions .li-answer-submit{width:100%}}\n"], dependencies: [{ kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiAnswerInputComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-answer-input', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<div class=\"li-answer\" [class.li-answer--review]=\"mode === 'review'\" [class.li-answer--disabled]=\"disabled\">\n  <ng-container *ngIf=\"question\">\n\n    <!-- Single / Multiple choice -->\n    <fieldset *ngIf=\"isChoice\" class=\"li-answer-choices\" [disabled]=\"locked\">\n      <legend class=\"li-answer-hint\">{{ type === 'SINGLE' ? labels.answerPickOne : labels.answerPickMany }}</legend>\n\n      <div class=\"li-answer-options\" *ngIf=\"mode === 'answer'\">\n        <label *ngFor=\"let option of question.options; let i = index; trackBy: trackByOption\" class=\"li-answer-option\"\n          [class.li-answer-option--on]=\"isSelected(option.id)\">\n          <input *ngIf=\"type === 'SINGLE'\" type=\"radio\" [name]=\"uid\" [value]=\"option.id\"\n            [checked]=\"isSelected(option.id)\" [disabled]=\"locked\" (change)=\"pick(option.id)\" />\n          <input *ngIf=\"type === 'MULTI'\" type=\"checkbox\" [value]=\"option.id\"\n            [checked]=\"isSelected(option.id)\" [disabled]=\"locked\" (change)=\"toggle(option.id)\" />\n          <span class=\"li-answer-option-body\">\n            <span class=\"li-answer-option-text\" [innerHTML]=\"option.text\"></span>\n            <img *ngIf=\"option.imageUrl\" class=\"li-option-img\" [src]=\"option.imageUrl\" [alt]=\"imageAlt(option.text, i)\"\n              loading=\"lazy\" />\n          </span>\n        </label>\n      </div>\n\n      <ul class=\"li-answer-options\" *ngIf=\"mode === 'review'\">\n        <li *ngFor=\"let view of optionViews; let i = index; trackBy: trackByOption\" class=\"li-answer-option li-answer-option--review\"\n          [class.li-answer-option--on]=\"view.mine\" [class.li-answer-option--correct]=\"view.correct\"\n          [class.li-answer-option--wrong]=\"view.wrong\">\n          <span class=\"li-answer-mark\" aria-hidden=\"true\">\n            <ng-container *ngIf=\"view.correct\">\u2713</ng-container>\n            <ng-container *ngIf=\"view.wrong\">\u2715</ng-container>\n          </span>\n          <span class=\"li-answer-option-body\">\n            <span class=\"li-answer-option-text\" [innerHTML]=\"view.option.text\"></span>\n            <img *ngIf=\"view.option.imageUrl\" class=\"li-option-img\" [src]=\"view.option.imageUrl\"\n              [alt]=\"imageAlt(view.option.text, i)\" loading=\"lazy\" />\n          </span>\n          <span class=\"li-answer-tags\">\n            <span *ngIf=\"view.mine\" class=\"li-answer-tag li-answer-tag--mine\">{{ labels.answerYours }}</span>\n            <span *ngIf=\"view.correct\" class=\"li-answer-tag li-answer-tag--correct\">{{ labels.correctAnswer }}</span>\n            <span *ngIf=\"view.wrong\" class=\"li-sr-only\">{{ labels.answerNotCorrect }}</span>\n          </span>\n        </li>\n      </ul>\n    </fieldset>\n\n    <!-- Word cloud -->\n    <div *ngIf=\"type === 'WORD_CLOUD'\" class=\"li-answer-words\">\n      <ng-container *ngIf=\"mode === 'answer'; else wordsReview\">\n        <div class=\"li-answer-word-row\">\n          <input type=\"text\" class=\"li-answer-field\" [id]=\"uid + '-word'\" [value]=\"draft\"\n            [class.li-answer-field--invalid]=\"!!wordError\" [attr.aria-invalid]=\"wordError ? 'true' : null\"\n            [attr.maxlength]=\"maxChars\" [placeholder]=\"labels.answerWordPlaceholder\" [disabled]=\"locked\"\n            [attr.aria-describedby]=\"uid + (wordError ? '-word-error' : '-words-hint')\" autocomplete=\"off\"\n            (input)=\"setDraft($any($event.target).value)\" (keydown)=\"onDraftKey($event)\" />\n        </div>\n        <p *ngIf=\"wordError; else wordHint\" class=\"li-answer-error\" [id]=\"uid + '-word-error'\" role=\"alert\">{{ wordError }}</p>\n        <ng-template #wordHint>\n          <p class=\"li-answer-hint\" [id]=\"uid + '-words-hint'\">{{ wordsHint }}</p>\n        </ng-template>\n      </ng-container>\n      <ng-template #wordsReview>\n        <p class=\"li-answer-hint\">{{ labels.answerYours }}</p>\n        <div class=\"li-answer-chips\">\n          <span *ngFor=\"let word of reviewWords\" class=\"li-answer-chip li-answer-chip--review\">{{ word }}</span>\n        </div>\n      </ng-template>\n    </div>\n\n    <!-- Open-ended -->\n    <div *ngIf=\"type === 'TEXT'\" class=\"li-answer-text\">\n      <ng-container *ngIf=\"mode === 'answer'; else textReview\">\n        <textarea class=\"li-answer-field li-answer-textarea\" rows=\"4\" [id]=\"uid + '-text'\" [value]=\"text\"\n          [attr.maxlength]=\"maxChars\" [placeholder]=\"labels.answerTextPlaceholder\" [disabled]=\"locked\"\n          [attr.aria-describedby]=\"maxChars ? uid + '-count' : null\"\n          (input)=\"setText($any($event.target).value)\"></textarea>\n        <p *ngIf=\"maxChars\" class=\"li-answer-count\" [id]=\"uid + '-count'\" aria-live=\"polite\">{{ charCount }}</p>\n      </ng-container>\n      <ng-template #textReview>\n        <p class=\"li-answer-hint\">{{ labels.answerYours }}</p>\n        <!-- the learner's own words: always text, never HTML -->\n        <p class=\"li-answer-review-text\">{{ reviewText }}</p>\n      </ng-template>\n    </div>\n  </ng-container>\n\n  <div class=\"li-answer-actions\" *ngIf=\"question && mode === 'answer'\">\n    <button type=\"button\" class=\"li-btn li-btn-primary li-answer-submit\" [disabled]=\"!canSubmit\" (click)=\"submit()\">\n      <span *ngIf=\"sending\" class=\"li-answer-spinner\" aria-hidden=\"true\"></span>\n      {{ sending ? labels.answerSending : (submitLabel || labels.answerSubmit) }}\n    </button>\n  </div>\n</div>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}.li-answer{display:flex;flex-direction:column;gap:16px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-answer-hint{margin:0 0 8px;padding:0;font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-choices{min-width:0;margin:0;padding:0;border:0}.li-answer-options{display:flex;flex-direction:column;gap:8px;max-height:320px;margin:0;padding:0 4px 0 0;overflow-y:auto;list-style:none}.li-answer-option{box-sizing:border-box;display:flex;align-items:center;gap:14px;min-height:56px;padding:14px 18px;border:1px solid var(--li-border, #e0e4ea);border-radius:10px;background:var(--li-surface, #ffffff);font-size:16px;line-height:24px;cursor:pointer;transition-property:border-color,background-color;transition-duration:var(--li-motion-medium, .3s);transition-timing-function:ease-out}@media(prefers-reduced-motion:reduce){.li-answer-option{animation:none!important;transition:none!important}}.li-answer-option input{flex:0 0 auto;width:20px;height:20px;margin:0;accent-color:var(--li-primary, #1b4ca1);cursor:inherit}.li-answer-option:hover{border-color:var(--li-primary, #1b4ca1)}.li-answer-option:has(input:focus-visible){outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-answer-option--on{padding:13px 17px;border:2px solid var(--li-primary, #1b4ca1);background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-answer-option--review{cursor:default}.li-answer-option--review:hover{border-color:var(--li-border, #e0e4ea)}.li-answer-option--review.li-answer-option--on:hover{border-color:var(--li-primary, #1b4ca1)}.li-answer-option--correct,.li-answer-option--correct:hover{border-color:var(--li-correct, #1e8a2e);background:var(--li-completed-bg, #e8f5e9)}.li-answer-option--wrong,.li-answer-option--wrong:hover{border-color:var(--li-error, #b3261e);background:var(--li-error-bg, #fdecea)}.li-answer--disabled .li-answer-option{cursor:default;opacity:.6}.li-answer--disabled .li-answer-option:hover{border-color:var(--li-border, #e0e4ea)}.li-answer-option-body{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-answer-option-text{word-break:break-word}.li-option-img{display:block;max-width:100%;max-height:120px;margin-top:6px;border-radius:6px;object-fit:contain}.li-answer-mark{flex:0 0 18px;width:18px;font-weight:700;text-align:center}.li-answer-option--correct .li-answer-mark{color:var(--li-correct, #1e8a2e)}.li-answer-option--wrong .li-answer-mark{color:var(--li-error, #b3261e)}.li-answer-tags{display:inline-flex;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end;gap:6px}.li-answer-tag{padding:2px 8px;border-radius:var(--li-radius-pill, 999px);font-size:11px;font-weight:600;line-height:16px;white-space:nowrap}.li-answer-tag--mine{background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-answer-tag--correct{background:var(--li-completed-bg, #e8f5e9);color:var(--li-correct, #1e8a2e)}.li-answer-field{box-sizing:border-box;width:100%;min-width:0;padding:10px 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:15px;line-height:22px;color:var(--li-text, #1f1f1f)}.li-answer-field:focus{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:1px;border-color:var(--li-primary, #1b4ca1)}.li-answer-field:disabled{background:var(--li-page-bg, #f5f7fa);color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-textarea{min-height:112px;resize:vertical}.li-answer-count{margin:4px 0 0;font-size:12px;line-height:16px;text-align:right;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-answer-review-text{margin:0;padding:12px 14px;border:1px solid var(--li-border, #e0e4ea);border-radius:8px;background:var(--li-page-bg, #f5f7fa);font-size:15px;line-height:22px;white-space:pre-wrap;word-break:break-word}.li-answer-word-row{display:flex;align-items:center;gap:8px}.li-answer-word-row .li-btn{flex:0 0 auto;height:40px;border-radius:20px}.li-answer-hint[id]{margin:6px 0 0}.li-answer-field--invalid,.li-answer-field--invalid:focus{border-color:var(--li-error, #b3261e)}.li-answer-error{margin:6px 0 0;font-size:13px;line-height:18px;color:var(--li-error, #b3261e)}.li-answer-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.li-answer-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:4px 4px 4px 12px;border-radius:var(--li-radius-pill, 999px);background:var(--li-primary-soft, #e8eef8);font-size:14px;line-height:20px;color:var(--li-primary, #1b4ca1);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-answer-chip{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-answer-chip--review{padding-right:12px}.li-answer-chip-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li-answer-chip-remove{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;font-size:16px;line-height:1;color:inherit;cursor:pointer}.li-answer-chip-remove:hover:not(:disabled){background:#1b4ca11f}.li-answer-chip-remove:focus-visible{outline:2px solid var(--li-primary, #1b4ca1)}.li-answer-chip-remove:disabled{cursor:default;opacity:.5}.li-answer-actions{display:flex;justify-content:stretch}button.li-btn.li-answer-submit{width:100%;height:48px;padding:0 24px;border-radius:24px;font-size:16px}button.li-btn.li-answer-submit:disabled{border-color:#e6e8eb;background:#e6e8eb;color:#8a9099}.li-answer-spinner{box-sizing:border-box;display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-answer-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}@media only screen and (max-width:599px){.li-answer-actions{justify-content:stretch}.li-answer-actions .li-answer-submit{width:100%}}\n"] }]
        }], propDecorators: { question: [{
                type: Input
            }], pushId: [{
                type: Input
            }], mode: [{
                type: Input
            }], disabled: [{
                type: Input
            }], sending: [{
                type: Input
            }], value: [{
                type: Input
            }], correctIds: [{
                type: Input
            }], labels: [{
                type: Input
            }], submitLabel: [{
                type: Input
            }], submitted: [{
                type: Output
            }] } });

/** the coordinator's join code: 6 digits */
const LI_JOIN_CODE_LENGTH = 6;
/** the NOT_RECORDED reasons that are not a failure to retry: the answer is on record, or answers are closed */
const SETTLED_REASONS = ['ALREADY_ANSWERED', 'ANSWERS_STOPPED'];
/** the screens the chip says LIVE on */
const LIVE_SCREENS = ['waiting', 'question', 'recorded', 'times-up', 'results', 'revealed'];
/**
 * The learner's Live Interaction on the offline session player's stage (learner spec §3.3): every state from Not
 * started to Ended, with Join, the answer form, results, the reveal, the coordinator-away banner, reconnecting,
 * Connection lost (Rejoin), not enrolled and full.
 *
 * It owns nothing: LiLearnerSession (provided once at the portal's root) holds the connection, so the run carries on
 * in the PiP when the learner picks another resource or leaves the player. While the stage shows the session's own
 * Live Interaction, the PiP hides. If the learner is joined to another one, it asks to leave that one first.
 */
class LiParticipantComponent {
    constructor(session, dialog, host, telemetry, 
    // registers the li: Material icons the screens use
    _icons) {
        this.session = session;
        this.dialog = dialog;
        this.host = host;
        this.telemetry = telemetry;
        /** which Live Interaction of which batch session */
        this.context = null;
        /** the form's (resource's) title, for the PiP */
        this.title = '';
        /** handed back on the PiP's Expand, e.g. the player URL at this resource */
        this.returnTo = null;
        /** the program card while the learner waits for the coordinator; none without a title */
        this.program = null;
        /**
         * The offline session's day by the server's clock (the host works it out): upcoming shows Join greyed out, past shows
         * Session over; today or null offers Join as before
         */
        this.sessionDay = null;
        /** Session complete's "Back to Program"; the button shows only when the host listens */
        this.backToProgram = new EventEmitter();
        /** Connection lost's "Back to Home"; the link shows only when the host listens */
        this.backToHome = new EventEmitter();
        this.labels = this.session.config.labels;
        this.endingSoonSec = this.session.config.endingSoonSec;
        /** Join asks for the coordinator's 6-digit code */
        this.askCode = this.session.config.learnerJoinCode;
        this.codeLength = LI_JOIN_CODE_LENGTH;
        /** the join code as typed: digits only, at most 6 */
        this.code = signal('', ...(ngDevMode ? [{ debugName: "code" }] : []));
        this.codeComplete = computed(() => this.code().length === LI_JOIN_CODE_LENGTH, ...(ngDevMode ? [{ debugName: "codeComplete" }] : []));
        /** Join is on: the code is complete when one is asked for */
        this.canJoin = computed(() => !this.askCode || this.codeComplete(), ...(ngDevMode ? [{ debugName: "canJoin" }] : []));
        /** under the code field: the last Join's code was refused */
        this.codeProblem = computed(() => {
            const problem = this.mine() ? this.session.codeProblem() : null;
            if (problem === 'INVALID_CODE') {
                return this.labels.learnerCodeInvalid;
            }
            if (problem === 'NOT_LIVE') {
                return this.labels.learnerCodeNotLive;
            }
            return problem === 'TOO_MANY' ? this.labels.learnerCodeTooMany : null;
        }, ...(ngDevMode ? [{ debugName: "codeProblem" }] : []));
        /** the context this stage was given, as a signal for the computeds */
        this.contextSignal = signal(null, ...(ngDevMode ? [{ debugName: "contextSignal" }] : []));
        /** the sessionDay input, as a signal for the computeds */
        this.daySignal = signal(null, ...(ngDevMode ? [{ debugName: "daySignal" }] : []));
        /** the session holds this stage's Live Interaction (not another one the learner is joined to) */
        this.mine = computed(() => {
            const own = this.contextSignal();
            return !!own && liSameContext(this.session.context(), own);
        }, ...(ngDevMode ? [{ debugName: "mine" }] : []));
        /** another Live Interaction is joined: the stage asks before switching */
        this.busy = computed(() => !!this.contextSignal() && !this.mine() && this.session.joined(), ...(ngDevMode ? [{ debugName: "busy" }] : []));
        /**
         * Not the session's day: 'upcoming' (Join greyed out) or 'past' (Session over), and the stage does not open the Live
         * Interaction. A run the learner already joined here carries on.
         */
        this.dayGate = computed(() => {
            const day = this.daySignal();
            if (day !== 'upcoming' && day !== 'past') {
                return null;
            }
            return this.mine() && this.session.joined() ? null : day;
        }, ...(ngDevMode ? [{ debugName: "dayGate" }] : []));
        this.screen = computed(() => this.mine() ? this.session.screen() : 'idle', ...(ngDevMode ? [{ debugName: "screen" }] : []));
        /**
         * Reconnecting while an open question is unanswered (Figma 08): the question stays on screen with the learner's
         * pick, and the button waits for the connection.
         */
        this.holdQuestion = computed(() => {
            const push = this.session.store.push();
            return this.screen() === 'reconnecting' && !!push && push.answersOpen && !!this.session.question() && !this.answered();
        }, ...(ngDevMode ? [{ debugName: "holdQuestion" }] : []));
        /** the screen the stage shows: the question while holdQuestion, else the session's screen */
        this.stageScreen = computed(() => this.holdQuestion() ? 'question' : this.screen(), ...(ngDevMode ? [{ debugName: "stageScreen" }] : []));
        /** the status chip: NOT STARTED, LIVE, RECONNECTING, OFFLINE; none before Join (unknown) or after the end */
        this.statusChip = computed(() => {
            const screen = this.screen();
            if (screen === 'not-started') {
                return { kind: 'waiting', label: this.labels.pipNotStarted };
            }
            if (screen === 'started') {
                return this.session.preStatus() === 'LIVE' ? { kind: 'live', label: this.labels.pipLive } : null;
            }
            if (LIVE_SCREENS.indexOf(screen) >= 0) {
                return { kind: 'live', label: this.labels.pipLive };
            }
            if (screen === 'reconnecting') {
                return { kind: 'reconnecting', label: this.labels.pipReconnecting };
            }
            return screen === 'lost' ? { kind: 'offline', label: this.labels.pipOffline } : null;
        }, ...(ngDevMode ? [{ debugName: "statusChip" }] : []));
        /**
         * Started: a status lookup said LIVE, so the stage can say the coordinator has started. Without one (the learner
         * portal has no lookup) the stage only offers Join; validate then says whether the run is live.
         */
        this.startedKnown = computed(() => this.session.preStatus() === 'LIVE', ...(ngDevMode ? [{ debugName: "startedKnown" }] : []));
        /** minimized to the PiP: the stage shows a strip with Restore */
        this.minimized = computed(() => this.mine() && this.session.minimized(), ...(ngDevMode ? [{ debugName: "minimized" }] : []));
        /**
         * Minimize is offered while there is a run to follow in the PiP; not once it has ended (the PiP would only say
         * "Session ended" and close itself)
         */
        this.canMinimize = computed(() => this.mine() && this.session.pipView() !== null && this.screen() !== 'ended', ...(ngDevMode ? [{ debugName: "canMinimize" }] : []));
        /** the browser lets the stage go full screen */
        this.canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled;
        /** the stage is the full-screen element */
        this.fullscreen = signal(false, ...(ngDevMode ? [{ debugName: "fullscreen" }] : []));
        this.question = this.session.question;
        this.push = this.session.store.push;
        this.paused = this.session.paused;
        this.joined = this.session.joined;
        /** 1-based number of the live question, when the push says which it is */
        this.questionNumber = computed(() => {
            const index = this.session.store.pushIndex();
            return index === null ? null : index + 1;
        }, ...(ngDevMode ? [{ debugName: "questionNumber" }] : []));
        /** the form's number of questions, when the push says */
        this.questionTotal = computed(() => {
            const push = this.push();
            const total = push ? Number(push.questionCount) : NaN;
            return isFinite(total) && total > 0 ? total : null;
        }, ...(ngDevMode ? [{ debugName: "questionTotal" }] : []));
        /** the live question is the form's last (known only when the push carries the total) */
        this.lastQuestion = computed(() => {
            const n = this.questionNumber();
            const total = this.questionTotal();
            return n !== null && total !== null && n >= total;
        }, ...(ngDevMode ? [{ debugName: "lastQuestion" }] : []));
        /**
         * The pill after an answer or time's up: "Waiting for the next question" only when there is one; after the last
         * question, that the coordinator will wrap up; when the total is not known, the coordinator, without promising more
         */
        this.afterQuestionPill = computed(() => {
            if (this.questionTotal() === null) {
                return this.labels.learnerWaitingCoordinatorPill;
            }
            return this.lastQuestion() ? this.labels.learnerLastQuestionPill : this.labels.learnerNextQuestionPill;
        }, ...(ngDevMode ? [{ debugName: "afterQuestionPill" }] : []));
        /** the card's meta line: the type, and "Question n" (or "Question n of t") when known */
        this.meta = computed(() => {
            const question = this.question();
            if (!question) {
                return '';
            }
            const parts = [liQuestionTypeLabel(question, this.labels)];
            const n = this.questionNumber();
            const total = this.questionTotal();
            if (n !== null) {
                parts.unshift(total !== null
                    ? this.labels.questionOf.replace('{n}', String(n)).replace('{total}', String(total))
                    : this.labels.learnerQuestionN.replace('{n}', String(n)));
            }
            return parts.join(' · ');
        }, ...(ngDevMode ? [{ debugName: "meta" }] : []));
        /** this learner's answer to the live push, for review */
        this.myAnswer = computed(() => {
            const submission = this.session.submission();
            const push = this.push();
            return submission && push && submission.pushId === push.pushId && submission.status !== 'NOT_RECORDED'
                ? submission.answer : null;
        }, ...(ngDevMode ? [{ debugName: "myAnswer" }] : []));
        this.answered = computed(() => liHasAnswered(this.push(), this.session.submission(), this.session.store.state().myAnswer), ...(ngDevMode ? [{ debugName: "answered" }] : []));
        this.sending = computed(() => {
            const submission = this.session.submission();
            const push = this.push();
            return !!submission && !!push && submission.pushId === push.pushId && submission.status === 'SENDING';
        }, ...(ngDevMode ? [{ debugName: "sending" }] : []));
        /** under the form: the answer did not go through (try again), or it came too late */
        this.submitProblem = computed(() => {
            const submission = this.session.submission();
            const push = this.push();
            if (!submission || !push || submission.pushId !== push.pushId || submission.status !== 'NOT_RECORDED') {
                return null;
            }
            if (submission.reason === 'ANSWERS_STOPPED') {
                return this.labels.learnerTooLate;
            }
            return SETTLED_REASONS.indexOf(submission.reason || '') >= 0 ? null : this.labels.learnerSendFailed;
        }, ...(ngDevMode ? [{ debugName: "submitProblem" }] : []));
        /** the form's button: "Waiting for connection…" while reconnecting, "Retry submit" after a failed send */
        this.submitLabel = computed(() => {
            if (this.holdQuestion()) {
                return this.labels.learnerWaitingConnection;
            }
            const submission = this.session.submission();
            const push = this.push();
            const failed = !!submission && !!push && submission.pushId === push.pushId && submission.status === 'NOT_RECORDED'
                && SETTLED_REASONS.indexOf(submission.reason || '') < 0;
            return failed ? this.labels.learnerRetrySubmit : null;
        }, ...(ngDevMode ? [{ debugName: "submitLabel" }] : []));
        /** the question text, as a list of one keyed by the question, so it is re-created (and fades in) on a new one */
        this.shownQuestion = computed(() => {
            const question = this.question();
            return question ? [question] : [];
        }, ...(ngDevMode ? [{ debugName: "shownQuestion" }] : []));
        /** Response recorded: "Your answer · Question n" */
        this.yourAnswerLabel = computed(() => {
            const n = this.questionNumber();
            return n === null ? this.labels.learnerYourAnswer : this.labels.learnerYourAnswerQ.replace('{n}', String(n));
        }, ...(ngDevMode ? [{ debugName: "yourAnswerLabel" }] : []));
        /** Response recorded: the picked options (their HTML), the words or the text */
        this.answerItems = computed(() => {
            const answer = this.myAnswer();
            const question = this.question();
            if (!answer || !question) {
                return [];
            }
            if (answer.choice) {
                return answer.choice
                    .map(id => question.options.find(option => option.id === id))
                    .filter(option => !!option)
                    .map(option => ({ html: option.text || '', text: '' }));
            }
            if (answer.words) {
                return answer.words.filter(Boolean).length ? [{ html: null, text: answer.words.filter(Boolean).join(', ') }] : [];
            }
            const text = (answer.text || '').trim();
            return text ? [{ html: null, text }] : [];
        }, ...(ngDevMode ? [{ debugName: "answerItems" }] : []));
        /** G1: "Reconnecting… attempt n" */
        this.attemptLabel = computed(() => this.labels.learnerReconnectingAttempt.replace('{n}', String(Math.max(1, this.session.store.reconnectAttempt()))), ...(ngDevMode ? [{ debugName: "attemptLabel" }] : []));
        /** the program card: "{n} participants have joined", while anyone is connected */
        this.participantsLabel = computed(() => {
            const n = this.session.store.connected();
            if (!n) {
                return '';
            }
            return (n === 1 ? this.labels.learnerParticipantJoined : this.labels.learnerParticipantsJoined).replace('{n}', String(n));
        }, ...(ngDevMode ? [{ debugName: "participantsLabel" }] : []));
        /** results: open-ended answers without names (R3) */
        this.textItems = computed(() => this.session.store.textAnswers().map(answer => ({ text: answer.text })), ...(ngDevMode ? [{ debugName: "textItems" }] : []));
        this.results = this.session.store.results;
        this.correct = this.session.store.correct;
        this.revealed = computed(() => this.screen() === 'revealed', ...(ngDevMode ? [{ debugName: "revealed" }] : []));
        /** my first choice, highlighted in the bars */
        this.highlightId = computed(() => {
            const answer = this.myAnswer();
            return answer && answer.choice && answer.choice.length ? answer.choice[0] : null;
        }, ...(ngDevMode ? [{ debugName: "highlightId" }] : []));
        this.clockOffset = computed(() => {
            // re-read when frames arrive (the store's state changes with each one)
            this.session.store.state();
            return this.session.clock.offsetMs;
        }, ...(ngDevMode ? [{ debugName: "clockOffset" }] : []));
        this.subs = new Subscription();
        /**
         * The Live Interaction was closed elsewhere (the PiP's ×, the end dismissed) while this stage still shows it: open it
         * again, so the stage offers Join instead of going blank.
         */
        this.reopen = effect(() => {
            const own = this.contextSignal();
            if (own && !this.session.context() && !this.dayGate()) {
                untracked(() => this.session.open(own, this.title, this.returnTo));
            }
        }, ...(ngDevMode ? [{ debugName: "reopen" }] : []));
        /** the PiP hides only while this stage shows the session's own Live Interaction */
        this.onStage = effect(() => {
            const mine = this.mine();
            untracked(() => this.session.setOnStage(mine));
        }, ...(ngDevMode ? [{ debugName: "onStage" }] : []));
    }
    ngOnInit() {
        if (this.context && !this.session.context() && !this.dayGate()) {
            this.session.open(this.context, this.title, this.returnTo);
        }
        // opening the stage again (side panel, Expand) shows it in full
        if (this.mine()) {
            this.session.restore();
        }
    }
    ngOnChanges(changes) {
        if (changes['sessionDay']) {
            this.daySignal.set(this.sessionDay);
        }
        if (changes['context'] || changes['title'] || changes['returnTo'] || changes['sessionDay']) {
            this.contextSignal.set(this.context);
            this.telemetry.setContext(this.context);
            if (this.context && !this.dayGate()) {
                this.session.open(this.context, this.title, this.returnTo);
            }
        }
    }
    ngOnDestroy() {
        this.subs.unsubscribe();
        this.exitFullscreen();
        if (this.mine()) {
            // the run carries on in the PiP
            this.session.setOnStage(false);
        }
    }
    /** keeps the field to digits, at most 6 (a pasted "054 105" becomes 054105) */
    onCodeInput(event) {
        const input = event.target;
        const digits = (input && input.value ? input.value : '').replace(/\D/g, '').slice(0, LI_JOIN_CODE_LENGTH);
        if (input && input.value !== digits) {
            input.value = digits;
        }
        this.code.set(digits);
    }
    join() {
        if (!this.canJoin() || this.dayGate()) {
            return;
        }
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerJoin);
        this.session.join(this.askCode ? this.code() : null);
    }
    submit(answer) {
        const n = this.questionNumber();
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerSubmit, n === null ? {} : { target: liQuestionTarget(n - 1) });
        this.session.submit(answer);
    }
    rejoin() {
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerRejoin);
        this.session.rejoin();
    }
    /** Minimize: the run goes to the PiP; the learner stays on the page */
    minimize() {
        this.exitFullscreen();
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerMinimize);
        this.session.minimize();
    }
    restore() {
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerRestore);
        this.session.restore();
    }
    /** Full screen: the stage fills the screen; Esc or the button again leaves it */
    toggleFullscreen() {
        if (this.fullscreen()) {
            this.exitFullscreen();
            return;
        }
        const el = this.host.nativeElement;
        if (!this.canFullscreen || !el.requestFullscreen) {
            return;
        }
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerFullscreen);
        el.requestFullscreen().catch(() => this.fullscreen.set(false));
    }
    /** follows the browser: Esc, the button, or another element taking over */
    onFullscreenChange() {
        this.fullscreen.set(typeof document !== 'undefined' && document.fullscreenElement === this.host.nativeElement);
    }
    exitFullscreen() {
        if (typeof document !== 'undefined' && document.fullscreenElement === this.host.nativeElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => undefined);
        }
    }
    /** Leave session: ask first (§3.5) */
    leave() {
        this.subs.add(liAskToLeave(this.dialog, this.labels).subscribe(leave => {
            this.telemetry.interact('leave-dialog', leave ? LI_TELEMETRY_ACTIONS.learnerLeave : LI_TELEMETRY_ACTIONS.learnerStay);
            if (leave) {
                this.session.leave();
            }
        }));
    }
    /** Session complete → the program */
    goBackToProgram() {
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerBackToProgram);
        this.backToProgram.emit();
    }
    /** Connection lost → home */
    goBackToHome() {
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerBackToHome);
        this.backToHome.emit();
    }
    /** the host listens to this output (rxjs 7's observed, or rxjs 6's observers) */
    listening(emitter) {
        const subject = emitter;
        return typeof subject.observed === 'boolean' ? subject.observed : !!(subject.observers && subject.observers.length);
    }
    /** the facilitator's avatar: up to two initials */
    initials(name) {
        return (name || '').replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2)
            .map(part => part.charAt(0).toUpperCase()).join('');
    }
    trackByQuestion(_index, question) {
        return `${question.index}|${question.questionId}`;
    }
    /** leave the other joined Live Interaction and open this one */
    switchHere() {
        if (!this.context || this.dayGate()) {
            return;
        }
        this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerSwitch);
        this.session.switchTo(this.context, this.title, this.returnTo);
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiParticipantComponent, deps: [{ token: LiLearnerSession }, { token: i1$1.MatDialog }, { token: i0.ElementRef }, { token: LiTelemetry }, { token: LiIcons }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiParticipantComponent, isStandalone: false, selector: "sb-uic-li-participant", inputs: { context: "context", title: "title", returnTo: "returnTo", program: "program", sessionDay: "sessionDay" }, outputs: { backToProgram: "backToProgram", backToHome: "backToHome" }, host: { listeners: { "document:fullscreenchange": "onFullscreenChange()" } }, providers: [LiTelemetry], usesOnChanges: true, ngImport: i0, template: "<div class=\"li-part\" aria-live=\"polite\">\n\n  <!-- not the offline session's day (server date): upcoming greys Join out, past is over -->\n  <ng-container *ngIf=\"dayGate() as gate; else onTheDay\">\n    <section *ngIf=\"gate === 'past'\" class=\"li-part-screen li-part-status\" data-screen=\"over\">\n      <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:info\"></mat-icon></span>\n      <h2 class=\"li-part-title\">{{ labels.learnerSessionOverTitle }}</h2>\n      <p class=\"li-part-body\">{{ labels.learnerSessionOverBody }}</p>\n      <button *ngIf=\"listening(backToProgram)\" type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\"\n              (click)=\"goBackToProgram()\">{{ labels.learnerBackToProgram }}</button>\n    </section>\n    <section *ngIf=\"gate === 'upcoming'\" class=\"li-part-screen li-part-status\" data-screen=\"upcoming\">\n      <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:co_present\"></mat-icon></span>\n      <h2 class=\"li-part-title\">{{ labels.learnerJoinTitle }}</h2>\n      <p class=\"li-part-body\">{{ labels.learnerUpcomingBody }}</p>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-join\" disabled>\n        <mat-icon svgIcon=\"li:play_arrow\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerJoin }}\n      </button>\n    </section>\n  </ng-container>\n\n  <ng-template #onTheDay>\n    <!-- another Live Interaction is joined -->\n    <section *ngIf=\"busy(); else ownRun\" class=\"li-part-screen li-part-status\" data-screen=\"busy\">\n      <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon>swap_horiz</mat-icon></span>\n      <p class=\"li-part-body\">{{ labels.learnerSwitchPrompt }}</p>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-action\" (click)=\"switchHere()\">{{ labels.learnerSwitchYes }}</button>\n    </section>\n  </ng-template>\n\n  <ng-template #ownRun>\n    <!-- minimized to the PiP: a strip with Restore -->\n    <section *ngIf=\"minimized(); else fullStage\" class=\"li-part-mini\" data-screen=\"minimized\">\n      <mat-icon aria-hidden=\"true\">picture_in_picture_alt</mat-icon>\n      <span class=\"li-part-mini-text\">{{ labels.learnerMinimized }}</span>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-restore\" (click)=\"restore()\">\n        <mat-icon aria-hidden=\"true\">fullscreen</mat-icon>{{ labels.learnerRestore }}\n      </button>\n    </section>\n  </ng-template>\n\n  <ng-template #fullStage>\n    <!-- the Figma header's status (NOT STARTED, LIVE, RECONNECTING, OFFLINE), Full screen and Minimize -->\n    <div *ngIf=\"statusChip() || canMinimize() || canFullscreen\" class=\"li-part-bar\">\n      <span *ngIf=\"statusChip() as chip\" class=\"li-part-chip\" [ngClass]=\"'li-part-chip--' + chip.kind\" role=\"status\">\n        <span class=\"li-part-chip-dot\" aria-hidden=\"true\"></span>{{ chip.label }}\n      </span>\n      <button *ngIf=\"canFullscreen\" type=\"button\" class=\"li-btn li-part-minimize li-part-fullscreen\"\n              [attr.aria-pressed]=\"fullscreen()\" (click)=\"toggleFullscreen()\">\n        <mat-icon aria-hidden=\"true\">{{ fullscreen() ? 'fullscreen_exit' : 'fullscreen' }}</mat-icon>{{ fullscreen() ? labels.learnerExitFullscreen : labels.learnerFullscreen }}\n      </button>\n      <button *ngIf=\"canMinimize()\" type=\"button\" class=\"li-btn li-part-minimize\" (click)=\"minimize()\">\n        <mat-icon aria-hidden=\"true\">picture_in_picture_alt</mat-icon>{{ labels.learnerMinimize }}\n      </button>\n    </div>\n\n    <sb-uic-li-banner *ngIf=\"paused()\" class=\"li-part-banner\" tone=\"warn\" [text]=\"labels.learnerPaused\"></sb-uic-li-banner>\n\n    <ng-container [ngSwitch]=\"stageScreen()\">\n\n      <section *ngSwitchCase=\"'connecting'\" class=\"li-part-screen li-part-status\" data-screen=\"connecting\">\n        <span class=\"li-part-spinner\" aria-hidden=\"true\"></span>\n        <p class=\"li-part-body\">{{ labels.connecting }}</p>\n      </section>\n\n      <!-- 02 \u00B7 not started: before Join (\"hasn't started yet\"), or joined and waiting for the coordinator -->\n      <section *ngSwitchCase=\"'not-started'\" class=\"li-part-screen li-part-status\" data-screen=\"not-started\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon class=\"li-part-icon-glyph--tall\" svgIcon=\"li:hourglass_top\"></mat-icon></span>\n        <ng-container *ngIf=\"!joined(); else waitingToStart\">\n          <h2 class=\"li-part-title\">{{ labels.learnerNotStartedTitle }}</h2>\n          <p class=\"li-part-body\">{{ labels.learnerNotStartedBody }}</p>\n          <span class=\"li-part-pill li-part-pill--grey\">\n            <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerNotStartedPill }}\n          </span>\n        </ng-container>\n        <ng-template #waitingToStart>\n          <h2 class=\"li-part-title\">{{ labels.learnerWaitingStartTitle }}</h2>\n          <p class=\"li-part-body\">{{ labels.learnerWaitingStartBody }}</p>\n          <span class=\"li-part-pill li-part-pill--grey\">\n            <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerWaitingStartPill }}\n          </span>\n          <ng-container *ngTemplateOutlet=\"programCard\"></ng-container>\n          <div class=\"li-part-how\">\n            <h3 class=\"li-part-how-title\">{{ labels.learnerHowItWorks }}</h3>\n            <ol class=\"li-part-how-steps\">\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">1</span>{{ labels.learnerHowStep1 }}</li>\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">2</span>{{ labels.learnerHowStep2 }}</li>\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">3</span>{{ labels.learnerHowStep3 }}</li>\n            </ol>\n          </div>\n          <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n        </ng-template>\n      </section>\n\n      <!-- 02 \u00B7 started: the code, Join -->\n      <section *ngSwitchCase=\"'started'\" class=\"li-part-screen li-part-status\" data-screen=\"started\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:co_present\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ startedKnown() ? labels.learnerStartedTitle : labels.learnerJoinTitle }}</h2>\n        <p class=\"li-part-body\">{{ startedKnown() ? labels.learnerStartedBody : labels.learnerJoinBody }}</p>\n        <form class=\"li-part-join-form\" novalidate (submit)=\"$event.preventDefault(); join()\">\n          <ng-container *ngIf=\"askCode\">\n            <label class=\"li-part-code-label\" for=\"li-part-code\">{{ labels.learnerCodeLabel }}</label>\n            <input id=\"li-part-code\" class=\"li-part-code\" type=\"text\" inputmode=\"numeric\" autocomplete=\"one-time-code\"\n              [attr.maxlength]=\"codeLength\" [placeholder]=\"labels.learnerCodePlaceholder\" [value]=\"code()\"\n              [class.li-part-code--error]=\"!!codeProblem()\" [attr.aria-invalid]=\"!!codeProblem()\"\n              [attr.aria-describedby]=\"codeProblem() ? 'li-part-code-problem' : null\" (input)=\"onCodeInput($event)\">\n          </ng-container>\n          <!-- why the last Join did not get in: not started yet, or (with the code field) a wrong code -->\n          <p *ngIf=\"codeProblem() as problem\" id=\"li-part-code-problem\" class=\"li-part-problem\" role=\"alert\">{{ problem }}</p>\n          <button type=\"submit\" class=\"li-btn li-btn-primary li-part-action li-part-join\" [disabled]=\"!canJoin()\">\n            <mat-icon svgIcon=\"li:play_arrow\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerJoin }}\n          </button>\n        </form>\n        <span *ngIf=\"startedKnown()\" class=\"li-part-pill li-part-pill--green\"><span class=\"li-part-dot\" aria-hidden=\"true\"></span>{{ labels.learnerStartedPill }}</span>\n      </section>\n\n      <!-- 02 \u00B7 in the room, no question yet -->\n      <section *ngSwitchCase=\"'waiting'\" class=\"li-part-screen li-part-status\" data-screen=\"waiting\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:pending_actions\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerWaitingTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerWaitingBody }}</p>\n        <span class=\"li-part-pill li-part-pill--green\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerWaitingPill }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 03 / 04 / 08 / 09 \u00B7 a question open: also while reconnecting, so the pick is kept -->\n      <section *ngSwitchCase=\"'question'\" class=\"li-part-screen li-part-run\" [attr.data-screen]=\"screen()\">\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'answer' }\"></ng-container>\n        <button *ngIf=\"joined()\" type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 05 \u00B7 response recorded -->\n      <section *ngSwitchCase=\"'recorded'\" class=\"li-part-screen li-part-status\" data-screen=\"recorded\">\n        <span class=\"li-part-icon li-part-icon--success\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:check\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerRecordedTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerRecordedNote }}</p>\n        <div *ngIf=\"answerItems().length\" class=\"li-part-answer\">\n          <span class=\"li-part-answer-label\">{{ yourAnswerLabel() }}</span>\n          <ng-container *ngFor=\"let item of answerItems()\">\n            <span *ngIf=\"item.html !== null\" class=\"li-part-answer-text\" [innerHTML]=\"item.html\"></span>\n            <!-- the learner's own words: always text, never HTML -->\n            <span *ngIf=\"item.html === null\" class=\"li-part-answer-text\">{{ item.text }}</span>\n          </ng-container>\n        </div>\n        <span class=\"li-part-pill li-part-pill--grey\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ afterQuestionPill() }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 06 \u00B7 time's up, unanswered -->\n      <section *ngSwitchCase=\"'times-up'\" class=\"li-part-screen li-part-status\" data-screen=\"times-up\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:timer\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerTimesUp }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerTimesUpNote }}</p>\n        <p *ngIf=\"submitProblem() as problem\" class=\"li-part-problem\" role=\"alert\">{{ problem }}</p>\n        <p class=\"li-part-info\">\n          <mat-icon svgIcon=\"li:info\" aria-hidden=\"true\"></mat-icon><span>{{ labels.learnerTimesUpMissed }}</span>\n        </p>\n        <span class=\"li-part-pill li-part-pill--grey\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ afterQuestionPill() }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- results on the learner's device (the coordinator's Show results), and the reveal -->\n      <section *ngSwitchCase=\"'results'\" class=\"li-part-screen li-part-run\" data-screen=\"results\">\n        <p class=\"li-part-note\" role=\"status\">\n          <mat-icon aria-hidden=\"true\">insert_chart</mat-icon><strong>{{ labels.learnerResultsTitle }}</strong>\n        </p>\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'review', results: true }\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <section *ngSwitchCase=\"'revealed'\" class=\"li-part-screen li-part-run\" data-screen=\"revealed\">\n        <p class=\"li-part-note li-part-note--done\" role=\"status\">\n          <mat-icon aria-hidden=\"true\">done_all</mat-icon><strong>{{ labels.learnerRevealedTitle }}</strong>\n        </p>\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'review', results: !!results() }\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 07 \u00B7 session complete -->\n      <section *ngSwitchCase=\"'ended'\" class=\"li-part-screen li-part-status\" data-screen=\"ended\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:emoji_events\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerEndedTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerEndedBody }}</p>\n        <button *ngIf=\"listening(backToProgram)\" type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\"\n          (click)=\"goBackToProgram()\">{{ labels.learnerBackToProgram }}</button>\n      </section>\n\n      <!-- G1 \u00B7 trying to reconnect (no question open) -->\n      <section *ngSwitchCase=\"'reconnecting'\" class=\"li-part-screen li-part-status\" data-screen=\"reconnecting\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\">\n          <mat-icon class=\"li-part-spin\" svgIcon=\"li:refresh\"></mat-icon>\n        </span>\n        <h2 class=\"li-part-title\">{{ labels.learnerReconnecting }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerReconnectingBody }}</p>\n        <span class=\"li-part-pill li-part-pill--warn\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ attemptLabel() }}\n        </span>\n        <ng-container *ngTemplateOutlet=\"answersSaved\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- G2 \u00B7 connection lost -->\n      <section *ngSwitchCase=\"'lost'\" class=\"li-part-screen li-part-status\" data-screen=\"lost\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:wifi_off\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerLostTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerLostBody }}</p>\n        <ng-container *ngTemplateOutlet=\"answersSaved\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\" (click)=\"rejoin()\">\n          {{ labels.learnerRejoinSession }}\n        </button>\n        <button *ngIf=\"listening(backToHome)\" type=\"button\" class=\"li-part-link\" (click)=\"goBackToHome()\">\n          {{ labels.learnerBackToHome }}\n        </button>\n      </section>\n\n      <section *ngSwitchCase=\"'not-enrolled'\" class=\"li-part-screen li-part-status\" data-screen=\"not-enrolled\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon>block</mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerNotEnrolled }}</h2>\n      </section>\n\n      <section *ngSwitchCase=\"'full'\" class=\"li-part-screen li-part-status\" data-screen=\"full\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon>block</mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.sessionFull }}</h2>\n      </section>\n    </ng-container>\n  </ng-template>\n</div>\n\n<!-- the question: its number and type, the timer, the text, then the form (answer) or my answer and results (review) -->\n<ng-template #questionView let-mode=\"mode\" let-showResults=\"results\">\n  <div *ngIf=\"question() as q\" class=\"li-part-q\">\n    <div class=\"li-part-q-head\">\n      <span class=\"li-part-q-meta\">{{ meta() }}</span>\n      <sb-uic-li-countdown *ngIf=\"mode === 'answer'\" class=\"li-part-q-timer\" [endsAt]=\"push()?.endsAt\"\n        [clockOffset]=\"clockOffset()\" [closed]=\"!push()?.answersOpen\" [endingSoonSec]=\"endingSoonSec\"\n        [noLimitLabel]=\"labels.noTimeLimit\" [endingSoonLabel]=\"null\">\n      </sb-uic-li-countdown>\n    </div>\n    <h2 *ngFor=\"let item of shownQuestion(); trackBy: trackByQuestion\" class=\"li-part-q-text\" [innerHTML]=\"item.text\"></h2>\n\n    <sb-uic-li-answer-input class=\"li-part-q-form\" [question]=\"q\" [pushId]=\"push()?.pushId || null\" [mode]=\"mode\"\n      [disabled]=\"mode === 'answer' && !session.canAnswer() && !sending()\" [sending]=\"sending()\" [value]=\"myAnswer()\"\n      [correctIds]=\"revealed() ? correct() : null\" [labels]=\"labels\" [submitLabel]=\"mode === 'answer' ? submitLabel() : null\"\n      (submitted)=\"submit($event)\">\n    </sb-uic-li-answer-input>\n    <p *ngIf=\"mode === 'answer' && submitProblem()\" class=\"li-part-problem\" role=\"alert\">{{ submitProblem() }}</p>\n\n    <div *ngIf=\"showResults\" class=\"li-part-results\">\n      <sb-uic-li-results [question]=\"q\" [results]=\"results()\" [textItems]=\"textItems()\" [showNames]=\"false\"\n        [revealed]=\"revealed()\" [correctIds]=\"revealed() ? correct() : null\" [highlightId]=\"highlightId()\"\n        [emptyLabel]=\"labels.noResponses\" [anonymousLabel]=\"labels.anonymous\" [correctLabel]=\"labels.correctAnswer\"\n        [columns]=\"1\">\n      </sb-uic-li-results>\n    </div>\n  </div>\n</ng-template>\n\n<!-- G1 / G2: what the learner already sent is safe -->\n<ng-template #answersSaved>\n  <p class=\"li-part-saved\">\n    <mat-icon svgIcon=\"li:check_circle\" aria-hidden=\"true\"></mat-icon><span>{{ labels.learnerAnswersSaved }}</span>\n  </p>\n</ng-template>\n\n<!-- the program, its facilitator and who is in the room (joined, waiting for the coordinator) -->\n<ng-template #programCard>\n  <div *ngIf=\"program?.title\" class=\"li-part-program\">\n    <span *ngIf=\"program?.category\" class=\"li-part-program-chip\">{{ program?.category }}</span>\n    <h3 class=\"li-part-program-title\">{{ program?.title }}</h3>\n    <div *ngIf=\"program?.facilitator\" class=\"li-part-program-by\">\n      <span class=\"li-part-avatar\" aria-hidden=\"true\">{{ initials(program?.facilitator) }}</span>\n      <span class=\"li-part-program-by-text\">\n        <span class=\"li-part-program-by-label\">{{ labels.learnerFacilitatedBy }}</span>\n        <span class=\"li-part-program-by-name\">{{ program?.facilitator }}</span>\n      </span>\n    </div>\n    <div *ngIf=\"participantsLabel() as joinedLabel\" class=\"li-part-program-count\">\n      <mat-icon svgIcon=\"li:group\" aria-hidden=\"true\"></mat-icon>{{ joinedLabel }}\n    </div>\n  </div>\n</ng-template>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}:host:fullscreen{overflow:auto;padding:24px 32px;background:var(--li-surface, #ffffff)}:host{--li-countdown-running: #c35a00;--li-countdown-running-bg: #fdf0e3}.li-part{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;min-height:420px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-part-screen{animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-screen{animation:none!important;transition:none!important}}.li-part-bar{display:flex;align-items:center;gap:12px;min-height:32px}.li-part-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);background:var(--li-ended-bg, #ededed);font-size:12px;font-weight:700;line-height:1;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap;color:var(--li-ended, #4d4d4d)}.li-part-chip--waiting .li-part-chip-dot{background:#f29100}.li-part-chip--live{background:var(--li-live, #d93025);color:#fff}.li-part-chip--reconnecting{background:#f29100;color:#fff}.li-part-chip--offline .li-part-chip-dot{background:#8a8a8a}.li-part-chip-dot{width:6px;height:6px;border-radius:50%;background:currentColor}button.li-btn.li-part-fullscreen{margin-left:auto}button.li-btn.li-part-fullscreen+button.li-btn.li-part-minimize{margin-left:0}button.li-btn.li-part-minimize{height:32px;margin-left:auto;padding:0 14px;border-radius:16px;font-size:13px}button.li-btn.li-part-minimize .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-part-mini{display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px dashed var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-page-bg, #f5f7fa);font-size:14px;line-height:20px;color:var(--li-text-muted, rgba(0, 0, 0, .6));animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-mini{animation:none!important;transition:none!important}}.li-part-mini>.mat-icon{flex:0 0 auto;color:var(--li-primary, #1b4ca1)}.li-part-mini-text{flex:1 1 auto}button.li-btn.li-part-restore{height:36px;padding:0 18px;border-radius:18px;font-size:13px}button.li-btn.li-part-restore .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-part-status{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;gap:14px;width:100%;max-width:560px;margin:0 auto;padding:32px 16px 24px;text-align:center}.li-part-icon{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;box-sizing:border-box;width:84px;height:84px;margin:24px 0 20px;border-radius:50%;background:#e9edf5;box-shadow:0 0 0 12px #dde3ef,0 0 0 24px #f2f4f9;color:var(--li-primary, #1b4ca1)}.li-part-icon .mat-icon{width:32px;height:32px;font-size:32px;line-height:32px}.li-part-icon .li-part-icon-glyph--tall{width:38px;height:38px}.li-part-icon--success,.li-part-icon--warn,.li-part-icon--error{width:112px;height:112px;margin:0 0 4px;box-shadow:none}.li-part-icon--success .mat-icon,.li-part-icon--warn .mat-icon,.li-part-icon--error .mat-icon{width:44px;height:44px;font-size:44px;line-height:44px}.li-part-icon--success{background:#e6f4e8;color:#2e7d32}.li-part-icon--warn{background:#fdf0e3;color:#e08a2c}.li-part-icon--error{background:#fbe9e7;color:#c62828}.li-part-title{margin:4px 0 0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:600;line-height:30px;color:var(--li-text, #1f1f1f)}.li-part-body{margin:0;font-size:16px;line-height:24px;color:#4a5160}.li-part-pill{display:inline-flex;align-items:center;gap:10px;min-height:36px;padding:6px 18px;border-radius:var(--li-radius-pill, 999px);font-size:14px;line-height:20px}.li-part-pill--grey{background:#f2f4f7;color:#3d4350}.li-part-pill--grey .li-part-dots{color:var(--li-primary, #1b4ca1)}.li-part-pill--green{background:var(--li-joined-bg, #e8f5e9);color:var(--li-joined, #1e8a2e)}.li-part-pill--green .li-part-dot{background:var(--li-joined, #1e8a2e)}.li-part-pill--warn{background:#fdf3e7;color:#3d4350}.li-part-pill--warn .li-part-dots{color:#e08a2c}.li-part-dot{width:9px;height:9px;border-radius:50%}.li-part-dots{display:inline-flex;gap:4px}.li-part-dots i{width:7px;height:7px;border-radius:50%;background:currentColor;animation:li-part-dot 1.2s infinite ease-in-out both}@media(prefers-reduced-motion:reduce){.li-part-dots i{animation:none!important;transition:none!important}}.li-part-dots i:nth-child(2){animation-delay:.2s}.li-part-dots i:nth-child(3){animation-delay:.4s}@keyframes li-part-dot{0%,80%,to{opacity:.3}40%{opacity:1}}.li-part-spinner{box-sizing:border-box;display:inline-block;width:28px;height:28px;border:3px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-part-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-part-spin{animation:li-part-spin 1.6s linear infinite}@media(prefers-reduced-motion:reduce){.li-part-spin{animation:none!important;transition:none!important}}@keyframes li-part-spin{to{transform:rotate(360deg)}}button.li-btn.li-part-action{gap:10px;height:44px;min-width:280px;margin-top:4px;padding:0 28px;border-radius:22px;font-size:15px}button.li-btn.li-part-action .mat-icon{width:20px;height:20px;font-size:20px;line-height:20px}button.li-btn.li-part-wide{width:100%;max-width:420px;height:48px;border-radius:24px;font-size:16px}button.li-btn.li-part-leave{gap:10px;align-self:center;height:44px;min-width:240px;margin-top:4px;padding:0 24px;border-color:#d0453a;border-radius:22px;font-size:15px;color:#c62828}button.li-btn.li-part-leave .mat-icon{width:22px;height:22px;font-size:22px;line-height:22px}button.li-btn.li-part-leave:hover:not(:disabled){background:var(--li-error-bg, #fdecea)}button.li-part-link{margin:8px auto 0;padding:6px 10px;border:0;border-radius:6px;background:transparent;font-family:inherit;font-size:15px;font-weight:600;line-height:20px;color:var(--li-primary, #1b4ca1);cursor:pointer}button.li-part-link:hover{text-decoration:underline}button.li-part-link:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-part-join-form{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:4px}.li-part-code-label{font-size:14px;line-height:20px;color:var(--li-text, #1f1f1f)}.li-part-code{width:200px;height:48px;padding:0 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:#fff;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:24px;font-weight:600;letter-spacing:8px;text-align:center;color:var(--li-text, #1f1f1f)}.li-part-code::placeholder{color:var(--li-border, #e0e4ea)}.li-part-code:focus{outline:none;border-color:var(--li-primary, #1b4ca1);box-shadow:0 0 0 2px var(--li-primary-soft, #e8eef8)}.li-part-code.li-part-code--error{border-color:var(--li-error, #b3261e)}button.li-btn.li-part-join:disabled{opacity:.5;cursor:not-allowed}.li-part-answer{display:flex;flex-direction:column;gap:4px;box-sizing:border-box;width:100%;margin-top:8px;padding:16px 20px;border-radius:12px;background:#e8eef8;text-align:left}.li-part-answer-label{font-size:13px;font-weight:600;line-height:18px;letter-spacing:.4px;text-transform:uppercase;color:#4f6286}.li-part-answer-text{font-size:18px;font-weight:500;line-height:26px;word-break:break-word;color:var(--li-primary, #1b4ca1)}.li-part-answer-text ::ng-deep p{margin:0}.li-part-info,.li-part-saved{display:flex;align-items:flex-start;gap:12px;box-sizing:border-box;width:100%;margin:8px 0 0;padding:14px 18px;border-radius:12px;font-size:15px;line-height:22px;text-align:left}.li-part-info .mat-icon,.li-part-saved .mat-icon{flex:0 0 auto;width:22px;height:22px;font-size:22px;line-height:22px}.li-part-info{background:#f2f4f7;color:#2f3440}.li-part-info .mat-icon{color:#5f6673}.li-part-saved{background:#e8f5e9;color:#1f3b23}.li-part-saved .mat-icon{color:#2e7d32}.li-part-program{box-sizing:border-box;width:100%;margin-top:14px;padding:20px 24px;border-radius:16px;background:linear-gradient(135deg,#2a4d9b,#13214a);text-align:left;color:#fff}.li-part-program-chip{display:inline-block;padding:4px 10px;border-radius:6px;background:#ffffff29;font-size:12px;font-weight:600;line-height:16px;letter-spacing:.4px;text-transform:uppercase}.li-part-program-title{margin:12px 0 14px;font-size:20px;font-weight:600;line-height:28px}.li-part-program-by{display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.2)}.li-part-avatar{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:#f0a64a;font-size:14px;font-weight:600;color:#fff}.li-part-program-by-text{display:flex;flex-direction:column}.li-part-program-by-label{font-size:13px;line-height:18px;color:#ffffffbf}.li-part-program-by-name{font-size:16px;line-height:22px}.li-part-program-count{display:flex;align-items:center;gap:10px;padding-top:14px;font-size:14px;line-height:20px;color:#ffffffe6}.li-part-program-count .mat-icon{width:22px;height:22px;font-size:22px;line-height:22px}.li-part-how{width:100%;margin-top:8px;text-align:left}.li-part-how-title{margin:0 0 10px;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:18px;font-weight:600;line-height:26px}.li-part-how-steps{display:flex;flex-direction:column;gap:12px;margin:0;padding:0;list-style:none}.li-part-how-steps li{display:flex;align-items:center;gap:14px;font-size:15px;line-height:22px}.li-part-how-n{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:#e8eef8;font-size:13px;font-weight:600;color:var(--li-primary, #1b4ca1)}.li-part-run{display:flex;flex-direction:column;gap:14px;width:100%;max-width:720px;margin:0 auto}.li-part-q{display:flex;flex-direction:column;gap:12px}.li-part-q-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:28px}.li-part-q-meta{font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-part-q-timer{margin-left:auto}.li-part-q-text{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:600;line-height:32px;word-break:break-word;color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-q-text{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-part-q-text{overflow-wrap:anywhere}.li-part-q-text ::ng-deep p{margin:0}.li-part-q-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-part-q-form{margin-top:2px}.li-part-note{display:flex;align-items:center;gap:8px;margin:0;padding:10px 14px;border-radius:8px;background:var(--li-info-bg, #e8eef8);font-size:14px;line-height:20px;color:var(--li-info, #1b4ca1)}.li-part-note .mat-icon{flex:0 0 auto;width:20px;height:20px;font-size:20px}.li-part-note--done{background:var(--li-completed-bg, #e8f5e9);color:var(--li-completed, #1e8a2e)}.li-part-problem{margin:0;font-size:13px;line-height:18px;color:var(--li-error, #b3261e)}.li-part-results{padding-top:12px;border-top:1px solid var(--li-border, #e0e4ea)}@media only screen and (max-width:599px){.li-part{min-height:260px}.li-part-status{padding:20px 8px}.li-part-title,.li-part-q-text{font-size:20px;line-height:28px}button.li-btn.li-part-action,button.li-btn.li-part-leave{width:100%;min-width:0}}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgTemplateOutlet, selector: "[ngTemplateOutlet]", inputs: ["ngTemplateOutletContext", "ngTemplateOutlet", "ngTemplateOutletInjector"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiBannerComponent, selector: "sb-uic-li-banner", inputs: ["tone", "text", "actionLabel", "actionDisabled"], outputs: ["action"] }, { kind: "component", type: LiResultsComponent, selector: "sb-uic-li-results", inputs: ["question", "results", "total", "revealed", "correctIds", "variant", "textItems", "showNames", "columns", "highlightId", "emptyLabel", "anonymousLabel", "textLimit", "viewMoreLabel", "viewLessLabel", "correctLabel"] }, { kind: "component", type: LiCountdownComponent, selector: "sb-uic-li-countdown", inputs: ["endsAt", "clockOffset", "closed", "endingSoonSec", "noLimitLabel", "endingSoonLabel"] }, { kind: "component", type: LiAnswerInputComponent, selector: "sb-uic-li-answer-input", inputs: ["question", "pushId", "mode", "disabled", "sending", "value", "correctIds", "labels", "submitLabel"], outputs: ["submitted"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiParticipantComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-participant', changeDetection: ChangeDetectionStrategy.OnPush, providers: [LiTelemetry], standalone: false, template: "<div class=\"li-part\" aria-live=\"polite\">\n\n  <!-- not the offline session's day (server date): upcoming greys Join out, past is over -->\n  <ng-container *ngIf=\"dayGate() as gate; else onTheDay\">\n    <section *ngIf=\"gate === 'past'\" class=\"li-part-screen li-part-status\" data-screen=\"over\">\n      <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:info\"></mat-icon></span>\n      <h2 class=\"li-part-title\">{{ labels.learnerSessionOverTitle }}</h2>\n      <p class=\"li-part-body\">{{ labels.learnerSessionOverBody }}</p>\n      <button *ngIf=\"listening(backToProgram)\" type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\"\n              (click)=\"goBackToProgram()\">{{ labels.learnerBackToProgram }}</button>\n    </section>\n    <section *ngIf=\"gate === 'upcoming'\" class=\"li-part-screen li-part-status\" data-screen=\"upcoming\">\n      <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:co_present\"></mat-icon></span>\n      <h2 class=\"li-part-title\">{{ labels.learnerJoinTitle }}</h2>\n      <p class=\"li-part-body\">{{ labels.learnerUpcomingBody }}</p>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-join\" disabled>\n        <mat-icon svgIcon=\"li:play_arrow\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerJoin }}\n      </button>\n    </section>\n  </ng-container>\n\n  <ng-template #onTheDay>\n    <!-- another Live Interaction is joined -->\n    <section *ngIf=\"busy(); else ownRun\" class=\"li-part-screen li-part-status\" data-screen=\"busy\">\n      <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon>swap_horiz</mat-icon></span>\n      <p class=\"li-part-body\">{{ labels.learnerSwitchPrompt }}</p>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-action\" (click)=\"switchHere()\">{{ labels.learnerSwitchYes }}</button>\n    </section>\n  </ng-template>\n\n  <ng-template #ownRun>\n    <!-- minimized to the PiP: a strip with Restore -->\n    <section *ngIf=\"minimized(); else fullStage\" class=\"li-part-mini\" data-screen=\"minimized\">\n      <mat-icon aria-hidden=\"true\">picture_in_picture_alt</mat-icon>\n      <span class=\"li-part-mini-text\">{{ labels.learnerMinimized }}</span>\n      <button type=\"button\" class=\"li-btn li-btn-primary li-part-restore\" (click)=\"restore()\">\n        <mat-icon aria-hidden=\"true\">fullscreen</mat-icon>{{ labels.learnerRestore }}\n      </button>\n    </section>\n  </ng-template>\n\n  <ng-template #fullStage>\n    <!-- the Figma header's status (NOT STARTED, LIVE, RECONNECTING, OFFLINE), Full screen and Minimize -->\n    <div *ngIf=\"statusChip() || canMinimize() || canFullscreen\" class=\"li-part-bar\">\n      <span *ngIf=\"statusChip() as chip\" class=\"li-part-chip\" [ngClass]=\"'li-part-chip--' + chip.kind\" role=\"status\">\n        <span class=\"li-part-chip-dot\" aria-hidden=\"true\"></span>{{ chip.label }}\n      </span>\n      <button *ngIf=\"canFullscreen\" type=\"button\" class=\"li-btn li-part-minimize li-part-fullscreen\"\n              [attr.aria-pressed]=\"fullscreen()\" (click)=\"toggleFullscreen()\">\n        <mat-icon aria-hidden=\"true\">{{ fullscreen() ? 'fullscreen_exit' : 'fullscreen' }}</mat-icon>{{ fullscreen() ? labels.learnerExitFullscreen : labels.learnerFullscreen }}\n      </button>\n      <button *ngIf=\"canMinimize()\" type=\"button\" class=\"li-btn li-part-minimize\" (click)=\"minimize()\">\n        <mat-icon aria-hidden=\"true\">picture_in_picture_alt</mat-icon>{{ labels.learnerMinimize }}\n      </button>\n    </div>\n\n    <sb-uic-li-banner *ngIf=\"paused()\" class=\"li-part-banner\" tone=\"warn\" [text]=\"labels.learnerPaused\"></sb-uic-li-banner>\n\n    <ng-container [ngSwitch]=\"stageScreen()\">\n\n      <section *ngSwitchCase=\"'connecting'\" class=\"li-part-screen li-part-status\" data-screen=\"connecting\">\n        <span class=\"li-part-spinner\" aria-hidden=\"true\"></span>\n        <p class=\"li-part-body\">{{ labels.connecting }}</p>\n      </section>\n\n      <!-- 02 \u00B7 not started: before Join (\"hasn't started yet\"), or joined and waiting for the coordinator -->\n      <section *ngSwitchCase=\"'not-started'\" class=\"li-part-screen li-part-status\" data-screen=\"not-started\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon class=\"li-part-icon-glyph--tall\" svgIcon=\"li:hourglass_top\"></mat-icon></span>\n        <ng-container *ngIf=\"!joined(); else waitingToStart\">\n          <h2 class=\"li-part-title\">{{ labels.learnerNotStartedTitle }}</h2>\n          <p class=\"li-part-body\">{{ labels.learnerNotStartedBody }}</p>\n          <span class=\"li-part-pill li-part-pill--grey\">\n            <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerNotStartedPill }}\n          </span>\n        </ng-container>\n        <ng-template #waitingToStart>\n          <h2 class=\"li-part-title\">{{ labels.learnerWaitingStartTitle }}</h2>\n          <p class=\"li-part-body\">{{ labels.learnerWaitingStartBody }}</p>\n          <span class=\"li-part-pill li-part-pill--grey\">\n            <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerWaitingStartPill }}\n          </span>\n          <ng-container *ngTemplateOutlet=\"programCard\"></ng-container>\n          <div class=\"li-part-how\">\n            <h3 class=\"li-part-how-title\">{{ labels.learnerHowItWorks }}</h3>\n            <ol class=\"li-part-how-steps\">\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">1</span>{{ labels.learnerHowStep1 }}</li>\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">2</span>{{ labels.learnerHowStep2 }}</li>\n              <li><span class=\"li-part-how-n\" aria-hidden=\"true\">3</span>{{ labels.learnerHowStep3 }}</li>\n            </ol>\n          </div>\n          <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n        </ng-template>\n      </section>\n\n      <!-- 02 \u00B7 started: the code, Join -->\n      <section *ngSwitchCase=\"'started'\" class=\"li-part-screen li-part-status\" data-screen=\"started\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:co_present\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ startedKnown() ? labels.learnerStartedTitle : labels.learnerJoinTitle }}</h2>\n        <p class=\"li-part-body\">{{ startedKnown() ? labels.learnerStartedBody : labels.learnerJoinBody }}</p>\n        <form class=\"li-part-join-form\" novalidate (submit)=\"$event.preventDefault(); join()\">\n          <ng-container *ngIf=\"askCode\">\n            <label class=\"li-part-code-label\" for=\"li-part-code\">{{ labels.learnerCodeLabel }}</label>\n            <input id=\"li-part-code\" class=\"li-part-code\" type=\"text\" inputmode=\"numeric\" autocomplete=\"one-time-code\"\n              [attr.maxlength]=\"codeLength\" [placeholder]=\"labels.learnerCodePlaceholder\" [value]=\"code()\"\n              [class.li-part-code--error]=\"!!codeProblem()\" [attr.aria-invalid]=\"!!codeProblem()\"\n              [attr.aria-describedby]=\"codeProblem() ? 'li-part-code-problem' : null\" (input)=\"onCodeInput($event)\">\n          </ng-container>\n          <!-- why the last Join did not get in: not started yet, or (with the code field) a wrong code -->\n          <p *ngIf=\"codeProblem() as problem\" id=\"li-part-code-problem\" class=\"li-part-problem\" role=\"alert\">{{ problem }}</p>\n          <button type=\"submit\" class=\"li-btn li-btn-primary li-part-action li-part-join\" [disabled]=\"!canJoin()\">\n            <mat-icon svgIcon=\"li:play_arrow\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerJoin }}\n          </button>\n        </form>\n        <span *ngIf=\"startedKnown()\" class=\"li-part-pill li-part-pill--green\"><span class=\"li-part-dot\" aria-hidden=\"true\"></span>{{ labels.learnerStartedPill }}</span>\n      </section>\n\n      <!-- 02 \u00B7 in the room, no question yet -->\n      <section *ngSwitchCase=\"'waiting'\" class=\"li-part-screen li-part-status\" data-screen=\"waiting\">\n        <span class=\"li-part-icon\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:pending_actions\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerWaitingTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerWaitingBody }}</p>\n        <span class=\"li-part-pill li-part-pill--green\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ labels.learnerWaitingPill }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 03 / 04 / 08 / 09 \u00B7 a question open: also while reconnecting, so the pick is kept -->\n      <section *ngSwitchCase=\"'question'\" class=\"li-part-screen li-part-run\" [attr.data-screen]=\"screen()\">\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'answer' }\"></ng-container>\n        <button *ngIf=\"joined()\" type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 05 \u00B7 response recorded -->\n      <section *ngSwitchCase=\"'recorded'\" class=\"li-part-screen li-part-status\" data-screen=\"recorded\">\n        <span class=\"li-part-icon li-part-icon--success\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:check\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerRecordedTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerRecordedNote }}</p>\n        <div *ngIf=\"answerItems().length\" class=\"li-part-answer\">\n          <span class=\"li-part-answer-label\">{{ yourAnswerLabel() }}</span>\n          <ng-container *ngFor=\"let item of answerItems()\">\n            <span *ngIf=\"item.html !== null\" class=\"li-part-answer-text\" [innerHTML]=\"item.html\"></span>\n            <!-- the learner's own words: always text, never HTML -->\n            <span *ngIf=\"item.html === null\" class=\"li-part-answer-text\">{{ item.text }}</span>\n          </ng-container>\n        </div>\n        <span class=\"li-part-pill li-part-pill--grey\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ afterQuestionPill() }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 06 \u00B7 time's up, unanswered -->\n      <section *ngSwitchCase=\"'times-up'\" class=\"li-part-screen li-part-status\" data-screen=\"times-up\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:timer\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerTimesUp }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerTimesUpNote }}</p>\n        <p *ngIf=\"submitProblem() as problem\" class=\"li-part-problem\" role=\"alert\">{{ problem }}</p>\n        <p class=\"li-part-info\">\n          <mat-icon svgIcon=\"li:info\" aria-hidden=\"true\"></mat-icon><span>{{ labels.learnerTimesUpMissed }}</span>\n        </p>\n        <span class=\"li-part-pill li-part-pill--grey\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ afterQuestionPill() }}\n        </span>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- results on the learner's device (the coordinator's Show results), and the reveal -->\n      <section *ngSwitchCase=\"'results'\" class=\"li-part-screen li-part-run\" data-screen=\"results\">\n        <p class=\"li-part-note\" role=\"status\">\n          <mat-icon aria-hidden=\"true\">insert_chart</mat-icon><strong>{{ labels.learnerResultsTitle }}</strong>\n        </p>\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'review', results: true }\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <section *ngSwitchCase=\"'revealed'\" class=\"li-part-screen li-part-run\" data-screen=\"revealed\">\n        <p class=\"li-part-note li-part-note--done\" role=\"status\">\n          <mat-icon aria-hidden=\"true\">done_all</mat-icon><strong>{{ labels.learnerRevealedTitle }}</strong>\n        </p>\n        <ng-container *ngTemplateOutlet=\"questionView; context: { mode: 'review', results: !!results() }\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- 07 \u00B7 session complete -->\n      <section *ngSwitchCase=\"'ended'\" class=\"li-part-screen li-part-status\" data-screen=\"ended\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:emoji_events\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerEndedTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerEndedBody }}</p>\n        <button *ngIf=\"listening(backToProgram)\" type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\"\n          (click)=\"goBackToProgram()\">{{ labels.learnerBackToProgram }}</button>\n      </section>\n\n      <!-- G1 \u00B7 trying to reconnect (no question open) -->\n      <section *ngSwitchCase=\"'reconnecting'\" class=\"li-part-screen li-part-status\" data-screen=\"reconnecting\">\n        <span class=\"li-part-icon li-part-icon--warn\" aria-hidden=\"true\">\n          <mat-icon class=\"li-part-spin\" svgIcon=\"li:refresh\"></mat-icon>\n        </span>\n        <h2 class=\"li-part-title\">{{ labels.learnerReconnecting }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerReconnectingBody }}</p>\n        <span class=\"li-part-pill li-part-pill--warn\">\n          <span class=\"li-part-dots\" aria-hidden=\"true\"><i></i><i></i><i></i></span>{{ attemptLabel() }}\n        </span>\n        <ng-container *ngTemplateOutlet=\"answersSaved\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-part-leave\" (click)=\"leave()\">\n          <mat-icon svgIcon=\"li:logout\" aria-hidden=\"true\"></mat-icon>{{ labels.learnerLeave }}\n        </button>\n      </section>\n\n      <!-- G2 \u00B7 connection lost -->\n      <section *ngSwitchCase=\"'lost'\" class=\"li-part-screen li-part-status\" data-screen=\"lost\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon svgIcon=\"li:wifi_off\"></mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerLostTitle }}</h2>\n        <p class=\"li-part-body\">{{ labels.learnerLostBody }}</p>\n        <ng-container *ngTemplateOutlet=\"answersSaved\"></ng-container>\n        <button type=\"button\" class=\"li-btn li-btn-primary li-part-action li-part-wide\" (click)=\"rejoin()\">\n          {{ labels.learnerRejoinSession }}\n        </button>\n        <button *ngIf=\"listening(backToHome)\" type=\"button\" class=\"li-part-link\" (click)=\"goBackToHome()\">\n          {{ labels.learnerBackToHome }}\n        </button>\n      </section>\n\n      <section *ngSwitchCase=\"'not-enrolled'\" class=\"li-part-screen li-part-status\" data-screen=\"not-enrolled\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon>block</mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.learnerNotEnrolled }}</h2>\n      </section>\n\n      <section *ngSwitchCase=\"'full'\" class=\"li-part-screen li-part-status\" data-screen=\"full\">\n        <span class=\"li-part-icon li-part-icon--error\" aria-hidden=\"true\"><mat-icon>block</mat-icon></span>\n        <h2 class=\"li-part-title\">{{ labels.sessionFull }}</h2>\n      </section>\n    </ng-container>\n  </ng-template>\n</div>\n\n<!-- the question: its number and type, the timer, the text, then the form (answer) or my answer and results (review) -->\n<ng-template #questionView let-mode=\"mode\" let-showResults=\"results\">\n  <div *ngIf=\"question() as q\" class=\"li-part-q\">\n    <div class=\"li-part-q-head\">\n      <span class=\"li-part-q-meta\">{{ meta() }}</span>\n      <sb-uic-li-countdown *ngIf=\"mode === 'answer'\" class=\"li-part-q-timer\" [endsAt]=\"push()?.endsAt\"\n        [clockOffset]=\"clockOffset()\" [closed]=\"!push()?.answersOpen\" [endingSoonSec]=\"endingSoonSec\"\n        [noLimitLabel]=\"labels.noTimeLimit\" [endingSoonLabel]=\"null\">\n      </sb-uic-li-countdown>\n    </div>\n    <h2 *ngFor=\"let item of shownQuestion(); trackBy: trackByQuestion\" class=\"li-part-q-text\" [innerHTML]=\"item.text\"></h2>\n\n    <sb-uic-li-answer-input class=\"li-part-q-form\" [question]=\"q\" [pushId]=\"push()?.pushId || null\" [mode]=\"mode\"\n      [disabled]=\"mode === 'answer' && !session.canAnswer() && !sending()\" [sending]=\"sending()\" [value]=\"myAnswer()\"\n      [correctIds]=\"revealed() ? correct() : null\" [labels]=\"labels\" [submitLabel]=\"mode === 'answer' ? submitLabel() : null\"\n      (submitted)=\"submit($event)\">\n    </sb-uic-li-answer-input>\n    <p *ngIf=\"mode === 'answer' && submitProblem()\" class=\"li-part-problem\" role=\"alert\">{{ submitProblem() }}</p>\n\n    <div *ngIf=\"showResults\" class=\"li-part-results\">\n      <sb-uic-li-results [question]=\"q\" [results]=\"results()\" [textItems]=\"textItems()\" [showNames]=\"false\"\n        [revealed]=\"revealed()\" [correctIds]=\"revealed() ? correct() : null\" [highlightId]=\"highlightId()\"\n        [emptyLabel]=\"labels.noResponses\" [anonymousLabel]=\"labels.anonymous\" [correctLabel]=\"labels.correctAnswer\"\n        [columns]=\"1\">\n      </sb-uic-li-results>\n    </div>\n  </div>\n</ng-template>\n\n<!-- G1 / G2: what the learner already sent is safe -->\n<ng-template #answersSaved>\n  <p class=\"li-part-saved\">\n    <mat-icon svgIcon=\"li:check_circle\" aria-hidden=\"true\"></mat-icon><span>{{ labels.learnerAnswersSaved }}</span>\n  </p>\n</ng-template>\n\n<!-- the program, its facilitator and who is in the room (joined, waiting for the coordinator) -->\n<ng-template #programCard>\n  <div *ngIf=\"program?.title\" class=\"li-part-program\">\n    <span *ngIf=\"program?.category\" class=\"li-part-program-chip\">{{ program?.category }}</span>\n    <h3 class=\"li-part-program-title\">{{ program?.title }}</h3>\n    <div *ngIf=\"program?.facilitator\" class=\"li-part-program-by\">\n      <span class=\"li-part-avatar\" aria-hidden=\"true\">{{ initials(program?.facilitator) }}</span>\n      <span class=\"li-part-program-by-text\">\n        <span class=\"li-part-program-by-label\">{{ labels.learnerFacilitatedBy }}</span>\n        <span class=\"li-part-program-by-name\">{{ program?.facilitator }}</span>\n      </span>\n    </div>\n    <div *ngIf=\"participantsLabel() as joinedLabel\" class=\"li-part-program-count\">\n      <mat-icon svgIcon=\"li:group\" aria-hidden=\"true\"></mat-icon>{{ joinedLabel }}\n    </div>\n  </div>\n</ng-template>\n", styles: ["button.li-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:64px;margin:0;padding:0 14px;border:1px solid #1b4ca1;border-radius:14px;background:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;color:#1b4ca1;cursor:pointer;white-space:nowrap}button.li-btn .mat-icon{width:16px;height:16px;font-size:16px;line-height:16px}button.li-btn:hover:not(:disabled){background:#eef2fa}button.li-btn:disabled{border-color:#d0d0d0;color:#9e9e9e;cursor:default}button.li-btn.li-btn-primary{background:#1b4ca1;color:#fff}button.li-btn.li-btn-primary:hover:not(:disabled){background:#163f86}button.li-btn.li-btn-primary:disabled{border-color:#b3c2df;background:#b3c2df;color:#fff}button.li-icon-btn{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#4d4d4d;cursor:pointer}button.li-icon-btn .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}button.li-icon-btn:hover:not(:disabled){background:#0000000f}button.li-icon-btn:disabled{color:#00000042;cursor:default}.li-choice{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:12px;line-height:16px;color:#1f1f1f;cursor:pointer}.li-choice input{width:14px;height:14px;margin:0;accent-color:#1b4ca1;cursor:pointer}.li-choice input:disabled,.li-choice input:disabled+span{cursor:default;opacity:.6}.li-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}:host{display:block}:host:fullscreen{overflow:auto;padding:24px 32px;background:var(--li-surface, #ffffff)}:host{--li-countdown-running: #c35a00;--li-countdown-running-bg: #fdf0e3}.li-part{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;min-height:420px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}.li-part-screen{animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-screen{animation:none!important;transition:none!important}}.li-part-bar{display:flex;align-items:center;gap:12px;min-height:32px}.li-part-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:var(--li-radius-pill, 999px);background:var(--li-ended-bg, #ededed);font-size:12px;font-weight:700;line-height:1;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap;color:var(--li-ended, #4d4d4d)}.li-part-chip--waiting .li-part-chip-dot{background:#f29100}.li-part-chip--live{background:var(--li-live, #d93025);color:#fff}.li-part-chip--reconnecting{background:#f29100;color:#fff}.li-part-chip--offline .li-part-chip-dot{background:#8a8a8a}.li-part-chip-dot{width:6px;height:6px;border-radius:50%;background:currentColor}button.li-btn.li-part-fullscreen{margin-left:auto}button.li-btn.li-part-fullscreen+button.li-btn.li-part-minimize{margin-left:0}button.li-btn.li-part-minimize{height:32px;margin-left:auto;padding:0 14px;border-radius:16px;font-size:13px}button.li-btn.li-part-minimize .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-part-mini{display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px dashed var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-page-bg, #f5f7fa);font-size:14px;line-height:20px;color:var(--li-text-muted, rgba(0, 0, 0, .6));animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-mini{animation:none!important;transition:none!important}}.li-part-mini>.mat-icon{flex:0 0 auto;color:var(--li-primary, #1b4ca1)}.li-part-mini-text{flex:1 1 auto}button.li-btn.li-part-restore{height:36px;padding:0 18px;border-radius:18px;font-size:13px}button.li-btn.li-part-restore .mat-icon{width:18px;height:18px;font-size:18px;line-height:18px}.li-part-status{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;gap:14px;width:100%;max-width:560px;margin:0 auto;padding:32px 16px 24px;text-align:center}.li-part-icon{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;box-sizing:border-box;width:84px;height:84px;margin:24px 0 20px;border-radius:50%;background:#e9edf5;box-shadow:0 0 0 12px #dde3ef,0 0 0 24px #f2f4f9;color:var(--li-primary, #1b4ca1)}.li-part-icon .mat-icon{width:32px;height:32px;font-size:32px;line-height:32px}.li-part-icon .li-part-icon-glyph--tall{width:38px;height:38px}.li-part-icon--success,.li-part-icon--warn,.li-part-icon--error{width:112px;height:112px;margin:0 0 4px;box-shadow:none}.li-part-icon--success .mat-icon,.li-part-icon--warn .mat-icon,.li-part-icon--error .mat-icon{width:44px;height:44px;font-size:44px;line-height:44px}.li-part-icon--success{background:#e6f4e8;color:#2e7d32}.li-part-icon--warn{background:#fdf0e3;color:#e08a2c}.li-part-icon--error{background:#fbe9e7;color:#c62828}.li-part-title{margin:4px 0 0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:600;line-height:30px;color:var(--li-text, #1f1f1f)}.li-part-body{margin:0;font-size:16px;line-height:24px;color:#4a5160}.li-part-pill{display:inline-flex;align-items:center;gap:10px;min-height:36px;padding:6px 18px;border-radius:var(--li-radius-pill, 999px);font-size:14px;line-height:20px}.li-part-pill--grey{background:#f2f4f7;color:#3d4350}.li-part-pill--grey .li-part-dots{color:var(--li-primary, #1b4ca1)}.li-part-pill--green{background:var(--li-joined-bg, #e8f5e9);color:var(--li-joined, #1e8a2e)}.li-part-pill--green .li-part-dot{background:var(--li-joined, #1e8a2e)}.li-part-pill--warn{background:#fdf3e7;color:#3d4350}.li-part-pill--warn .li-part-dots{color:#e08a2c}.li-part-dot{width:9px;height:9px;border-radius:50%}.li-part-dots{display:inline-flex;gap:4px}.li-part-dots i{width:7px;height:7px;border-radius:50%;background:currentColor;animation:li-part-dot 1.2s infinite ease-in-out both}@media(prefers-reduced-motion:reduce){.li-part-dots i{animation:none!important;transition:none!important}}.li-part-dots i:nth-child(2){animation-delay:.2s}.li-part-dots i:nth-child(3){animation-delay:.4s}@keyframes li-part-dot{0%,80%,to{opacity:.3}40%{opacity:1}}.li-part-spinner{box-sizing:border-box;display:inline-block;width:28px;height:28px;border:3px solid currentColor;border-right-color:transparent;border-radius:50%;animation:li-spin .8s linear infinite}@media(prefers-reduced-motion:reduce){.li-part-spinner{animation:none!important;transition:none!important}}@keyframes li-spin{to{transform:rotate(360deg)}}.li-part-spin{animation:li-part-spin 1.6s linear infinite}@media(prefers-reduced-motion:reduce){.li-part-spin{animation:none!important;transition:none!important}}@keyframes li-part-spin{to{transform:rotate(360deg)}}button.li-btn.li-part-action{gap:10px;height:44px;min-width:280px;margin-top:4px;padding:0 28px;border-radius:22px;font-size:15px}button.li-btn.li-part-action .mat-icon{width:20px;height:20px;font-size:20px;line-height:20px}button.li-btn.li-part-wide{width:100%;max-width:420px;height:48px;border-radius:24px;font-size:16px}button.li-btn.li-part-leave{gap:10px;align-self:center;height:44px;min-width:240px;margin-top:4px;padding:0 24px;border-color:#d0453a;border-radius:22px;font-size:15px;color:#c62828}button.li-btn.li-part-leave .mat-icon{width:22px;height:22px;font-size:22px;line-height:22px}button.li-btn.li-part-leave:hover:not(:disabled){background:var(--li-error-bg, #fdecea)}button.li-part-link{margin:8px auto 0;padding:6px 10px;border:0;border-radius:6px;background:transparent;font-family:inherit;font-size:15px;font-weight:600;line-height:20px;color:var(--li-primary, #1b4ca1);cursor:pointer}button.li-part-link:hover{text-decoration:underline}button.li-part-link:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-part-join-form{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:4px}.li-part-code-label{font-size:14px;line-height:20px;color:var(--li-text, #1f1f1f)}.li-part-code{width:200px;height:48px;padding:0 12px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:#fff;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);font-size:24px;font-weight:600;letter-spacing:8px;text-align:center;color:var(--li-text, #1f1f1f)}.li-part-code::placeholder{color:var(--li-border, #e0e4ea)}.li-part-code:focus{outline:none;border-color:var(--li-primary, #1b4ca1);box-shadow:0 0 0 2px var(--li-primary-soft, #e8eef8)}.li-part-code.li-part-code--error{border-color:var(--li-error, #b3261e)}button.li-btn.li-part-join:disabled{opacity:.5;cursor:not-allowed}.li-part-answer{display:flex;flex-direction:column;gap:4px;box-sizing:border-box;width:100%;margin-top:8px;padding:16px 20px;border-radius:12px;background:#e8eef8;text-align:left}.li-part-answer-label{font-size:13px;font-weight:600;line-height:18px;letter-spacing:.4px;text-transform:uppercase;color:#4f6286}.li-part-answer-text{font-size:18px;font-weight:500;line-height:26px;word-break:break-word;color:var(--li-primary, #1b4ca1)}.li-part-answer-text ::ng-deep p{margin:0}.li-part-info,.li-part-saved{display:flex;align-items:flex-start;gap:12px;box-sizing:border-box;width:100%;margin:8px 0 0;padding:14px 18px;border-radius:12px;font-size:15px;line-height:22px;text-align:left}.li-part-info .mat-icon,.li-part-saved .mat-icon{flex:0 0 auto;width:22px;height:22px;font-size:22px;line-height:22px}.li-part-info{background:#f2f4f7;color:#2f3440}.li-part-info .mat-icon{color:#5f6673}.li-part-saved{background:#e8f5e9;color:#1f3b23}.li-part-saved .mat-icon{color:#2e7d32}.li-part-program{box-sizing:border-box;width:100%;margin-top:14px;padding:20px 24px;border-radius:16px;background:linear-gradient(135deg,#2a4d9b,#13214a);text-align:left;color:#fff}.li-part-program-chip{display:inline-block;padding:4px 10px;border-radius:6px;background:#ffffff29;font-size:12px;font-weight:600;line-height:16px;letter-spacing:.4px;text-transform:uppercase}.li-part-program-title{margin:12px 0 14px;font-size:20px;font-weight:600;line-height:28px}.li-part-program-by{display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.2)}.li-part-avatar{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:#f0a64a;font-size:14px;font-weight:600;color:#fff}.li-part-program-by-text{display:flex;flex-direction:column}.li-part-program-by-label{font-size:13px;line-height:18px;color:#ffffffbf}.li-part-program-by-name{font-size:16px;line-height:22px}.li-part-program-count{display:flex;align-items:center;gap:10px;padding-top:14px;font-size:14px;line-height:20px;color:#ffffffe6}.li-part-program-count .mat-icon{width:22px;height:22px;font-size:22px;line-height:22px}.li-part-how{width:100%;margin-top:8px;text-align:left}.li-part-how-title{margin:0 0 10px;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:18px;font-weight:600;line-height:26px}.li-part-how-steps{display:flex;flex-direction:column;gap:12px;margin:0;padding:0;list-style:none}.li-part-how-steps li{display:flex;align-items:center;gap:14px;font-size:15px;line-height:22px}.li-part-how-n{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:#e8eef8;font-size:13px;font-weight:600;color:var(--li-primary, #1b4ca1)}.li-part-run{display:flex;flex-direction:column;gap:14px;width:100%;max-width:720px;margin:0 auto}.li-part-q{display:flex;flex-direction:column;gap:12px}.li-part-q-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:28px}.li-part-q-meta{font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-part-q-timer{margin-left:auto}.li-part-q-text{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:22px;font-weight:600;line-height:32px;word-break:break-word;color:var(--li-text, #1f1f1f);animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-part-q-text{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-part-q-text{overflow-wrap:anywhere}.li-part-q-text ::ng-deep p{margin:0}.li-part-q-text ::ng-deep img{max-width:100%;max-height:240px;object-fit:contain}.li-part-q-form{margin-top:2px}.li-part-note{display:flex;align-items:center;gap:8px;margin:0;padding:10px 14px;border-radius:8px;background:var(--li-info-bg, #e8eef8);font-size:14px;line-height:20px;color:var(--li-info, #1b4ca1)}.li-part-note .mat-icon{flex:0 0 auto;width:20px;height:20px;font-size:20px}.li-part-note--done{background:var(--li-completed-bg, #e8f5e9);color:var(--li-completed, #1e8a2e)}.li-part-problem{margin:0;font-size:13px;line-height:18px;color:var(--li-error, #b3261e)}.li-part-results{padding-top:12px;border-top:1px solid var(--li-border, #e0e4ea)}@media only screen and (max-width:599px){.li-part{min-height:260px}.li-part-status{padding:20px 8px}.li-part-title,.li-part-q-text{font-size:20px;line-height:28px}button.li-btn.li-part-action,button.li-btn.li-part-leave{width:100%;min-width:0}}\n"] }]
        }], ctorParameters: () => [{ type: LiLearnerSession }, { type: i1$1.MatDialog }, { type: i0.ElementRef }, { type: LiTelemetry }, { type: LiIcons }], propDecorators: { context: [{
                type: Input
            }], title: [{
                type: Input
            }], returnTo: [{
                type: Input
            }], program: [{
                type: Input
            }], sessionDay: [{
                type: Input
            }], backToProgram: [{
                type: Output
            }], backToHome: [{
                type: Output
            }], onFullscreenChange: [{
                type: HostListener,
                args: ['document:fullscreenchange']
            }] } });

/** an arrow key moves the PiP this far; with Shift, four times as far */
const LI_PIP_KEY_STEP = 16;
const TICK_MS = 250;
/** keep this much of the window between the PiP and its edges */
const EDGE = 8;
const PILLS = {
    'generic': 'live',
    'not-started': 'not-started',
    'question': 'live',
    'answered': 'live',
    'times-up': 'live',
    'reconnecting': 'reconnecting',
    'lost': 'offline',
    'ended': 'ended',
};
const ICONS = {
    'generic': 'people',
    'not-started': 'hourglass',
    'question': 'timer',
    'answered': 'done',
    'times-up': 'timer',
    'reconnecting': 'sync',
    'lost': 'offline',
    'ended': 'ended',
};
/**
 * The PiP (learner spec §3.4, states 1–7): a dark navy header (drag handle, status pill, the form's title, Expand,
 * Close) over a white body (an icon in a soft circle, a title, a line, and Rejoin when the connection is lost). While
 * a question is open an orange bar under the header counts down. Notifier only: nothing can be answered here.
 *
 * Presentational: the container (sb-uic-li-pip) gives it the state and handles expand, close, rejoin and moved. It
 * can be dragged by the handle, or moved with the arrow keys on it; on phone widths it is a full-width bottom bar.
 */
class LiPipCardComponent {
    constructor(cdr, zone) {
        this.cdr = cdr;
        this.zone = zone;
        this.view = 'generic';
        /** the form's title; "Live session" without one */
        this.title = '';
        /** 1-based, when the push says which question it is */
        this.questionNumber = null;
        /** the open question's end, server time (epoch ms or ISO); null: no time limit */
        this.endsAt = null;
        /** the question's time limit, for the bar */
        this.timerSec = null;
        /** server time − device time, ms */
        this.clockOffset = 0;
        /** null: the default corner (bottom right) */
        this.position = null;
        this.labels = LI_PLAY_DEFAULT_LABELS;
        this.expand = new EventEmitter();
        this.closed = new EventEmitter();
        this.rejoin = new EventEmitter();
        this.moved = new EventEmitter();
        /** ms left on the open question; null without a limit */
        this.remainingMs = null;
        /** where it is while being dragged; the input otherwise */
        this.livePosition = null;
        this.timer = null;
        this.drag = null;
    }
    ngOnChanges() {
        if (!this.drag) {
            this.livePosition = this.position;
        }
        this.updateRemaining();
        this.schedule();
    }
    ngOnDestroy() {
        this.stopTimer();
    }
    get pill() {
        return PILLS[this.view] || 'live';
    }
    get pillText() {
        switch (this.pill) {
            case 'not-started': return this.labels.pipNotStarted;
            case 'reconnecting': return this.labels.pipReconnecting;
            case 'offline': return this.labels.pipOffline;
            case 'ended': return this.labels.pipEnded;
            default: return this.labels.pipLive;
        }
    }
    get icon() {
        return ICONS[this.view] || 'people';
    }
    get heading() {
        return (this.title || '').trim() || this.labels.pipDefaultTitle;
    }
    get bodyTitle() {
        const n = this.questionNumber;
        switch (this.view) {
            case 'not-started': return this.labels.pipNotStartedTitle;
            case 'question': return n === null ? this.labels.pipQuestionOpen : this.labels.pipQuestionTitle.replace('{n}', String(n));
            case 'answered': return this.labels.learnerRecordedTitle;
            case 'times-up': return n === null ? this.labels.learnerTimesUp : this.labels.learnerTimesUpTitle.replace('{n}', String(n));
            case 'reconnecting': return this.labels.learnerReconnecting;
            case 'lost': return this.labels.learnerLostTitle;
            case 'ended': return this.labels.pipEndedTitle;
            default: return this.labels.pipGenericTitle;
        }
    }
    get bodyLine() {
        switch (this.view) {
            case 'not-started': return this.labels.pipNotStartedBody;
            case 'question': {
                const left = this.remainingMs;
                return left === null
                    ? this.labels.pipQuestionBody
                    : `${this.labels.pipQuestionBody} · ${this.labels.pipTimeLeft.replace('{t}', liFormatCountdown(left))}`;
            }
            case 'answered': return this.labels.learnerRecordedBody;
            case 'times-up': return this.labels.learnerTimesUpBody;
            default: return '';
        }
    }
    /** 0 to 1: the share of the question's time left, for the bar; null: no bar */
    get progress() {
        if (this.view !== 'question' || this.remainingMs === null || !this.timerSec) {
            return null;
        }
        return Math.max(0, Math.min(1, this.remainingMs / (this.timerSec * 1000)));
    }
    get positioned() {
        return !!this.livePosition;
    }
    // ---- drag by the handle ----
    onPointerDown(event) {
        if (event.button !== undefined && event.button !== 0) {
            return;
        }
        const rect = this.pip.nativeElement.getBoundingClientRect();
        this.drag = { pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
        const target = event.target;
        if (target && target.setPointerCapture) {
            try {
                target.setPointerCapture(event.pointerId);
            }
            catch {
                // not capturable: the moves still arrive while the pointer is over the handle
            }
        }
        event.preventDefault();
    }
    onPointerMove(event) {
        const drag = this.drag;
        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }
        this.livePosition = this.clamp({ x: event.clientX - drag.dx, y: event.clientY - drag.dy });
        this.cdr.markForCheck();
    }
    onPointerUp(event) {
        const drag = this.drag;
        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }
        this.drag = null;
        if (this.livePosition) {
            this.moved.emit(this.livePosition);
        }
    }
    /** the arrow keys move it too (accessibility) */
    onHandleKey(event) {
        const step = event.shiftKey ? LI_PIP_KEY_STEP * 4 : LI_PIP_KEY_STEP;
        const moves = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
        };
        const move = moves[event.key];
        if (!move) {
            return;
        }
        event.preventDefault();
        const rect = this.pip.nativeElement.getBoundingClientRect();
        const from = this.livePosition || { x: rect.left, y: rect.top };
        this.livePosition = this.clamp({ x: from.x + move[0], y: from.y + move[1] });
        this.moved.emit(this.livePosition);
    }
    /** inside the window, with a small margin */
    clamp(position) {
        const rect = this.pip.nativeElement.getBoundingClientRect();
        const width = rect.width || 0;
        const height = rect.height || 0;
        const maxX = Math.max(EDGE, (typeof window !== 'undefined' ? window.innerWidth : 0) - width - EDGE);
        const maxY = Math.max(EDGE, (typeof window !== 'undefined' ? window.innerHeight : 0) - height - EDGE);
        return {
            x: Math.round(Math.min(maxX, Math.max(EDGE, position.x))),
            y: Math.round(Math.min(maxY, Math.max(EDGE, position.y))),
        };
    }
    // ---- the countdown ----
    updateRemaining() {
        let left = null;
        if (this.view === 'question') {
            const end = liToMillis(this.endsAt);
            left = end === null ? null : Math.max(0, end - (Date.now() + (Number(this.clockOffset) || 0)));
        }
        const changed = left === null || this.remainingMs === null
            ? left !== this.remainingMs
            : Math.ceil(left / 1000) !== Math.ceil(this.remainingMs / 1000) || Math.abs(left - this.remainingMs) >= TICK_MS;
        this.remainingMs = left;
        return changed;
    }
    schedule() {
        if (this.remainingMs === null || this.remainingMs <= 0) {
            this.stopTimer();
            return;
        }
        if (this.timer) {
            return;
        }
        this.zone.runOutsideAngular(() => {
            this.timer = setInterval(() => {
                if (this.updateRemaining()) {
                    this.zone.run(() => this.cdr.markForCheck());
                }
                if (this.remainingMs === null || this.remainingMs <= 0) {
                    this.stopTimer();
                }
            }, TICK_MS);
        });
    }
    stopTimer() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPipCardComponent, deps: [{ token: i0.ChangeDetectorRef }, { token: i0.NgZone }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiPipCardComponent, isStandalone: false, selector: "sb-uic-li-pip-card", inputs: { view: "view", title: "title", questionNumber: "questionNumber", endsAt: "endsAt", timerSec: "timerSec", clockOffset: "clockOffset", position: "position", labels: "labels" }, outputs: { expand: "expand", closed: "closed", rejoin: "rejoin", moved: "moved" }, viewQueries: [{ propertyName: "pip", first: true, predicate: ["pip"], descendants: true, static: true }], usesOnChanges: true, ngImport: i0, template: "<section #pip class=\"li-pip\" [class.li-pip--placed]=\"positioned\" [attr.data-view]=\"view\"\n  [style.left.px]=\"livePosition?.x\" [style.top.px]=\"livePosition?.y\"\n  role=\"status\" aria-live=\"polite\" [attr.aria-label]=\"labels.pipRegion\">\n\n  <header class=\"li-pip-head\">\n    <button type=\"button\" class=\"li-pip-handle\" [attr.aria-label]=\"labels.pipMove\"\n      (pointerdown)=\"onPointerDown($event)\" (pointermove)=\"onPointerMove($event)\" (pointerup)=\"onPointerUp($event)\"\n      (pointercancel)=\"onPointerUp($event)\" (keydown)=\"onHandleKey($event)\">\n      <mat-icon aria-hidden=\"true\">drag_handle</mat-icon>\n    </button>\n    <span class=\"li-pip-pill\" [ngClass]=\"'li-pip-pill--' + pill\">\n      <span class=\"li-pip-pill-dot\" aria-hidden=\"true\"></span>{{ pillText }}\n    </span>\n    <span class=\"li-pip-divider\" aria-hidden=\"true\"></span>\n    <span class=\"li-pip-title\" [attr.title]=\"heading\">{{ heading }}</span>\n    <button type=\"button\" class=\"li-pip-icon-btn\" [attr.aria-label]=\"labels.pipExpand\" (click)=\"expand.emit()\">\n      <mat-icon aria-hidden=\"true\">fullscreen</mat-icon>\n    </button>\n    <button type=\"button\" class=\"li-pip-icon-btn\" [attr.aria-label]=\"labels.pipClose\" (click)=\"closed.emit()\">\n      <mat-icon aria-hidden=\"true\">close</mat-icon>\n    </button>\n  </header>\n\n  <div *ngIf=\"progress !== null\" class=\"li-pip-bar\" aria-hidden=\"true\">\n    <span class=\"li-pip-bar-fill\" [style.transform]=\"'scaleX(' + progress + ')'\"></span>\n  </div>\n\n  <div class=\"li-pip-body\">\n    <span class=\"li-pip-icon\" [ngClass]=\"'li-pip-icon--' + icon\" aria-hidden=\"true\" [ngSwitch]=\"icon\">\n      <mat-icon *ngSwitchCase=\"'hourglass'\">hourglass_empty</mat-icon>\n      <mat-icon *ngSwitchCase=\"'timer'\">timer</mat-icon>\n      <mat-icon *ngSwitchCase=\"'done'\">check_circle</mat-icon>\n      <mat-icon *ngSwitchCase=\"'sync'\" class=\"li-pip-spin\">sync</mat-icon>\n      <mat-icon *ngSwitchCase=\"'offline'\">signal_wifi_off</mat-icon>\n      <mat-icon *ngSwitchCase=\"'ended'\">stars</mat-icon>\n      <mat-icon *ngSwitchDefault>people</mat-icon>\n    </span>\n    <span class=\"li-pip-text\">\n      <span class=\"li-pip-body-title\">{{ bodyTitle }}</span>\n      <span *ngIf=\"bodyLine\" class=\"li-pip-body-line\">{{ bodyLine }}</span>\n    </span>\n    <button *ngIf=\"view === 'lost'\" type=\"button\" class=\"li-pip-rejoin\" (click)=\"rejoin.emit()\">\n      <mat-icon aria-hidden=\"true\">refresh</mat-icon>{{ labels.learnerRejoin }}\n    </button>\n  </div>\n</section>\n", styles: [":host{display:contents}.li-pip{position:fixed;right:24px;bottom:24px;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;width:340px;max-width:calc(100vw - 16px);overflow:hidden;border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);box-shadow:0 8px 28px #10264f47;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-slide-in var(--li-motion-medium, .3s) ease-out both}@media(prefers-reduced-motion:reduce){.li-pip{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-pip--placed{right:auto;bottom:auto}.li-pip-head{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 6px 0 4px;background:#10264f;color:#fff}.li-pip-handle,.li-pip-icon-btn{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:32px;height:32px;margin:0;padding:0;border:0;border-radius:6px;background:transparent;color:#ffffffd9;cursor:pointer}.li-pip-handle:hover,.li-pip-icon-btn:hover{background:#ffffff1f}.li-pip-handle:focus-visible,.li-pip-icon-btn:focus-visible{outline:2px solid #ffffff;outline-offset:-2px}.li-pip-handle .mat-icon,.li-pip-icon-btn .mat-icon{width:20px;height:20px;font-size:20px}.li-pip-handle{cursor:grab;touch-action:none}.li-pip-handle:active{cursor:grabbing}.li-pip-pill{display:inline-flex;flex:0 0 auto;align-items:center;gap:6px;padding:2px 8px;border-radius:var(--li-radius-pill, 999px);font-size:11px;font-weight:700;letter-spacing:.04em;line-height:16px}.li-pip-pill--live{background:#d93025;color:#fff}.li-pip-pill--live .li-pip-pill-dot{background:#fff;animation:li-pip-blink 1.4s infinite ease-in-out}@media(prefers-reduced-motion:reduce){.li-pip-pill--live .li-pip-pill-dot{animation:none!important;transition:none!important}}.li-pip-pill--not-started{background:#ffffff29;color:#fff}.li-pip-pill--not-started .li-pip-pill-dot{background:#f5a623}.li-pip-pill--reconnecting{background:#e8710a;color:#fff}.li-pip-pill--reconnecting .li-pip-pill-dot{background:#fff}.li-pip-pill--offline,.li-pip-pill--ended{background:#ffffff29;color:#ffffffd9}.li-pip-pill--offline .li-pip-pill-dot,.li-pip-pill--ended .li-pip-pill-dot{background:#fff9}.li-pip-pill-dot{width:6px;height:6px;border-radius:50%}@keyframes li-pip-blink{50%{opacity:.3}}.li-pip-divider{flex:0 0 1px;align-self:stretch;margin:12px 2px;background:#ffffff3d}.li-pip-title{flex:1 1 auto;min-width:0;overflow:hidden;font-size:13px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}.li-pip-bar{height:4px;background:var(--li-warn-bg, #fff4e5)}.li-pip-bar-fill{display:block;height:100%;background:#e8710a;transform-origin:left center;transition:transform .25s linear}@media(prefers-reduced-motion:reduce){.li-pip-bar-fill{animation:none!important;transition:none!important}}.li-pip-body{display:flex;align-items:center;gap:12px;padding:14px 16px}.li-pip-icon{display:inline-flex;flex:0 0 40px;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-pip-icon .mat-icon{width:22px;height:22px;font-size:22px}.li-pip-icon--hourglass{background:var(--li-warn-bg, #fff4e5);color:var(--li-warn, #8a5300)}.li-pip-icon--timer,.li-pip-icon--sync{background:var(--li-warn-bg, #fff4e5);color:#e8710a}.li-pip-icon--done,.li-pip-icon--ended{background:var(--li-completed-bg, #e8f5e9);color:var(--li-completed, #1e8a2e)}.li-pip-icon--offline{background:var(--li-error-bg, #fdecea);color:var(--li-error, #b3261e)}.li-pip-spin{animation:li-pip-spin 1s linear infinite}@media(prefers-reduced-motion:reduce){.li-pip-spin{animation:none!important;transition:none!important}}@keyframes li-pip-spin{to{transform:rotate(360deg)}}.li-pip-text{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-pip-body-title{font-size:14px;font-weight:700;line-height:20px}.li-pip-body-line{font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-pip-rejoin{display:inline-flex;flex:0 0 auto;align-items:center;gap:4px;height:32px;margin:0;padding:0 12px;border:1px solid var(--li-primary, #1b4ca1);border-radius:16px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:13px;font-weight:600;color:var(--li-primary, #1b4ca1);cursor:pointer}.li-pip-rejoin:hover{background:var(--li-primary-soft, #e8eef8)}.li-pip-rejoin:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-pip-rejoin .mat-icon{width:16px;height:16px;font-size:16px}@media only screen and (max-width:599px){.li-pip,.li-pip.li-pip--placed{top:auto!important;right:0;bottom:0;left:0!important;width:100%;max-width:none;border-radius:var(--li-radius, 12px) var(--li-radius, 12px) 0 0}.li-pip-handle{display:none}}\n"], dependencies: [{ kind: "directive", type: i1.NgClass, selector: "[ngClass]", inputs: ["class", "ngClass"] }, { kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "directive", type: i1.NgSwitchDefault, selector: "[ngSwitchDefault]" }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPipCardComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-pip-card', changeDetection: ChangeDetectionStrategy.OnPush, standalone: false, template: "<section #pip class=\"li-pip\" [class.li-pip--placed]=\"positioned\" [attr.data-view]=\"view\"\n  [style.left.px]=\"livePosition?.x\" [style.top.px]=\"livePosition?.y\"\n  role=\"status\" aria-live=\"polite\" [attr.aria-label]=\"labels.pipRegion\">\n\n  <header class=\"li-pip-head\">\n    <button type=\"button\" class=\"li-pip-handle\" [attr.aria-label]=\"labels.pipMove\"\n      (pointerdown)=\"onPointerDown($event)\" (pointermove)=\"onPointerMove($event)\" (pointerup)=\"onPointerUp($event)\"\n      (pointercancel)=\"onPointerUp($event)\" (keydown)=\"onHandleKey($event)\">\n      <mat-icon aria-hidden=\"true\">drag_handle</mat-icon>\n    </button>\n    <span class=\"li-pip-pill\" [ngClass]=\"'li-pip-pill--' + pill\">\n      <span class=\"li-pip-pill-dot\" aria-hidden=\"true\"></span>{{ pillText }}\n    </span>\n    <span class=\"li-pip-divider\" aria-hidden=\"true\"></span>\n    <span class=\"li-pip-title\" [attr.title]=\"heading\">{{ heading }}</span>\n    <button type=\"button\" class=\"li-pip-icon-btn\" [attr.aria-label]=\"labels.pipExpand\" (click)=\"expand.emit()\">\n      <mat-icon aria-hidden=\"true\">fullscreen</mat-icon>\n    </button>\n    <button type=\"button\" class=\"li-pip-icon-btn\" [attr.aria-label]=\"labels.pipClose\" (click)=\"closed.emit()\">\n      <mat-icon aria-hidden=\"true\">close</mat-icon>\n    </button>\n  </header>\n\n  <div *ngIf=\"progress !== null\" class=\"li-pip-bar\" aria-hidden=\"true\">\n    <span class=\"li-pip-bar-fill\" [style.transform]=\"'scaleX(' + progress + ')'\"></span>\n  </div>\n\n  <div class=\"li-pip-body\">\n    <span class=\"li-pip-icon\" [ngClass]=\"'li-pip-icon--' + icon\" aria-hidden=\"true\" [ngSwitch]=\"icon\">\n      <mat-icon *ngSwitchCase=\"'hourglass'\">hourglass_empty</mat-icon>\n      <mat-icon *ngSwitchCase=\"'timer'\">timer</mat-icon>\n      <mat-icon *ngSwitchCase=\"'done'\">check_circle</mat-icon>\n      <mat-icon *ngSwitchCase=\"'sync'\" class=\"li-pip-spin\">sync</mat-icon>\n      <mat-icon *ngSwitchCase=\"'offline'\">signal_wifi_off</mat-icon>\n      <mat-icon *ngSwitchCase=\"'ended'\">stars</mat-icon>\n      <mat-icon *ngSwitchDefault>people</mat-icon>\n    </span>\n    <span class=\"li-pip-text\">\n      <span class=\"li-pip-body-title\">{{ bodyTitle }}</span>\n      <span *ngIf=\"bodyLine\" class=\"li-pip-body-line\">{{ bodyLine }}</span>\n    </span>\n    <button *ngIf=\"view === 'lost'\" type=\"button\" class=\"li-pip-rejoin\" (click)=\"rejoin.emit()\">\n      <mat-icon aria-hidden=\"true\">refresh</mat-icon>{{ labels.learnerRejoin }}\n    </button>\n  </div>\n</section>\n", styles: [":host{display:contents}.li-pip{position:fixed;right:24px;bottom:24px;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;width:340px;max-width:calc(100vw - 16px);overflow:hidden;border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);box-shadow:0 8px 28px #10264f47;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f);animation:li-slide-in var(--li-motion-medium, .3s) ease-out both}@media(prefers-reduced-motion:reduce){.li-pip{animation:none!important;transition:none!important}}@keyframes li-slide-in{0%{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}.li-pip--placed{right:auto;bottom:auto}.li-pip-head{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 6px 0 4px;background:#10264f;color:#fff}.li-pip-handle,.li-pip-icon-btn{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:32px;height:32px;margin:0;padding:0;border:0;border-radius:6px;background:transparent;color:#ffffffd9;cursor:pointer}.li-pip-handle:hover,.li-pip-icon-btn:hover{background:#ffffff1f}.li-pip-handle:focus-visible,.li-pip-icon-btn:focus-visible{outline:2px solid #ffffff;outline-offset:-2px}.li-pip-handle .mat-icon,.li-pip-icon-btn .mat-icon{width:20px;height:20px;font-size:20px}.li-pip-handle{cursor:grab;touch-action:none}.li-pip-handle:active{cursor:grabbing}.li-pip-pill{display:inline-flex;flex:0 0 auto;align-items:center;gap:6px;padding:2px 8px;border-radius:var(--li-radius-pill, 999px);font-size:11px;font-weight:700;letter-spacing:.04em;line-height:16px}.li-pip-pill--live{background:#d93025;color:#fff}.li-pip-pill--live .li-pip-pill-dot{background:#fff;animation:li-pip-blink 1.4s infinite ease-in-out}@media(prefers-reduced-motion:reduce){.li-pip-pill--live .li-pip-pill-dot{animation:none!important;transition:none!important}}.li-pip-pill--not-started{background:#ffffff29;color:#fff}.li-pip-pill--not-started .li-pip-pill-dot{background:#f5a623}.li-pip-pill--reconnecting{background:#e8710a;color:#fff}.li-pip-pill--reconnecting .li-pip-pill-dot{background:#fff}.li-pip-pill--offline,.li-pip-pill--ended{background:#ffffff29;color:#ffffffd9}.li-pip-pill--offline .li-pip-pill-dot,.li-pip-pill--ended .li-pip-pill-dot{background:#fff9}.li-pip-pill-dot{width:6px;height:6px;border-radius:50%}@keyframes li-pip-blink{50%{opacity:.3}}.li-pip-divider{flex:0 0 1px;align-self:stretch;margin:12px 2px;background:#ffffff3d}.li-pip-title{flex:1 1 auto;min-width:0;overflow:hidden;font-size:13px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}.li-pip-bar{height:4px;background:var(--li-warn-bg, #fff4e5)}.li-pip-bar-fill{display:block;height:100%;background:#e8710a;transform-origin:left center;transition:transform .25s linear}@media(prefers-reduced-motion:reduce){.li-pip-bar-fill{animation:none!important;transition:none!important}}.li-pip-body{display:flex;align-items:center;gap:12px;padding:14px 16px}.li-pip-icon{display:inline-flex;flex:0 0 40px;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:var(--li-primary-soft, #e8eef8);color:var(--li-primary, #1b4ca1)}.li-pip-icon .mat-icon{width:22px;height:22px;font-size:22px}.li-pip-icon--hourglass{background:var(--li-warn-bg, #fff4e5);color:var(--li-warn, #8a5300)}.li-pip-icon--timer,.li-pip-icon--sync{background:var(--li-warn-bg, #fff4e5);color:#e8710a}.li-pip-icon--done,.li-pip-icon--ended{background:var(--li-completed-bg, #e8f5e9);color:var(--li-completed, #1e8a2e)}.li-pip-icon--offline{background:var(--li-error-bg, #fdecea);color:var(--li-error, #b3261e)}.li-pip-spin{animation:li-pip-spin 1s linear infinite}@media(prefers-reduced-motion:reduce){.li-pip-spin{animation:none!important;transition:none!important}}@keyframes li-pip-spin{to{transform:rotate(360deg)}}.li-pip-text{display:flex;flex:1 1 auto;flex-direction:column;min-width:0}.li-pip-body-title{font-size:14px;font-weight:700;line-height:20px}.li-pip-body-line{font-size:13px;line-height:18px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-pip-rejoin{display:inline-flex;flex:0 0 auto;align-items:center;gap:4px;height:32px;margin:0;padding:0 12px;border:1px solid var(--li-primary, #1b4ca1);border-radius:16px;background:var(--li-surface, #ffffff);font-family:inherit;font-size:13px;font-weight:600;color:var(--li-primary, #1b4ca1);cursor:pointer}.li-pip-rejoin:hover{background:var(--li-primary-soft, #e8eef8)}.li-pip-rejoin:focus-visible{outline:2px solid var(--li-primary, #1b4ca1);outline-offset:2px}.li-pip-rejoin .mat-icon{width:16px;height:16px;font-size:16px}@media only screen and (max-width:599px){.li-pip,.li-pip.li-pip--placed{top:auto!important;right:0;bottom:0;left:0!important;width:100%;max-width:none;border-radius:var(--li-radius, 12px) var(--li-radius, 12px) 0 0}.li-pip-handle{display:none}}\n"] }]
        }], ctorParameters: () => [{ type: i0.ChangeDetectorRef }, { type: i0.NgZone }], propDecorators: { view: [{
                type: Input
            }], title: [{
                type: Input
            }], questionNumber: [{
                type: Input
            }], endsAt: [{
                type: Input
            }], timerSec: [{
                type: Input
            }], clockOffset: [{
                type: Input
            }], position: [{
                type: Input
            }], labels: [{
                type: Input
            }], expand: [{
                type: Output
            }], closed: [{
                type: Output
            }], rejoin: [{
                type: Output
            }], moved: [{
                type: Output
            }], pip: [{
                type: ViewChild,
                args: ['pip', { static: true }]
            }] } });

/** sessionStorage key of the PiP's position */
const LI_PIP_POSITION_KEY = 'li-pip-position';
/** "Session ended" shows this long, then the PiP goes */
const LI_PIP_ENDED_MS = 5000;
/** the kept position, or null; bad or missing data is ignored */
function liReadPipPosition(storage) {
    try {
        const raw = storage ? storage.getItem(LI_PIP_POSITION_KEY) : null;
        const value = raw ? JSON.parse(raw) : null;
        return value && isFinite(value.x) && isFinite(value.y) ? { x: Number(value.x), y: Number(value.y) } : null;
    }
    catch {
        return null;
    }
}
function sessionStore() {
    try {
        return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    }
    catch {
        // storage blocked (privacy settings)
        return null;
    }
}
/**
 * The learner's PiP (learner spec §3.4): mounted once in the portal's app shell. It follows LiLearnerSession and shows
 * while a Live Interaction is open and its stage is not on screen — on another resource, the program page, or any
 * other page — so the learner sees the run's state without the player.
 *
 * Expand asks the host to go back (LiLearnerSession.expand$, and the expand output here); × asks to leave (§3.5) and
 * then closes the Live Interaction; Rejoin reconnects after "Connection lost". "Session ended" shows for 5 s. The
 * position is kept for the browser session. Without LiLearnerSession (the app did not provide it) it renders nothing.
 */
class LiPipComponent {
    constructor(session, dialog, telemetry) {
        this.session = session;
        this.dialog = dialog;
        this.telemetry = telemetry;
        /** Expand: where to go back to, as the host gave it to the stage */
        this.expand = new EventEmitter();
        this.labels = this.session ? this.session.config.labels : LI_PLAY_DEFAULT_LABELS;
        this.position = signal(liReadPipPosition(sessionStore()), ...(ngDevMode ? [{ debugName: "position" }] : []));
        this.visible = computed(() => !!this.session && this.session.pipVisible(), ...(ngDevMode ? [{ debugName: "visible" }] : []));
        this.view = computed(() => this.session ? this.session.pipView() : null, ...(ngDevMode ? [{ debugName: "view" }] : []));
        this.title = computed(() => this.session ? this.session.title() : '', ...(ngDevMode ? [{ debugName: "title" }] : []));
        this.questionNumber = computed(() => {
            const index = this.session ? this.session.store.pushIndex() : null;
            return index === null ? null : index + 1;
        }, ...(ngDevMode ? [{ debugName: "questionNumber" }] : []));
        this.endsAt = computed(() => {
            const push = this.session ? this.session.store.push() : null;
            return push ? push.endsAt : null;
        }, ...(ngDevMode ? [{ debugName: "endsAt" }] : []));
        /**
         * The question's time limit, for the bar. A learner's QUESTION_PUSHED has endsAt but not timerSec (runtime spec
         * §4.9), so without it the time left when this push was first seen stands in (exact: the PiP lives in the shell and
         * sees every push arrive).
         */
        this.timerSec = computed(() => {
            const push = this.session ? this.session.store.push() : null;
            if (!push) {
                return null;
            }
            if (push.timerSec) {
                return push.timerSec;
            }
            // a new deadline on the same push (the coordinator added time) starts the bar again from the time now left
            const key = `${push.pushId}|${push.endsAt}`;
            if (!this.firstSeen || this.firstSeen.key !== key) {
                const left = this.session ? this.session.clock.remaining(push.endsAt) : null;
                this.firstSeen = { key, sec: left === null ? null : Math.max(1, Math.ceil(left / 1000)) };
            }
            return this.firstSeen.sec;
        }, ...(ngDevMode ? [{ debugName: "timerSec" }] : []));
        this.clockOffset = computed(() => {
            if (!this.session) {
                return 0;
            }
            // re-read as frames arrive
            this.session.store.state();
            return this.session.clock.offsetMs;
        }, ...(ngDevMode ? [{ debugName: "clockOffset" }] : []));
        /** the time left on each push and deadline when it was first seen */
        this.firstSeen = null;
        this.endedTimer = null;
        this.subs = new Subscription();
        /** "Session ended" for 5 s while shown, then the Live Interaction is closed */
        this.endedEffect = effect(() => {
            const ended = this.visible() && this.view() === 'ended';
            untracked(() => {
                if (ended && !this.endedTimer) {
                    this.endedTimer = setTimeout(() => {
                        this.endedTimer = null;
                        const session = this.session;
                        if (!session || session.pipView() !== 'ended') {
                            return;
                        }
                        if (session.onStage()) {
                            // minimized on the player: the stage shows the end in full
                            session.restore();
                        }
                        else {
                            session.dismiss();
                        }
                    }, LI_PIP_ENDED_MS);
                }
                else if (!ended) {
                    this.clearEnded();
                }
            });
        }, ...(ngDevMode ? [{ debugName: "endedEffect" }] : []));
        /** the telemetry object follows the open Live Interaction */
        this.contextEffect = effect(() => {
            const context = this.session ? this.session.context() : null;
            untracked(() => this.telemetry.setContext(context));
        }, ...(ngDevMode ? [{ debugName: "contextEffect" }] : []));
        if (session) {
            this.subs.add(session.expand$.subscribe(request => this.expand.emit(request)));
        }
    }
    ngOnDestroy() {
        this.clearEnded();
        this.subs.unsubscribe();
    }
    onExpand() {
        if (this.session) {
            this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipExpand);
            this.session.expand();
        }
    }
    /** ×: ask (§3.5); Leave closes the Live Interaction, so the PiP goes */
    onClose() {
        const session = this.session;
        if (!session) {
            return;
        }
        this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipClose);
        if (!session.joined()) {
            // nothing to leave: the learner only opened it (not started / started)
            session.leave(true);
            return;
        }
        this.subs.add(liAskToLeave(this.dialog, this.labels).subscribe(leave => {
            this.telemetry.interact('leave-dialog', leave ? LI_TELEMETRY_ACTIONS.learnerLeave : LI_TELEMETRY_ACTIONS.learnerStay);
            if (leave) {
                session.leave(true);
            }
        }));
    }
    onRejoin() {
        if (this.session) {
            this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipRejoin);
            this.session.rejoin();
        }
    }
    onMoved(position) {
        this.position.set(position);
        const storage = sessionStore();
        try {
            if (storage) {
                storage.setItem(LI_PIP_POSITION_KEY, JSON.stringify(position));
            }
        }
        catch {
            // not kept: it starts in the corner next time
        }
    }
    clearEnded() {
        if (this.endedTimer) {
            clearTimeout(this.endedTimer);
            this.endedTimer = null;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPipComponent, deps: [{ token: LiLearnerSession, optional: true }, { token: i1$1.MatDialog }, { token: LiTelemetry }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiPipComponent, isStandalone: false, selector: "sb-uic-li-pip", outputs: { expand: "expand" }, providers: [LiTelemetry], ngImport: i0, template: "<sb-uic-li-pip-card *ngIf=\"visible() && view() as current\" [view]=\"current\" [title]=\"title()\"\n  [questionNumber]=\"questionNumber()\" [endsAt]=\"endsAt()\" [timerSec]=\"timerSec()\" [clockOffset]=\"clockOffset()\"\n  [position]=\"position()\" [labels]=\"labels\" (expand)=\"onExpand()\" (closed)=\"onClose()\" (rejoin)=\"onRejoin()\"\n  (moved)=\"onMoved($event)\">\n</sb-uic-li-pip-card>\n", dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: LiPipCardComponent, selector: "sb-uic-li-pip-card", inputs: ["view", "title", "questionNumber", "endsAt", "timerSec", "clockOffset", "position", "labels"], outputs: ["expand", "closed", "rejoin", "moved"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiPipComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-pip', changeDetection: ChangeDetectionStrategy.OnPush, providers: [LiTelemetry], standalone: false, template: "<sb-uic-li-pip-card *ngIf=\"visible() && view() as current\" [view]=\"current\" [title]=\"title()\"\n  [questionNumber]=\"questionNumber()\" [endsAt]=\"endsAt()\" [timerSec]=\"timerSec()\" [clockOffset]=\"clockOffset()\"\n  [position]=\"position()\" [labels]=\"labels\" (expand)=\"onExpand()\" (closed)=\"onClose()\" (rejoin)=\"onRejoin()\"\n  (moved)=\"onMoved($event)\">\n</sb-uic-li-pip-card>\n" }]
        }], ctorParameters: () => [{ type: LiLearnerSession, decorators: [{
                    type: Optional
                }] }, { type: i1$1.MatDialog }, { type: LiTelemetry }], propDecorators: { expand: [{
                type: Output
            }] } });

/** how often "00:12 ago" on the open-ended cards is refreshed while a question runs */
const LI_STAGE_TICK_MS = 1000;
/** who the stage validates as: a read-only coordinator view */
const LI_STAGE_WHO = { role: 'COORDINATOR', view: 'STAGE' };
/** the stage shows only the newest open-ended answers, so the projector page does not grow past the screen */
const LI_STAGE_MAX_TEXT_ANSWERS = 12;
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
class LiStageComponent {
    /**
     * Start on the QR screen (?show=qr: a tab opened from Display QR in Stage View, which the channel's SHOW_QR cannot
     * reach before the tab exists). It stays until the next question is pushed.
     */
    set showQr(value) {
        if (value) {
            this.enterQr();
        }
    }
    constructor(store, clock, stageChannel, zone, telemetry, user, host, configInput, connectionFactory) {
        this.store = store;
        this.clock = clock;
        this.stageChannel = stageChannel;
        this.zone = zone;
        this.telemetry = telemetry;
        this.user = user;
        this.host = host;
        /** which Live Interaction of which batch session */
        this.context = null;
        /** the switch's Coordinator side: the host focuses or opens the coordinator tab */
        this.openCoordinator = new EventEmitter();
        this.group = signal(null, ...(ngDevMode ? [{ debugName: "group" }] : []));
        this.rtsCode = signal(null, ...(ngDevMode ? [{ debugName: "rtsCode" }] : []));
        this.qrUrl = signal(null, ...(ngDevMode ? [{ debugName: "qrUrl" }] : []));
        /**
         * The 6-digit code learners type, from validate (given to coordinators once the session is launched). Never the
         * room key or validate path that rtsCode holds in pass mode: those are not for people to read.
         */
        this.joinCode = signal(null, ...(ngDevMode ? [{ debugName: "joinCode" }] : []));
        /** the join code could not be read */
        this.setupFailed = signal(false, ...(ngDevMode ? [{ debugName: "setupFailed" }] : []));
        /** Display QR in Stage View: the QR shows until a new question is pushed */
        this.qrMode = signal(false, ...(ngDevMode ? [{ debugName: "qrMode" }] : []));
        /** reconnecting to read a question the server did not send the stage; no "Connecting" banner meanwhile */
        this.resyncing = signal(false, ...(ngDevMode ? [{ debugName: "resyncing" }] : []));
        this.tick = signal(0, ...(ngDevMode ? [{ debugName: "tick" }] : []));
        this.questions = computed(() => {
            const group = this.group();
            return (group && Array.isArray(group.questions) ? group.questions : []).map((question, index) => liPlayQuestionFrom(question, index));
        }, ...(ngDevMode ? [{ debugName: "questions" }] : []));
        this.questionCount = computed(() => {
            const group = this.group();
            if (!group) {
                return null;
            }
            if (typeof group.questionCount === 'number') {
                return group.questionCount;
            }
            return group.questions ? group.questions.length : null;
        }, ...(ngDevMode ? [{ debugName: "questionCount" }] : []));
        /** the live question: the form's, by its position; else what the push carries */
        this.liveQuestion = computed(() => {
            const push = this.store.push();
            if (!push) {
                return null;
            }
            const index = this.store.pushIndex();
            const question = index === null ? undefined : this.questions()[index];
            return question || liPlayQuestionFromPush(push);
        }, ...(ngDevMode ? [{ debugName: "liveQuestion" }] : []));
        this.screen = computed(() => {
            const status = this.store.status();
            if (status === 'ENDED') {
                return 'end';
            }
            if (status === 'LIVE' || status === 'PAUSED') {
                return this.qrMode() || !this.store.push() ? 'qr' : 'live';
            }
            return 'waiting';
        }, ...(ngDevMode ? [{ debugName: "screen" }] : []));
        /** the live results card for the live question, as the deck builds it, without names (R3) */
        this.card = computed(() => {
            this.tick();
            if (!this.store.push()) {
                return null;
            }
            const values = liLiveCardValues(this.store);
            values.textAnswers = values.textAnswers.slice(0, LI_STAGE_MAX_TEXT_ANSWERS);
            return liLiveCardState(this.liveQuestion(), values, {
                labels: this.labels,
                endingSoonSec: this.config.endingSoonSec,
                clockOffset: this.clock.offsetMs,
                now: this.clock.now(),
                showNames: false,
            });
        }, ...(ngDevMode ? [{ debugName: "card" }] : []));
        /** "Waiting for the coordinator to launch" only once the room says WAITING; nothing while there is no status yet */
        this.waitingCaption = computed(() => this.store.status() === 'WAITING' ? this.labels.stageWaitingToLaunch : null, ...(ngDevMode ? [{ debugName: "waitingCaption" }] : []));
        /** "N joined" on the QR screen */
        this.joinedText = computed(() => this.labels.stageJoined.replace('{n}', String(this.store.connected())), ...(ngDevMode ? [{ debugName: "joinedText" }] : []));
        /** the questions this tab saw run, the last live one included */
        this.questionsRun = computed(() => {
            const ids = this.store.pushes().map(summary => summary.pushId);
            const push = this.store.push();
            if (push) {
                ids.push(push.pushId);
            }
            return ids.filter((id, at) => ids.indexOf(id) === at).length;
        }, ...(ngDevMode ? [{ debugName: "questionsRun" }] : []));
        this.questionsRunText = computed(() => {
            const count = this.questionsRun();
            return (count === 1 ? this.labels.stageQuestionRun : this.labels.stageQuestionsRun).replace('{n}', String(count));
        }, ...(ngDevMode ? [{ debugName: "questionsRunText" }] : []));
        /** a tab opened after the run ended saw nothing: no "0 questions run" */
        this.hasStats = computed(() => this.questionsRun() > 0 || this.store.participants().length > 0, ...(ngDevMode ? [{ debugName: "hasStats" }] : []));
        /** the roster's size: everyone who joined, left or not */
        this.learnersJoinedText = computed(() => {
            const count = this.store.participants().length;
            return (count === 1 ? this.labels.stageLearnerJoined : this.labels.stageLearnersJoined).replace('{n}', String(count));
        }, ...(ngDevMode ? [{ debugName: "learnersJoinedText" }] : []));
        this.banner = computed(() => {
            if (this.setupFailed() || this.store.connectionProblem() === 'UNREACHABLE') {
                return { tone: 'error', text: this.labels.unreachable, action: this.labels.retry };
            }
            if (this.store.connectionProblem() === 'FULL') {
                return { tone: 'error', text: this.labels.sessionFull, action: null };
            }
            if (this.store.connection() === 'reconnecting' && !this.resyncing()) {
                return { tone: 'warn', text: this.labels.reconnecting, action: null };
            }
            if (this.store.connection() === 'connecting' && !this.resyncing()) {
                return { tone: 'info', text: this.labels.connecting, action: null };
            }
            return null;
        }, ...(ngDevMode ? [{ debugName: "banner" }] : []));
        this.started = false;
        this.destroyed = false;
        this.subs = new Subscription();
        /** the work for the current context; dropped when the context changes */
        this.runSubs = new Subscription();
        this.tickTimer = null;
        /**
         * The push that was live when the QR was asked for; a different one returns to Live. undefined: the room's state
         * has not arrived yet, so the first state sets it.
         */
        this.qrBaseline = undefined;
        /** the code was read again once the room went live (a stage opened before Launch gets none); once per run */
        this.codeReread = false;
        /** what the stage already reconnected for (a pushId, or the push a next question closed): each once */
        this.resyncedFor = new Set();
        /** connection states seen since the resync began: the first is the resync itself, a second means it failed */
        this.resyncStates = 0;
        this.config = resolveLiPlayConfig(configInput);
        this.labels = this.config.labels;
        // the server names questions by their stored id: the form says where each one is
        this.store.bindQuestionIds(() => this.questions().map(question => question.questionId));
        // the stage's socket: a read-only COORDINATOR view (view=STAGE), as the signed-in user
        this.connection = (connectionFactory || liSocketConnectionFactory)({
            host, config: this.config, role: 'COORDINATOR', view: 'STAGE', user: () => this.user.get(),
        });
        this.store.attach(this.connection);
        // after the store's own subscription, so the state already has the frame
        this.subs.add(this.connection.events$.subscribe(frame => {
            this.followQuestion(frame);
            this.followPush();
            this.followCode();
        }));
        // a resync that fails shows the usual banners again
        this.subs.add(this.connection.state$.subscribe(state => {
            if (!this.resyncing()) {
                return;
            }
            if (state === 'closed' || ((state === 'connecting' || state === 'reconnecting') && ++this.resyncStates > 1)) {
                this.resyncing.set(false);
            }
        }));
        this.subs.add(this.stageChannel.messages$.subscribe(message => this.onStageMessage(message)));
    }
    ngOnChanges(changes) {
        const change = changes['context'];
        if (!change) {
            return;
        }
        if (this.started && !change.firstChange && !liSameContext(change.previousValue, change.currentValue)) {
            this.resetRun();
        }
        this.start();
    }
    ngOnInit() {
        this.start();
        // outside Angular, so the page counts as stable (tests, whenStable) between ticks
        this.zone.runOutsideAngular(() => {
            this.tickTimer = setInterval(() => {
                if (this.store.push() && this.store.isRunning()) {
                    this.zone.run(() => this.tick.update(value => value + 1));
                }
            }, LI_STAGE_TICK_MS);
        });
    }
    /** the stage sends nothing, LEAVE included: it only closes its socket */
    ngOnDestroy() {
        this.destroyed = true;
        if (this.tickTimer) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
        }
        this.subs.unsubscribe();
        this.runSubs.unsubscribe();
        this.connection.close();
        this.store.detach();
        this.stageChannel.close();
    }
    /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
    currentUser() {
        return this.user.get();
    }
    onViewChange(view) {
        if (view === 'coordinator') {
            this.telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewCoordinator);
            this.openCoordinator.emit({ rtsCode: this.rtsCode() });
        }
    }
    /** Retry after "Can't reach live service" */
    retry() {
        if (this.setupFailed() || !this.rtsCode()) {
            this.setupFailed.set(false);
            this.started = false;
            this.start();
            return;
        }
        this.resyncing.set(false);
        this.connection.retry();
    }
    start() {
        const context = this.context;
        if (this.started || this.destroyed || !context) {
            return;
        }
        this.started = true;
        this.telemetry.setContext(context);
        if (!this.group()) {
            this.runSubs.add(this.host.getQuestionGroup(context.programId, context.groupId).pipe(take(1)).subscribe({
                next: group => this.group.set(group || null),
                error: () => this.group.set(null),
            }));
        }
        this.runSubs.add(this.host.getRtsCode(context).pipe(take(1)).subscribe({
            next: code => code ? this.onRtsCode(code) : this.setupFailed.set(true),
            error: () => this.setupFailed.set(true),
        }));
    }
    onRtsCode(code) {
        if (this.destroyed) {
            return;
        }
        this.rtsCode.set(code);
        this.stageChannel.open(code);
        if (this.config.socketMode === 'query') {
            this.loadQr(code);
            this.connection.connect(code);
            return;
        }
        // the stage's own validate (JOIN, STAGE): its pass opens the socket, and it carries the join code and QR
        this.runSubs.add(this.host.join(code, LI_STAGE_WHO).pipe(take(1)).subscribe({
            next: (join) => {
                if (this.destroyed || this.rtsCode() !== code) {
                    return;
                }
                this.readCode(join);
                this.connection.connect(code, join && join.pass ? join : null);
            },
            // the socket's own validate retries, or ends the run when it is over
            error: () => {
                if (!this.destroyed && this.rtsCode() === code) {
                    this.connection.connect(code);
                }
            },
        }));
    }
    /** the join code and QR from a validate; a result without a code (not launched yet) changes nothing */
    readCode(join) {
        if (!join || !join.rtsCode) {
            return;
        }
        this.joinCode.set(join.rtsCode);
        if (join.qrImage) {
            this.qrUrl.set(join.qrImage);
        }
        else {
            this.loadQr(join.rtsCode);
        }
    }
    loadQr(code) {
        this.runSubs.add(this.host.getQrImageUrl(code).pipe(take(1)).subscribe({
            next: url => this.qrUrl.set(url || null),
            error: () => this.qrUrl.set(null),
        }));
    }
    /** opened before Launch, the stage has no code: read it once the room is live (its pass is left unused) */
    followCode() {
        const code = this.rtsCode();
        if (this.codeReread || this.joinCode() || !code || this.config.socketMode === 'query' || !this.store.isRunning()) {
            return;
        }
        this.codeReread = true;
        this.runSubs.add(this.host.join(code, LI_STAGE_WHO).pipe(take(1)).subscribe({
            next: (join) => {
                if (!this.destroyed && this.rtsCode() === code) {
                    this.readCode(join);
                }
            },
            error: () => undefined,
        }));
    }
    /** another room: close this one, clear what belongs to it, and start again */
    resetRun() {
        this.runSubs.unsubscribe();
        this.runSubs = new Subscription();
        this.connection.close();
        this.stageChannel.close();
        this.group.set(null);
        this.rtsCode.set(null);
        this.qrUrl.set(null);
        this.joinCode.set(null);
        this.codeReread = false;
        this.resyncing.set(false);
        this.resyncedFor = new Set();
        this.setupFailed.set(false);
        this.store.reset();
        this.telemetry.setContext(null);
        this.qrMode.set(false);
        this.qrBaseline = undefined;
        this.started = false;
    }
    onStageMessage(message) {
        const code = this.rtsCode();
        if (code && message.rtsCode && message.rtsCode !== code) {
            return;
        }
        if (message.type === 'SHOW_QR') {
            this.enterQr();
        }
        else if (message.type === 'SHOW_LIVE') {
            this.qrMode.set(false);
            this.qrBaseline = undefined;
        }
    }
    /** the QR until a question other than the one live now is pushed */
    enterQr() {
        this.qrMode.set(true);
        const push = this.store.push();
        this.qrBaseline = this.store.status() === null ? undefined : push ? push.pushId : null;
    }
    /**
     * The server sends QUESTION_PUSHED to learners only, and the stage is a coordinator socket: it hears of a new
     * question from SESSION_STATE alone, sent on each connect. So when a frame shows the room moved on (the last
     * question closed for the next one, or numbers for a push it does not have), the stage reconnects once for it.
     */
    followQuestion(frame) {
        if (frame.event === 'SESSION_STATE') {
            this.resyncing.set(false);
            return;
        }
        const status = this.store.status();
        if (this.destroyed || this.resyncing() || frame.status === 'ERROR' || status === null || status === 'ENDED') {
            return;
        }
        const data = frame.data || {};
        const pushId = typeof data.pushId === 'string' && data.pushId ? data.pushId : null;
        const push = this.store.push();
        let reason = null;
        if (frame.event === 'ANSWERS_STOPPED' && data.reason === 'NEXT_QUESTION') {
            reason = `next:${pushId || (push ? push.pushId : '')}`;
        }
        else if (pushId && (!push || push.pushId !== pushId) && !this.store.pushes().some(done => done.pushId === pushId)) {
            reason = pushId;
        }
        if (!reason || this.resyncedFor.has(reason)) {
            return;
        }
        this.resyncedFor.add(reason);
        this.resyncStates = 0;
        this.resyncing.set(true);
        this.connection.retry();
    }
    /** after every frame: a new push ends Display QR */
    followPush() {
        if (!this.qrMode()) {
            return;
        }
        const push = this.store.push();
        const pushId = push ? push.pushId : null;
        if (this.qrBaseline === undefined) {
            if (this.store.status() !== null) {
                this.qrBaseline = pushId;
            }
            return;
        }
        if (pushId !== null && pushId !== this.qrBaseline) {
            this.qrMode.set(false);
            this.qrBaseline = undefined;
        }
    }
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStageComponent, deps: [{ token: RtsSessionStore }, { token: LiClock }, { token: LiStageChannel }, { token: i0.NgZone }, { token: LiTelemetry }, { token: LiCurrentUser }, { token: LI_PLAY_HOST }, { token: LIVE_INTERACTION_PLAY_CONFIG, optional: true }, { token: LI_RTS_CONNECTION_FACTORY, optional: true }], target: i0.ɵɵFactoryTarget.Component }); }
    static { this.ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "20.3.35", type: LiStageComponent, isStandalone: false, selector: "sb-uic-li-stage", inputs: { context: "context", showQr: "showQr" }, outputs: { openCoordinator: "openCoordinator" }, providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser], usesOnChanges: true, ngImport: i0, template: "<div class=\"li-stage\">\n  <sb-uic-li-play-header class=\"li-stage-header\" [title]=\"group()?.title || ''\" [questionCount]=\"questionCount()\"\n    [createdOn]=\"group()?.createdOn || null\" view=\"stage\" [showBack]=\"false\" [showViewSwitch]=\"screen() !== 'end'\" [labels]=\"labels\"\n    (viewChange)=\"onViewChange($event)\">\n  </sb-uic-li-play-header>\n\n  <sb-uic-li-banner *ngIf=\"banner() as notice\" class=\"li-stage-banner\" [tone]=\"notice.tone\" [text]=\"notice.text\"\n    [actionLabel]=\"notice.action\" (action)=\"retry()\">\n  </sb-uic-li-banner>\n\n  <ng-container [ngSwitch]=\"screen()\">\n    <section *ngSwitchCase=\"'waiting'\" class=\"li-stage-screen li-stage-waiting\" data-screen=\"waiting\">\n      <sb-uic-li-qr-panel class=\"li-stage-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\" [blurred]=\"true\"\n        [message]=\"waitingCaption()\">\n      </sb-uic-li-qr-panel>\n    </section>\n\n    <section *ngSwitchCase=\"'qr'\" class=\"li-stage-screen li-stage-join\" data-screen=\"qr\">\n      <sb-uic-li-qr-panel *ngIf=\"qrUrl(); else codeOnly\" class=\"li-stage-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\"\n        [code]=\"joinCode()\" [codeLabel]=\"labels.joinCode\" [blurred]=\"false\">\n      </sb-uic-li-qr-panel>\n      <ng-template #codeOnly>\n        <div *ngIf=\"joinCode()\" class=\"li-stage-code\">\n          <span class=\"li-stage-code-label\">{{ labels.joinCode }}</span>\n          <span class=\"li-stage-code-value\">{{ joinCode() }}</span>\n        </div>\n      </ng-template>\n      <div class=\"li-stage-join-text\">\n        <p class=\"li-stage-joined\" aria-live=\"polite\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon><span class=\"li-stage-joined-text\">{{ joinedText() }}</span>\n        </p>\n        <p class=\"li-stage-waiting-start\">{{ labels.stageWaitingToStart }}</p>\n      </div>\n    </section>\n\n    <section *ngSwitchCase=\"'live'\" class=\"li-stage-screen li-stage-live\" data-screen=\"live\">\n      <sb-uic-li-live-results-card class=\"li-stage-card\" [state]=\"card()\" [labels]=\"labels\" [large]=\"true\"\n        [showHint]=\"false\">\n      </sb-uic-li-live-results-card>\n    </section>\n\n    <section *ngSwitchCase=\"'end'\" class=\"li-stage-screen li-stage-end\" data-screen=\"end\">\n      <mat-icon class=\"li-stage-end-icon\" aria-hidden=\"true\">celebration</mat-icon>\n      <h2 class=\"li-stage-end-title\">{{ labels.stageThankYou }}</h2>\n      <p class=\"li-stage-end-note\">{{ labels.stageSessionEnded }}</p>\n      <p *ngIf=\"group()?.title\" class=\"li-stage-end-form\">{{ group()?.title }}</p>\n      <ul *ngIf=\"hasStats()\" class=\"li-stage-end-stats\">\n        <li class=\"li-stage-end-questions\">{{ questionsRunText() }}</li>\n        <li class=\"li-stage-end-learners\">{{ learnersJoinedText() }}</li>\n      </ul>\n    </section>\n  </ng-container>\n</div>\n", styles: [":host{display:block;min-height:100%;background:var(--li-page-bg, #f5f7fa)}.li-stage{box-sizing:border-box;display:flex;flex-direction:column;gap:var(--li-gap, 16px);max-width:1600px;margin:0 auto;padding:20px 32px 32px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}@media(max-width:600px){.li-stage{padding:16px}}.li-stage-screen{display:flex;flex:1 1 auto;flex-direction:column;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-stage-screen{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-stage-qr{flex:1 1 auto;--li-qr-size: min(56vh, 520px)}.li-stage-waiting ::ng-deep .li-qr-message{font-size:28px;line-height:36px}.li-stage-join{gap:var(--li-gap, 16px)}.li-stage-join ::ng-deep .li-qr-code-label{font-size:18px}.li-stage-join ::ng-deep .li-qr-code-value{font-size:56px;line-height:64px}.li-stage-code{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:320px;border-radius:var(--li-radius, 12px);background:var(--li-qr-panel, #1b4ca1);color:#fff}.li-stage-code-label{font-size:20px;opacity:.85}.li-stage-code-value{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:96px;font-weight:700;line-height:1.1;letter-spacing:.12em;word-break:break-all}.li-stage-join-text{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 32px;text-align:center}.li-stage-joined,.li-stage-waiting-start{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:28px;font-weight:700;line-height:36px}.li-stage-joined{display:inline-flex;align-items:center;gap:10px;color:var(--li-primary, #1b4ca1)}.li-stage-joined .mat-icon{width:32px;height:32px;font-size:32px}.li-stage-waiting-start{color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-stage-live ::ng-deep .li-qcard-meta{font-size:18px}.li-stage-live ::ng-deep .li-bar-head{margin-bottom:8px;font-size:24px;line-height:32px}.li-stage-live ::ng-deep .li-bar-track{height:22px}.li-stage-live ::ng-deep .li-bar-fill-percent{font-size:14px}.li-stage-live ::ng-deep .li-bars:has(>:nth-child(7)){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 40px}.li-stage-live ::ng-deep .li-bars.li-bars--scroll{max-height:none}.li-stage-live ::ng-deep .li-answers{max-height:none}.li-stage-live ::ng-deep .li-answer-text{font-size:24px;line-height:32px}.li-stage-live ::ng-deep .li-answer-meta{font-size:16px;line-height:22px}.li-stage-live ::ng-deep .li-cloud{min-height:240px}.li-stage-end{align-items:center;justify-content:center;gap:12px;min-height:420px;padding:40px 24px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);text-align:center}.li-stage-end-icon{width:72px;height:72px;font-size:72px;color:var(--li-primary, #1b4ca1)}.li-stage-end-title{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:48px;font-weight:700;line-height:58px}.li-stage-end-note{margin:0;font-size:24px;line-height:32px}.li-stage-end-form{margin:0;font-size:28px;line-height:36px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-stage-end-stats{display:flex;flex-wrap:wrap;justify-content:center;gap:16px 48px;margin:16px 0 0;padding:0;list-style:none}.li-stage-end-stats li{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:28px;font-weight:700;line-height:36px;color:var(--li-primary, #1b4ca1)}\n"], dependencies: [{ kind: "directive", type: i1.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "directive", type: i1.NgSwitch, selector: "[ngSwitch]", inputs: ["ngSwitch"] }, { kind: "directive", type: i1.NgSwitchCase, selector: "[ngSwitchCase]", inputs: ["ngSwitchCase"] }, { kind: "component", type: i2.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "component", type: LiQrPanelComponent, selector: "sb-uic-li-qr-panel", inputs: ["imageUrl", "qrAlt", "code", "codeLabel", "blurred", "ctaLabel", "ctaBusy", "ctaBusyLabel", "ctaDisabled", "message", "messageActionLabel", "stageLabel", "stageDisabled", "stageNote"], outputs: ["cta", "stage", "messageAction"] }, { kind: "component", type: LiBannerComponent, selector: "sb-uic-li-banner", inputs: ["tone", "text", "actionLabel", "actionDisabled"], outputs: ["action"] }, { kind: "component", type: LiPlayHeaderComponent, selector: "sb-uic-li-play-header", inputs: ["title", "questionCount", "createdOn", "view", "showBack", "showViewSwitch", "labels"], outputs: ["back", "viewChange"] }, { kind: "component", type: LiLiveResultsCardComponent, selector: "sb-uic-li-live-results-card", inputs: ["state", "labels", "showHint", "large"] }], changeDetection: i0.ChangeDetectionStrategy.OnPush }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiStageComponent, decorators: [{
            type: Component,
            args: [{ selector: 'sb-uic-li-stage', changeDetection: ChangeDetectionStrategy.OnPush, providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser], standalone: false, template: "<div class=\"li-stage\">\n  <sb-uic-li-play-header class=\"li-stage-header\" [title]=\"group()?.title || ''\" [questionCount]=\"questionCount()\"\n    [createdOn]=\"group()?.createdOn || null\" view=\"stage\" [showBack]=\"false\" [showViewSwitch]=\"screen() !== 'end'\" [labels]=\"labels\"\n    (viewChange)=\"onViewChange($event)\">\n  </sb-uic-li-play-header>\n\n  <sb-uic-li-banner *ngIf=\"banner() as notice\" class=\"li-stage-banner\" [tone]=\"notice.tone\" [text]=\"notice.text\"\n    [actionLabel]=\"notice.action\" (action)=\"retry()\">\n  </sb-uic-li-banner>\n\n  <ng-container [ngSwitch]=\"screen()\">\n    <section *ngSwitchCase=\"'waiting'\" class=\"li-stage-screen li-stage-waiting\" data-screen=\"waiting\">\n      <sb-uic-li-qr-panel class=\"li-stage-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\" [blurred]=\"true\"\n        [message]=\"waitingCaption()\">\n      </sb-uic-li-qr-panel>\n    </section>\n\n    <section *ngSwitchCase=\"'qr'\" class=\"li-stage-screen li-stage-join\" data-screen=\"qr\">\n      <sb-uic-li-qr-panel *ngIf=\"qrUrl(); else codeOnly\" class=\"li-stage-qr\" [imageUrl]=\"qrUrl()\" [qrAlt]=\"labels.qrAlt\"\n        [code]=\"joinCode()\" [codeLabel]=\"labels.joinCode\" [blurred]=\"false\">\n      </sb-uic-li-qr-panel>\n      <ng-template #codeOnly>\n        <div *ngIf=\"joinCode()\" class=\"li-stage-code\">\n          <span class=\"li-stage-code-label\">{{ labels.joinCode }}</span>\n          <span class=\"li-stage-code-value\">{{ joinCode() }}</span>\n        </div>\n      </ng-template>\n      <div class=\"li-stage-join-text\">\n        <p class=\"li-stage-joined\" aria-live=\"polite\">\n          <mat-icon aria-hidden=\"true\">group</mat-icon><span class=\"li-stage-joined-text\">{{ joinedText() }}</span>\n        </p>\n        <p class=\"li-stage-waiting-start\">{{ labels.stageWaitingToStart }}</p>\n      </div>\n    </section>\n\n    <section *ngSwitchCase=\"'live'\" class=\"li-stage-screen li-stage-live\" data-screen=\"live\">\n      <sb-uic-li-live-results-card class=\"li-stage-card\" [state]=\"card()\" [labels]=\"labels\" [large]=\"true\"\n        [showHint]=\"false\">\n      </sb-uic-li-live-results-card>\n    </section>\n\n    <section *ngSwitchCase=\"'end'\" class=\"li-stage-screen li-stage-end\" data-screen=\"end\">\n      <mat-icon class=\"li-stage-end-icon\" aria-hidden=\"true\">celebration</mat-icon>\n      <h2 class=\"li-stage-end-title\">{{ labels.stageThankYou }}</h2>\n      <p class=\"li-stage-end-note\">{{ labels.stageSessionEnded }}</p>\n      <p *ngIf=\"group()?.title\" class=\"li-stage-end-form\">{{ group()?.title }}</p>\n      <ul *ngIf=\"hasStats()\" class=\"li-stage-end-stats\">\n        <li class=\"li-stage-end-questions\">{{ questionsRunText() }}</li>\n        <li class=\"li-stage-end-learners\">{{ learnersJoinedText() }}</li>\n      </ul>\n    </section>\n  </ng-container>\n</div>\n", styles: [":host{display:block;min-height:100%;background:var(--li-page-bg, #f5f7fa)}.li-stage{box-sizing:border-box;display:flex;flex-direction:column;gap:var(--li-gap, 16px);max-width:1600px;margin:0 auto;padding:20px 32px 32px;font-family:var(--li-font-body, Lato, Noto Sans Devanagari, sans-serif);color:var(--li-text, #1f1f1f)}@media(max-width:600px){.li-stage{padding:16px}}.li-stage-screen{display:flex;flex:1 1 auto;flex-direction:column;animation:li-fade-in var(--li-motion-fast, .2s) ease-out both}@media(prefers-reduced-motion:reduce){.li-stage-screen{animation:none!important;transition:none!important}}@keyframes li-fade-in{0%{opacity:0}to{opacity:1}}.li-stage-qr{flex:1 1 auto;--li-qr-size: min(56vh, 520px)}.li-stage-waiting ::ng-deep .li-qr-message{font-size:28px;line-height:36px}.li-stage-join{gap:var(--li-gap, 16px)}.li-stage-join ::ng-deep .li-qr-code-label{font-size:18px}.li-stage-join ::ng-deep .li-qr-code-value{font-size:56px;line-height:64px}.li-stage-code{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:320px;border-radius:var(--li-radius, 12px);background:var(--li-qr-panel, #1b4ca1);color:#fff}.li-stage-code-label{font-size:20px;opacity:.85}.li-stage-code-value{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:96px;font-weight:700;line-height:1.1;letter-spacing:.12em;word-break:break-all}.li-stage-join-text{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 32px;text-align:center}.li-stage-joined,.li-stage-waiting-start{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:28px;font-weight:700;line-height:36px}.li-stage-joined{display:inline-flex;align-items:center;gap:10px;color:var(--li-primary, #1b4ca1)}.li-stage-joined .mat-icon{width:32px;height:32px;font-size:32px}.li-stage-waiting-start{color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-stage-live ::ng-deep .li-qcard-meta{font-size:18px}.li-stage-live ::ng-deep .li-bar-head{margin-bottom:8px;font-size:24px;line-height:32px}.li-stage-live ::ng-deep .li-bar-track{height:22px}.li-stage-live ::ng-deep .li-bar-fill-percent{font-size:14px}.li-stage-live ::ng-deep .li-bars:has(>:nth-child(7)){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 40px}.li-stage-live ::ng-deep .li-bars.li-bars--scroll{max-height:none}.li-stage-live ::ng-deep .li-answers{max-height:none}.li-stage-live ::ng-deep .li-answer-text{font-size:24px;line-height:32px}.li-stage-live ::ng-deep .li-answer-meta{font-size:16px;line-height:22px}.li-stage-live ::ng-deep .li-cloud{min-height:240px}.li-stage-end{align-items:center;justify-content:center;gap:12px;min-height:420px;padding:40px 24px;border:1px solid var(--li-border, #e0e4ea);border-radius:var(--li-radius, 12px);background:var(--li-surface, #ffffff);text-align:center}.li-stage-end-icon{width:72px;height:72px;font-size:72px;color:var(--li-primary, #1b4ca1)}.li-stage-end-title{margin:0;font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:48px;font-weight:700;line-height:58px}.li-stage-end-note{margin:0;font-size:24px;line-height:32px}.li-stage-end-form{margin:0;font-size:28px;line-height:36px;color:var(--li-text-muted, rgba(0, 0, 0, .6))}.li-stage-end-stats{display:flex;flex-wrap:wrap;justify-content:center;gap:16px 48px;margin:16px 0 0;padding:0;list-style:none}.li-stage-end-stats li{font-family:var(--li-font-heading, Montserrat, Lato, Noto Sans Devanagari, sans-serif);font-size:28px;font-weight:700;line-height:36px;color:var(--li-primary, #1b4ca1)}\n"] }]
        }], ctorParameters: () => [{ type: RtsSessionStore }, { type: LiClock }, { type: LiStageChannel }, { type: i0.NgZone }, { type: LiTelemetry }, { type: LiCurrentUser }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [LI_PLAY_HOST]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LIVE_INTERACTION_PLAY_CONFIG]
                }] }, { type: undefined, decorators: [{
                    type: Optional
                }, {
                    type: Inject,
                    args: [LI_RTS_CONNECTION_FACTORY]
                }] }], propDecorators: { context: [{
                type: Input
            }], showQr: [{
                type: Input
            }], openCoordinator: [{
                type: Output
            }] } });

const LI_PLAY_PIECES = [
    LiCountUpDirective,
    LiStatusPillComponent,
    LiPersonRowComponent,
    LiQrPanelComponent,
    LiBannerComponent,
    LiConfirmDialogComponent,
    LiPlayHeaderComponent,
    LiQuestionCardComponent,
    LiOptionBarsComponent,
    LiWordCloudComponent,
    LiTextAnswersComponent,
    LiResultsComponent,
    LiCountdownComponent,
    LiTimerControlComponent,
    LiLiveResultsCardComponent,
    LiQuestionListComponent,
    LiReportQuestionComponent,
    LiReportsComponent,
    LiReportDownloadComponent,
    LiAnswerInputComponent,
    LiLeaveDialogComponent,
    LiPipCardComponent,
    LiCoordinatorComponent,
    LiStageComponent,
    LiParticipantComponent,
    LiPipComponent,
];
/**
 * Live Interaction run time (screens spec §3): the shared presentational pieces, the socket state layer and the
 * containers, for the Program Coordinator page and the learner player. Independent of the consumption library: the
 * authoring question types it reads are copied into models/li-question.model.ts.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
class LiveInteractionPlayModule {
    static { this.ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiveInteractionPlayModule, deps: [], target: i0.ɵɵFactoryTarget.NgModule }); }
    static { this.ɵmod = i0.ɵɵngDeclareNgModule({ minVersion: "14.0.0", version: "20.3.35", ngImport: i0, type: LiveInteractionPlayModule, declarations: [LiCountUpDirective,
            LiStatusPillComponent,
            LiPersonRowComponent,
            LiQrPanelComponent,
            LiBannerComponent,
            LiConfirmDialogComponent,
            LiPlayHeaderComponent,
            LiQuestionCardComponent,
            LiOptionBarsComponent,
            LiWordCloudComponent,
            LiTextAnswersComponent,
            LiResultsComponent,
            LiCountdownComponent,
            LiTimerControlComponent,
            LiLiveResultsCardComponent,
            LiQuestionListComponent,
            LiReportQuestionComponent,
            LiReportsComponent,
            LiReportDownloadComponent,
            LiAnswerInputComponent,
            LiLeaveDialogComponent,
            LiPipCardComponent,
            LiCoordinatorComponent,
            LiStageComponent,
            LiParticipantComponent,
            LiPipComponent], imports: [CommonModule,
            MatDialogModule,
            MatIconModule,
            MatSnackBarModule], exports: [LiCountUpDirective,
            LiStatusPillComponent,
            LiPersonRowComponent,
            LiQrPanelComponent,
            LiBannerComponent,
            LiConfirmDialogComponent,
            LiPlayHeaderComponent,
            LiQuestionCardComponent,
            LiOptionBarsComponent,
            LiWordCloudComponent,
            LiTextAnswersComponent,
            LiResultsComponent,
            LiCountdownComponent,
            LiTimerControlComponent,
            LiLiveResultsCardComponent,
            LiQuestionListComponent,
            LiReportQuestionComponent,
            LiReportsComponent,
            LiReportDownloadComponent,
            LiAnswerInputComponent,
            LiLeaveDialogComponent,
            LiPipCardComponent,
            LiCoordinatorComponent,
            LiStageComponent,
            LiParticipantComponent,
            LiPipComponent] }); }
    static { this.ɵinj = i0.ɵɵngDeclareInjector({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiveInteractionPlayModule, imports: [CommonModule,
            MatDialogModule,
            MatIconModule,
            MatSnackBarModule] }); }
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "20.3.35", ngImport: i0, type: LiveInteractionPlayModule, decorators: [{
            type: NgModule,
            args: [{
                    declarations: LI_PLAY_PIECES,
                    imports: [
                        CommonModule,
                        MatDialogModule,
                        MatIconModule,
                        MatSnackBarModule,
                    ],
                    exports: LI_PLAY_PIECES,
                }]
        }] });

// The question types of a Live Interaction form. A copy of the authoring types in the consumption library
// (live-interaction/models/live-interaction.model.ts), so this package does not depend on consumption.
// Keep the two in step: they mirror the RTS question group API, and hosts pass consumption's LiQuestion here.

const DEMO_NAMES = [
    'Anita Sharma', 'Rahul Verma', 'Priya Nair', 'Arjun Mehta', 'Kavya Iyer', 'Rohan Gupta',
    'Sneha Patil', 'Vikram Singh', 'Meera Joshi', 'Aditya Rao', 'Pooja Desai', 'Karan Malhotra',
];
/** words for a simulated word cloud, Devanagari included */
const DEMO_WORDS = [
    'design', 'users', 'empathy', 'research', 'prototype', 'simple', 'feedback', 'clarity', 'सहयोग', 'नवाचार',
    'testing', 'flow', 'colour', 'access', 'सरल', 'journey',
];
/** texts for simulated open-ended answers */
const DEMO_TEXTS = [
    'Start with what the learner already knows.',
    'Short sessions with a quick recap work best for me.',
    'More hands-on examples, please.',
    'उदाहरणों से समझना आसान होता है।',
    'Group discussions helped me the most.',
    'I would like the slides shared before the session.',
    'Pair work and peer review.',
    'Keep the pace steady and check in often.',
];
/** a small seeded generator (mulberry32), so a simulated run repeats */
function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
        // tslint:disable:no-bitwise
        value = (value + 0x6d2b79f5) >>> 0;
        let t = value;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        // tslint:enable:no-bitwise
    };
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
class FakeRtsConnection {
    constructor(options = {}) {
        this.options = options;
        this.eventsSubject = new Subject();
        this.stateSubject = new BehaviorSubject('idle');
        this.closedSubject = new Subject();
        this.events$ = this.eventsSubject.asObservable();
        this.state$ = this.stateSubject.asObservable().pipe(distinctUntilChanged());
        this.closed$ = this.closedSubject.asObservable();
        this.rtsCode = null;
        /** the pass handed to the last connect, if any */
        this.connectJoin = null;
        /** one per connect and reconnect */
        this.passCount = 0;
        /** every request sent, LEAVE included */
        this.sent = [];
        this.seq = 0;
        this.pushSeq = 0;
        /** questionIds in the order they were first pushed, for ids the form list and 'Q<n>' cannot place */
        this.pushedIds = [];
        this.autoJoinTimer = null;
        this.autoJoined = 0;
        this.current = null;
        /** every pushed question, oldest first, kept with its answers after it closes and after END_SESSION (report) */
        this.runs = [];
        /** when END_SESSION ended the run */
        this.endedAt = null;
        /** the questions that closed, oldest first (B14) */
        this.done = [];
        this.expiryTimer = null;
        this.answerTimer = null;
        this.timers = new Set();
        this.held = new Map();
        this.mirrorChannel = null;
        this.role = options.role || 'COORDINATOR';
        this.roomId = options.roomId || 'room-fake';
        this.selfUserId = options.selfUserId || 'me';
        this.status = options.status || 'WAITING';
        this.participants = (options.participants || []).map(person => ({ ...person }));
        this.features = {
            updateTimer: false, hideResults: false, respondents: false, questionProgress: false,
            ...(options.features || {}),
        };
        const simulate = options.simulateAnswers;
        this.random = simulate && simulate !== true && simulate.random ? simulate.random : seededRandom(20261201);
    }
    get state() {
        return this.stateSubject.value;
    }
    /** who is connected right now */
    get connected() {
        return this.participants.filter(person => person.connected).length;
    }
    /** a mirror follower: it only plays what the source tab posts */
    get isFollower() {
        return !!this.options.mirror && this.options.mirror.role === 'follower';
    }
    /** a learner's socket */
    get isParticipant() {
        return this.role === 'PARTICIPANT';
    }
    /** the live question's id, or null */
    get currentPushId() {
        return this.current ? this.current.pushId : null;
    }
    connect(rtsCode, join) {
        this.rtsCode = rtsCode;
        this.connectJoin = join || null;
        this.openMirror();
        this.open();
    }
    retry() {
        this.open();
    }
    request(event, data) {
        if (this.state !== 'open') {
            return Promise.reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED));
        }
        const requestId = this.nextRequestId();
        this.sent.push({ event, requestId, data: data === undefined ? {} : data });
        if (this.isFollower) {
            // a follower only plays the source's frames; it has nothing to answer with
            return Promise.reject(new RtsRequestError('FORBIDDEN'));
        }
        return new Promise((resolve, reject) => {
            this.held.set(requestId, { resolve, reject });
            if (this.options.holdRequests) {
                this.later(() => {
                    if (this.held.delete(requestId)) {
                        reject(new RtsRequestError(RTS_ERROR_TIMEOUT));
                    }
                }, this.options.requestTimeoutMs || 10000);
                return;
            }
            this.deliver(() => this.answer(event, requestId, data));
        });
    }
    leave() {
        if (this.state === 'open') {
            this.sent.push({ event: 'LEAVE', requestId: this.nextRequestId(), data: {} });
        }
        this.close();
    }
    close() {
        // a learner's socket closes, the room carries on (its timers keep running until destroy)
        if (!this.isParticipant) {
            this.stopTimers();
        }
        this.closeMirror();
        this.rejectHeld(RTS_ERROR_CLOSED);
        if (this.state !== 'idle') {
            this.stateSubject.next('closed');
        }
    }
    /** stop the simulated room for good: every timer, and the socket */
    destroy() {
        this.stopTimers();
        this.close();
    }
    /**
     * Play the coordinator in this room: the request runs as if a coordinator sent it (START_SESSION, PUSH_QUESTION,
     * STOP_ANSWERS, RESUME_ANSWERS, SHOW_RESULTS, REVEAL_ANSWER, END_SESSION, …) and this socket gets the events, not the
     * _RESULT. Returns the refusal code, or null when it went ahead.
     */
    drive(event, data) {
        return this.answer(event, null, data === undefined ? {} : data, false);
    }
    /** the coordinator drops: PAUSED, COORDINATOR_AWAY */
    coordinatorAway() {
        if (this.status === 'LIVE') {
            this.status = 'PAUSED';
            this.emit({ event: 'COORDINATOR_AWAY', data: {} });
        }
    }
    /** the coordinator is back: LIVE, COORDINATOR_BACK */
    coordinatorBack() {
        if (this.status === 'PAUSED') {
            this.status = 'LIVE';
            this.emit({ event: 'COORDINATOR_BACK', data: {} });
        }
    }
    /** role PARTICIPANT: this learner has an answer for the live question */
    get selfAnswered() {
        return !!this.current && this.current.answered.some(item => item.userId === this.selfUserId);
    }
    /** send any server frame as it is (ts and roomId filled in) */
    emit(frame) {
        this.send({ roomId: this.roomId, ts: Date.now(), ...frame });
    }
    /** a learner joins: PARTICIPANT_JOINED with the new connected count */
    addParticipant(person) {
        const joined = { joinedAt: Date.now(), ...person, connected: true };
        this.participants = [joined, ...this.participants.filter(item => item.userId !== joined.userId)];
        const { connected: _ignored, ...data } = joined;
        this.emit({ event: 'PARTICIPANT_JOINED', data: { ...data, connected: this.connected } });
    }
    /** a learner leaves: PARTICIPANT_LEFT with the new connected count */
    removeParticipant(userId) {
        const person = this.participants.find(item => item.userId === userId);
        if (person) {
            person.connected = false;
        }
        this.emit({ event: 'PARTICIPANT_LEFT', data: { userId, name: person ? person.name : '', connected: this.connected } });
    }
    /**
     * A learner answers the live question, as the server would see it: the counts, LIVE_STATS, LIVE_RESULTS,
     * LIVE_TEXT_ANSWERS for open-ended, and ANSWER_RECEIVED with the respondents feature. Ignored when answers are
     * closed or the learner already answered. choice: option positions; words: up to 3; text: open-ended.
     */
    submitAnswer(userId, answer) {
        const push = this.current;
        if (!push || !push.answersOpen || this.status !== 'LIVE' || push.answered.some(item => item.userId === userId)) {
            return false;
        }
        const person = this.participants.find(item => item.userId === userId);
        const name = person ? person.name : userId;
        const answeredAt = Date.now();
        const kept = { userId, name, answeredAt };
        if (push.type === 'SINGLE' || push.type === 'MULTI') {
            const valid = (answer.choice || []).filter(at => at >= 0 && at < push.counts.length)
                .filter((at, position, list) => list.indexOf(at) === position);
            const choice = push.type === 'SINGLE' ? valid.slice(0, 1) : valid;
            choice.forEach(at => push.counts[at] += 1);
            kept.choice = choice;
        }
        else if (push.type === 'WORD_CLOUD') {
            const words = (answer.words || []).slice(0, 3).map(word => word.trim().toLowerCase()).filter(Boolean);
            words.forEach(word => {
                push.words[word] = (push.words[word] || 0) + 1;
            });
            kept.words = words;
        }
        else {
            push.textAnswers.push({ userId, name, text: answer.text || '', answeredAt });
            kept.text = answer.text || '';
        }
        push.answered.push(kept);
        this.emit({ event: 'LIVE_STATS', data: { pushId: push.pushId, connected: this.connected, answered: push.answered.length } });
        if (push.type === 'TEXT') {
            this.emit({ event: 'LIVE_TEXT_ANSWERS', data: { pushId: push.pushId, items: [{ name, text: answer.text || '', answeredAt }] } });
        }
        else {
            this.emit({ event: 'LIVE_RESULTS', data: { pushId: push.pushId, ...this.resultsOf(push) } });
        }
        if (this.features.respondents) {
            this.emit({ event: 'ANSWER_RECEIVED', data: { pushId: push.pushId, userId, name, answeredAt } });
        }
        return true;
    }
    /** the live timer runs out now: ANSWERS_STOPPED {reason: TIMER} */
    expireTimer() {
        if (this.current && this.current.answersOpen) {
            this.stopAnswers('TIMER');
        }
    }
    /** the socket closes with this code; the fake reconnects (new pass, SESSION_STATE) like the real one */
    simulateClose(code) {
        this.rejectHeld(RTS_ERROR_CLOSED);
        if (RTS_STOP_CLOSE_CODES.indexOf(code) >= 0) {
            this.stopTimers();
            this.stateSubject.next('closed');
            this.closedSubject.next({ code, willRetry: false, gaveUp: false });
            return;
        }
        this.stateSubject.next('reconnecting');
        this.closedSubject.next({ code, willRetry: true, gaveUp: false });
        this.deliver(() => this.open());
    }
    /** the run is over (SESSION_ENDED seen, or validate refused with RTS_RUN_ENDED): closed for good, no reconnect */
    simulateRunEnded(code = RTS_CLOSE_NORMAL) {
        this.rejectHeld(RTS_ERROR_CLOSED);
        this.stopAutoJoin();
        this.stopTimers();
        this.stateSubject.next('closed');
        this.closedSubject.next({ code, willRetry: false, gaveUp: false, ended: true });
    }
    /** the socket closes and every reconnect attempt fails, so the screen offers Retry */
    simulateUnreachable(code = 1006) {
        this.rejectHeld(RTS_ERROR_CLOSED);
        this.stopAutoJoin();
        this.stateSubject.next('reconnecting');
        this.closedSubject.next({ code, willRetry: true, gaveUp: false });
        this.stateSubject.next('closed');
        this.closedSubject.next({ code, willRetry: false, gaveUp: true });
    }
    /** answer a held request (holdRequests) as the server would */
    releaseRequests() {
        const ids = Array.from(this.held.keys());
        ids.forEach(requestId => {
            const request = this.sent.find(item => item.requestId === requestId);
            if (request) {
                this.answer(request.event, requestId, request.data);
            }
        });
    }
    /**
     * The run's report (B16), as the demo host serves it: one entry per pushed question (the latest push of a
     * question), in form order, with the responses, the counts / top 30 words / open-ended answers (no names), and for
     * a graded choice question how many answered correctly by the answer key (MULTI: exactly the correct set).
     */
    report() {
        const latest = this.latestRuns();
        const questions = Array.from(latest.keys()).sort((a, b) => a - b)
            .map(index => this.reportQuestion(index, latest.get(index)));
        const report = { roomId: this.roomId, questions };
        if (this.endedAt !== null) {
            report.endedAt = this.endedAt;
        }
        return report;
    }
    /**
     * Who responded to a question (B8), in answer order: with optionPosition, only who chose that option (choice
     * questions); without it, everyone. Empty for a question that was not pushed.
     */
    respondents(questionIndex, optionPosition) {
        const push = this.latestRuns().get(questionIndex);
        if (!push) {
            return [];
        }
        return push.answered
            .filter(item => optionPosition === undefined || optionPosition === null
            || (item.choice || []).indexOf(optionPosition) >= 0)
            .map(item => {
            const person = this.participants.find(candidate => candidate.userId === item.userId);
            const row = { userId: item.userId, name: item.name, joinedAt: item.answeredAt, connected: !!person && person.connected };
            if (person && person.avatarUrl) {
                row.avatarUrl = person.avatarUrl;
            }
            if (person && person.designation) {
                row.designation = person.designation;
            }
            if (person && person.code) {
                row.code = person.code;
            }
            return row;
        });
    }
    /** the full state, as sent after every connect */
    sessionState() {
        const data = {
            role: this.role,
            status: this.status,
            roomId: this.roomId,
            connected: this.connected,
            participants: this.participants.map(person => ({ ...person })),
            currentPush: this.current ? this.currentPushState(this.current) : null,
        };
        if (this.features.questionProgress) {
            data.pushes = this.done.map(item => ({ ...item }));
        }
        if (this.isParticipant) {
            // the RTS doc's myAnswer is only {status} (B11)
            data.myAnswer = this.selfAnswered ? { status: 'RECORDED' } : null;
        }
        return { event: 'SESSION_STATE', roomId: this.roomId, ts: Date.now(), data };
    }
    currentPushState(push) {
        const state = {
            ...this.pushPayload(push, !this.isParticipant || push.revealed),
            answered: push.answered.length,
            resultsShown: push.resultsShown,
            answerRevealed: push.revealed,
            results: this.resultsOf(push),
            textAnswers: push.textAnswers.map(item => ({ name: item.name, text: item.text, answeredAt: item.answeredAt })),
        };
        if (this.isParticipant && !push.resultsShown) {
            // a participant gets result data only once results were shown (§6.1)
            delete state.results;
        }
        if (this.features.respondents) {
            state.respondents = push.answered.map(item => ({ userId: item.userId, name: item.name, answeredAt: item.answeredAt }));
        }
        return state;
    }
    /** where a questionId sits in the form: the form's ids, then 'Q<n>', then the order it was first pushed in */
    indexOfQuestion(questionId) {
        const index = liQuestionIndexFromId(questionId, this.options.questionIds);
        if (index !== null) {
            return index;
        }
        if (!questionId) {
            return null;
        }
        if (this.pushedIds.indexOf(questionId) < 0) {
            this.pushedIds.push(questionId);
        }
        return this.pushedIds.indexOf(questionId);
    }
    /** by question index, the latest push of each question */
    latestRuns() {
        const latest = new Map();
        this.runs.forEach(push => {
            const index = push.questionIndex !== null && isFinite(push.questionIndex)
                ? push.questionIndex : this.indexOfQuestion(push.questionId);
            if (index !== null) {
                latest.set(index, push);
            }
        });
        return latest;
    }
    reportQuestion(questionIndex, push) {
        const question = { questionIndex, total: push.answered.length };
        if (push.type === 'SINGLE' || push.type === 'MULTI') {
            question.counts = push.counts.slice();
            if (push.correct && push.correct.length) {
                const key = push.correct.map(Number).sort((a, b) => a - b);
                question.correctCount = push.answered.filter(item => {
                    const chosen = (item.choice || []).slice().sort((a, b) => a - b);
                    return chosen.length === key.length && chosen.every((at, position) => at === key[position]);
                }).length;
            }
        }
        else if (push.type === 'WORD_CLOUD') {
            question.words = this.resultsOf(push).top.map(item => [item.word, item.count]);
        }
        else {
            question.textAnswers = push.answered.map(item => ({ text: item.text || '', answeredAt: item.answeredAt }));
        }
        return question;
    }
    /** the push as QUESTION_PUSHED carries it; the answer key only for a coordinator */
    pushPayload(push, forCoordinator) {
        const payload = {
            pushId: push.pushId,
            questionId: push.questionId,
            type: push.type,
            text: push.text,
            options: push.options.map((text, at) => ({ id: push.optionIds[at], text, imageUrl: push.optionImages[at] || null })),
            endsAt: push.endsAt,
            answersOpen: push.answersOpen,
        };
        if (push.maxChars !== undefined) {
            payload.maxChars = push.maxChars;
        }
        if (push.maxWords !== undefined) {
            payload.maxWords = push.maxWords;
        }
        if (push.questionCount !== undefined) {
            payload.questionCount = push.questionCount;
        }
        if (this.features.questionProgress && push.questionIndex !== null) {
            payload.questionIndex = push.questionIndex;
        }
        if (push.type === 'SINGLE' || push.type === 'MULTI') {
            payload.mode = push.correct ? 'GRADED' : 'POLL';
        }
        if (forCoordinator && push.correct) {
            payload.correctOptionIds = this.keyIds(push);
        }
        return payload;
    }
    resultsOf(push) {
        if (push.type === 'WORD_CLOUD') {
            const top = Object.keys(push.words)
                .map(word => ({ word, count: push.words[word] }))
                .sort((a, b) => (b.count - a.count) || (a.word < b.word ? -1 : 1))
                .slice(0, 30);
            return { total: push.answered.length, top };
        }
        if (push.type === 'TEXT') {
            return { total: push.answered.length };
        }
        // choice counts keyed by option id (§6.2)
        const counts = {};
        push.optionIds.forEach((id, at) => {
            counts[id] = push.counts[at];
        });
        return { total: push.answered.length, counts };
    }
    /** the answer key as option ids */
    keyIds(push) {
        return (push.correct || []).map(at => push.optionIds[at]).filter(id => id !== undefined);
    }
    open() {
        this.stateSubject.next(this.passCount > 0 ? 'reconnecting' : 'connecting');
        if (this.isFollower) {
            this.deliver(() => {
                this.passCount += 1;
                this.stateSubject.next('open');
                this.postMirror({ kind: 'li-fake-hello' });
            });
            return;
        }
        this.deliver(() => {
            this.passCount += 1;
            this.stateSubject.next('open');
            this.send(this.sessionState());
            this.startAutoJoin();
            this.startAnswering();
        });
    }
    /** an error code for a request the fake refuses, or null to go ahead */
    refusal(event, data) {
        const failWith = this.options.failWith && this.options.failWith[event];
        if (failWith) {
            return failWith;
        }
        const needsLive = ['PUSH_QUESTION', 'STOP_ANSWERS', 'RESUME_ANSWERS', 'SHOW_RESULTS', 'HIDE_RESULTS', 'REVEAL_ANSWER',
            'UPDATE_TIMER'];
        if ((event === 'UPDATE_TIMER' && !this.features.updateTimer) || (event === 'HIDE_RESULTS' && !this.features.hideResults)) {
            return 'UNKNOWN_EVENT';
        }
        if (needsLive.indexOf(event) >= 0 && this.status !== 'LIVE' && this.status !== 'PAUSED') {
            return 'NOT_LIVE';
        }
        if (event === 'PUSH_QUESTION' && (!data || !data.question || !data.question.type)) {
            return 'BAD_MESSAGE';
        }
        if (needsLive.indexOf(event) >= 0 && event !== 'PUSH_QUESTION') {
            if (!this.current || (data && data.pushId && data.pushId !== this.current.pushId)) {
                return 'NOT_CURRENT_QUESTION';
            }
        }
        if (event === 'REVEAL_ANSWER' && this.current && !this.current.correct) {
            return 'NOT_GRADED';
        }
        return null;
    }
    /** a request answered as the server would; sendReply false (drive): no _RESULT is sent. The refusal code, or null. */
    answer(event, requestId, data, sendReply = true) {
        const pending = requestId ? this.held.get(requestId) : undefined;
        if (requestId) {
            this.held.delete(requestId);
        }
        const code = this.refusal(event, data);
        if (code) {
            const failed = {
                event: `${event}_RESULT`, requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(),
                status: 'ERROR', error: { code, message: code },
            };
            if (sendReply) {
                this.send(failed);
            }
            if (pending) {
                pending.reject(new RtsRequestError(code, code, failed));
            }
            return code;
        }
        let result = {};
        const after = [];
        switch (event) {
            case 'START_SESSION':
                this.status = 'LIVE';
                result = { status: 'LIVE' };
                after.push(() => {
                    if (this.options.coordinatorEvents || this.isParticipant) {
                        this.emit({ event: 'SESSION_STARTED', data: { status: 'LIVE' } });
                    }
                    this.startAutoJoin();
                });
                break;
            case 'PUSH_QUESTION': {
                const push = this.push(data);
                result = this.options.bareReplies
                    ? { pushId: push.pushId, endsAt: push.endsAt }
                    : { pushId: push.pushId, questionId: push.questionId, endsAt: push.endsAt, answersOpen: true };
                if (!this.options.bareReplies && this.features.questionProgress && push.questionIndex !== null) {
                    result.questionIndex = push.questionIndex;
                }
                after.push(() => {
                    if (this.options.coordinatorEvents || this.isParticipant) {
                        // a learner never gets the answer key with the question
                        this.emit({ event: 'QUESTION_PUSHED', data: this.pushPayload(push, !this.isParticipant) });
                    }
                    this.startAnswering();
                });
                break;
            }
            case 'STOP_ANSWERS': {
                const push = this.current;
                result = { pushId: push.pushId, answered: push.answered.length };
                const reason = data && data.reason === 'TIMER' ? 'TIMER' : 'BY_COORDINATOR';
                // the first close wins; a later stop changes nothing (§5.3)
                after.push(() => {
                    if (push.answersOpen) {
                        this.stopAnswers(reason);
                    }
                });
                break;
            }
            case 'RESUME_ANSWERS': {
                const push = this.current;
                this.setTimer(push, this.timerFrom(data, null));
                push.answersOpen = true;
                // like the server (Frames.map drops nulls): no timer means no endsAt field at all
                result = push.endsAt === null ? { pushId: push.pushId } : { pushId: push.pushId, endsAt: push.endsAt };
                const resumed = { ...result };
                after.push(() => {
                    this.emit({ event: 'ANSWERS_RESUMED', data: resumed });
                    this.startAnswering();
                });
                break;
            }
            case 'UPDATE_TIMER': {
                const push = this.current;
                this.setTimer(push, this.timerFrom(data, null), !push.answersOpen);
                result = { pushId: push.pushId, endsAt: push.endsAt };
                after.push(() => this.emit({ event: 'TIMER_UPDATED', data: { pushId: push.pushId, endsAt: push.endsAt } }));
                break;
            }
            case 'SHOW_RESULTS': {
                const push = this.current;
                push.resultsShown = true;
                after.push(() => this.emit({ event: 'RESULTS_SHOWN', data: { pushId: push.pushId, results: this.resultsOf(push) } }));
                break;
            }
            case 'HIDE_RESULTS': {
                const push = this.current;
                push.resultsShown = false;
                after.push(() => this.emit({ event: 'RESULTS_HIDDEN', data: { pushId: push.pushId } }));
                break;
            }
            case 'REVEAL_ANSWER': {
                const push = this.current;
                push.revealed = true;
                after.push(() => this.emit({ event: 'ANSWER_REVEALED', data: { pushId: push.pushId, correctOptionIds: this.keyIds(push) } }));
                break;
            }
            case 'SUBMIT_ANSWER': {
                // the status is on the frame: RECORDED / NOT_RECORDED with error.code (§3.2, §5.6)
                const outcome = this.submitSelf(data);
                const reply = {
                    event: 'SUBMIT_ANSWER_RESULT', requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(),
                    status: outcome.status, data: { pushId: data && data.pushId },
                };
                if (outcome.reason) {
                    reply.error = { code: outcome.reason, message: outcome.reason };
                }
                if (sendReply) {
                    this.send(reply);
                }
                if (pending) {
                    pending.resolve(reply);
                }
                return null;
            }
            case 'END_SESSION':
                this.closeCurrent();
                this.status = 'ENDED';
                this.endedAt = Date.now();
                result = { pushed: this.pushSeq, participants: this.participants.length };
                after.push(() => {
                    this.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } });
                    this.simulateRunEnded(RTS_CLOSE_NORMAL);
                });
                break;
        }
        const reply = {
            event: `${event}_RESULT`, requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(), status: 'OK', data: result,
        };
        if (sendReply) {
            this.send(reply);
        }
        if (pending) {
            pending.resolve(reply);
        }
        after.forEach(run => run());
        return null;
    }
    /**
     * This learner's SUBMIT_ANSWER: RECORDED, or NOT_RECORDED with the reason. choice holds option ids, which are the
     * positions here (the fake pushes plain texts).
     */
    submitSelf(data) {
        const push = this.current;
        if (!data || !data.pushId) {
            return { status: 'NOT_RECORDED', reason: 'INVALID_ANSWER' };
        }
        if (!push) {
            return { status: 'NOT_RECORDED', reason: 'NO_ACTIVE_QUESTION' };
        }
        if (data.pushId !== push.pushId) {
            return { status: 'NOT_RECORDED', reason: 'NOT_CURRENT_QUESTION' };
        }
        if (push.answered.some(item => item.userId === this.selfUserId)) {
            return { status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' };
        }
        // closed, not LIVE (paused included) or past the deadline: ANSWERS_STOPPED (§5.6)
        if (!push.answersOpen || this.status !== 'LIVE') {
            return { status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED' };
        }
        // option ids, not positions (§5.6)
        let choice;
        if (push.type === 'SINGLE' || push.type === 'MULTI') {
            const ids = Array.isArray(data.choice) ? data.choice : [];
            choice = ids.map(id => push.optionIds.indexOf(String(id)));
            const distinct = choice.filter((at, position, list) => list.indexOf(at) === position);
            if (!choice.length || choice.some(at => at < 0) || distinct.length !== choice.length
                || (push.type === 'SINGLE' && choice.length !== 1)) {
                return { status: 'NOT_RECORDED', reason: 'INVALID_ANSWER' };
            }
        }
        this.submitAnswer(this.selfUserId, {
            choice,
            words: Array.isArray(data && data.words) ? data.words.map((word) => String(word)) : undefined,
            text: data && typeof data.text === 'string' ? data.text : undefined,
        });
        return { status: 'RECORDED' };
    }
    /** a valid timer in seconds from a request, or the fallback; null means no limit */
    timerFrom(data, fallback) {
        if (data && 'timerSec' in data) {
            const value = Number(data.timerSec);
            return data.timerSec !== null && isFinite(value) && value > 0 ? value : null;
        }
        return fallback;
    }
    /** a new live question; the previous one closes (NEXT_QUESTION) */
    push(data) {
        this.closeCurrent();
        this.pushSeq += 1;
        const question = data.question;
        // option objects {id, text} (the protocol, §5.2) or plain texts (older shapes)
        const rawOptions = Array.isArray(question.options) ? question.options : [];
        const options = rawOptions.map(option => option && typeof option === 'object' ? String(option.text || '') : String(option));
        const optionImages = rawOptions.map(option => option && typeof option === 'object' && typeof option.imageUrl === 'string' && option.imageUrl ? option.imageUrl : null);
        const optionIds = rawOptions.map((option, at) => option && typeof option === 'object' && option.id !== undefined && option.id !== null ? String(option.id) : String(at));
        // the answer key: correctOptionIds (ids, the protocol) or correct (positions, older shapes)
        const key = Array.isArray(question.correctOptionIds)
            ? question.correctOptionIds.map((id) => optionIds.indexOf(String(id))).filter((at) => at >= 0)
            : Array.isArray(question.correct) ? question.correct.slice() : [];
        const questionId = String(data.questionId || question.questionId || `Q${this.pushSeq}`);
        const push = {
            pushId: `push-${this.pushSeq}`,
            questionId,
            questionIndex: data.questionIndex !== undefined ? Number(data.questionIndex) : this.indexOfQuestion(questionId),
            type: question.type,
            text: question.text || '',
            options,
            optionIds,
            optionImages,
            correct: key.length ? key : null,
            timerSec: null,
            endsAt: null,
            answersOpen: true,
            resultsShown: false,
            revealed: false,
            counts: options.map(() => 0),
            words: {},
            answered: [],
            textAnswers: [],
        };
        if (question.maxChars !== undefined) {
            push.maxChars = question.maxChars;
        }
        if (question.maxWords !== undefined) {
            push.maxWords = question.maxWords;
        }
        if (data.questionCount !== undefined) {
            push.questionCount = Number(data.questionCount);
        }
        this.current = push;
        this.runs.push(push);
        this.setTimer(push, this.timerFrom(data, null));
        return push;
    }
    /** set the timer from now; it closes answers when it runs out. paused: only remember the time */
    setTimer(push, timerSec, paused = false) {
        this.clearExpiry();
        push.timerSec = timerSec;
        push.endsAt = timerSec ? Date.now() + timerSec * 1000 : null;
        if (timerSec && !paused && this.options.runTimer !== false) {
            this.expiryTimer = setTimeout(() => {
                this.expiryTimer = null;
                this.expireTimer();
            }, timerSec * 1000);
        }
    }
    stopAnswers(reason) {
        const push = this.current;
        if (!push) {
            return;
        }
        this.clearExpiry();
        this.stopAnswering();
        push.answersOpen = false;
        this.emit({ event: 'ANSWERS_STOPPED', data: { pushId: push.pushId, reason } });
    }
    /** the live question closes for good: it goes to the completed list (B14) */
    closeCurrent() {
        const push = this.current;
        if (!push) {
            return;
        }
        this.clearExpiry();
        this.stopAnswering();
        push.answersOpen = false;
        this.done.push({
            pushId: push.pushId, questionId: push.questionId, questionIndex: push.questionIndex, closedAt: Date.now(),
            total: push.answered.length,
        });
        this.current = null;
    }
    /** simulateAnswers: the next connected learner who has not answered does, every everyMs, while answers are open */
    startAnswering() {
        const simulate = this.options.simulateAnswers;
        if (!simulate || this.isFollower || this.answerTimer || !this.current || !this.current.answersOpen || this.status !== 'LIVE') {
            return;
        }
        const everyMs = simulate !== true && simulate.everyMs ? simulate.everyMs : 1500;
        this.answerTimer = setInterval(() => {
            if (this.state !== 'open') {
                return;
            }
            const push = this.current;
            if (!push || !push.answersOpen || this.status !== 'LIVE') {
                this.stopAnswering();
                return;
            }
            const next = this.participants.find(person => person.connected && !push.answered.some(item => item.userId === person.userId));
            if (next) {
                this.submitAnswer(next.userId, this.simulatedAnswer(push));
            }
        }, everyMs);
    }
    /** a plausible answer: one option is the favourite, so a leader shows; words and texts from the demo lists */
    simulatedAnswer(push) {
        const pick = (count) => Math.min(count - 1, Math.floor(this.random() * count));
        if (push.type === 'SINGLE' || push.type === 'MULTI') {
            const size = push.options.length;
            if (!size) {
                return { choice: [] };
            }
            const favourite = push.correct && push.correct.length ? push.correct[0] : (push.pushId.length + size) % size;
            const first = this.random() < 0.5 ? favourite : pick(size);
            if (push.type === 'SINGLE') {
                return { choice: [first] };
            }
            const second = pick(size);
            return { choice: second === first || this.random() < 0.4 ? [first] : [first, second] };
        }
        if (push.type === 'WORD_CLOUD') {
            const count = 1 + pick(3);
            const words = [];
            for (let i = 0; i < count; i += 1) {
                // the first few words come up more often, so sizes differ
                const word = DEMO_WORDS[pick(this.random() < 0.5 ? 4 : DEMO_WORDS.length)];
                if (words.indexOf(word) < 0) {
                    words.push(word);
                }
            }
            return { words };
        }
        return { text: DEMO_TEXTS[pick(DEMO_TEXTS.length)] };
    }
    stopAnswering() {
        if (this.answerTimer) {
            clearInterval(this.answerTimer);
            this.answerTimer = null;
        }
    }
    clearExpiry() {
        if (this.expiryTimer) {
            clearTimeout(this.expiryTimer);
            this.expiryTimer = null;
        }
    }
    startAutoJoin() {
        const auto = this.options.autoJoin;
        if (!auto || this.isFollower || this.autoJoinTimer || this.status !== 'LIVE') {
            return;
        }
        const settings = auto === true ? {} : auto;
        const names = settings.names && settings.names.length ? settings.names : DEMO_NAMES;
        const max = settings.max || 12;
        this.autoJoinTimer = setInterval(() => {
            if (this.state !== 'open' || this.status !== 'LIVE') {
                return;
            }
            if (this.autoJoined >= max) {
                this.stopAutoJoin();
                return;
            }
            const index = this.autoJoined;
            this.autoJoined += 1;
            this.addParticipant({ userId: `demo-${index + 1}`, name: names[index % names.length] });
            // every fifth one leaves again, to show the Left chip
            if (index > 0 && index % 5 === 4) {
                this.removeParticipant(`demo-${index}`);
            }
        }, settings.everyMs || 3000);
    }
    stopAutoJoin() {
        if (this.autoJoinTimer) {
            clearInterval(this.autoJoinTimer);
            this.autoJoinTimer = null;
        }
    }
    /** a frame to this connection's listeners; a mirror source also posts it to the follower tabs */
    send(frame) {
        if (this.isParticipant && this.state !== 'open') {
            // the room runs while the learner is out; they catch up from SESSION_STATE on the next connect
            return;
        }
        this.eventsSubject.next(frame);
        if (this.options.mirror && !this.isFollower) {
            this.postMirror({ kind: 'li-fake-frame', frame });
        }
    }
    /** the mirror's BroadcastChannel; nothing without a mirror or without BroadcastChannel */
    openMirror() {
        const mirror = this.options.mirror;
        if (!mirror || this.mirrorChannel) {
            return;
        }
        const Channel = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null;
        if (!Channel || !mirror.channel) {
            return;
        }
        try {
            const channel = new Channel(mirror.channel);
            channel.onmessage = event => this.onMirrorMessage(event && event.data);
            this.mirrorChannel = channel;
        }
        catch {
            this.mirrorChannel = null;
        }
    }
    closeMirror() {
        // the source tab is going: its followers pause, as a server does when the coordinator drops
        if (this.mirrorChannel && !this.isFollower && this.passCount > 0) {
            this.postMirror({ kind: 'li-fake-frame', frame: { event: 'COORDINATOR_AWAY', roomId: this.roomId, ts: Date.now(), data: {} } });
        }
        const channel = this.mirrorChannel;
        this.mirrorChannel = null;
        if (channel) {
            channel.onmessage = null;
            try {
                channel.close();
            }
            catch {
                // already closed
            }
        }
    }
    postMirror(message) {
        if (this.mirrorChannel) {
            try {
                this.mirrorChannel.postMessage(message);
            }
            catch {
                // the other tab misses this one; a reconnect brings SESSION_STATE
            }
        }
    }
    /** source: a follower's hello gets the room as it is now; follower: the source's frames are played */
    onMirrorMessage(message) {
        if (!message || typeof message !== 'object') {
            return;
        }
        if (!this.isFollower) {
            if (message.kind === 'li-fake-hello' && this.passCount > 0) {
                this.postMirror({ kind: 'li-fake-frame', frame: this.sessionState() });
            }
            return;
        }
        if (message.kind === 'li-fake-frame' && message.frame && typeof message.frame.event === 'string' && this.state === 'open') {
            const frame = message.frame;
            this.deliver(() => {
                if (this.state === 'open') {
                    this.eventsSubject.next(frame);
                }
            });
        }
    }
    deliver(run) {
        if (this.options.latencyMs && this.options.latencyMs > 0) {
            this.later(run, this.options.latencyMs);
        }
        else {
            run();
        }
    }
    later(run, ms) {
        const timer = setTimeout(() => {
            this.timers.delete(timer);
            run();
        }, ms);
        this.timers.add(timer);
    }
    stopTimers() {
        this.stopAutoJoin();
        this.stopAnswering();
        this.clearExpiry();
        this.timers.forEach(timer => clearTimeout(timer));
        this.timers.clear();
    }
    rejectHeld(code) {
        this.held.forEach(pending => pending.reject(new RtsRequestError(code)));
        this.held.clear();
    }
    nextRequestId() {
        this.seq += 1;
        return `${this.role === 'PARTICIPANT' ? 'u' : 'pc'}-${this.seq}`;
    }
}

/*
 * Public API Surface of @sunbird-cb/live-interaction: the Live Interaction run time (PC lobby / deck / stage,
 * learner player) over the RTS socket
 */

/**
 * Generated bundle index. Do not edit.
 */

export { FakeRtsConnection, LIVE_INTERACTION_PLAY_CONFIG, LI_ICONS, LI_ICON_NAMESPACE, LI_JOIN_CODE_LENGTH, LI_LEARNER_HOST, LI_MAX_CHARS_LIMIT, LI_MAX_WORDS, LI_PIP_ENDED_MS, LI_PIP_KEY_STEP, LI_PIP_POSITION_KEY, LI_PLAY_DEFAULT_CONFIG, LI_PLAY_DEFAULT_ENDING_SOON_SEC, LI_PLAY_DEFAULT_FEATURES, LI_PLAY_DEFAULT_HEARTBEAT_MS, LI_PLAY_DEFAULT_LABELS, LI_PLAY_DEFAULT_RECONNECT, LI_PLAY_DEFAULT_REQUEST_TIMEOUT_MS, LI_PLAY_DEFAULT_STATUS_POLL_MS, LI_PLAY_DEFAULT_TIMER, LI_PLAY_HOST, LI_PLAY_INITIAL_STATE, LI_REPORT_DOWNLOAD_BODY_PATH, LI_REPORT_DOWNLOAD_TYPES, LI_REPORT_RESPONDENTS_BODY_PATH, LI_REPORT_SUMMARY_BODY_PATH, LI_RTS_CONNECTION_FACTORY, LI_RUN_MEMORY, LI_STAGE_MAX_TEXT_ANSWERS, LI_STATUS_PILL_TEXT, LI_TELEMETRY_ACTIONS, LI_TELEMETRY_MODULE, LI_TELEMETRY_OBJECT_TYPE, LI_VALIDATE_BODY_PATH, LI_WORD_COLOURS, LiAnswerInputComponent, LiBannerComponent, LiClock, LiConfirmDialogComponent, LiCoordinatorComponent, LiCountUpDirective, LiCountdownComponent, LiCurrentUser, LiIcons, LiLearnerSession, LiLeaveDialogComponent, LiLiveResultsCardComponent, LiOptionBarsComponent, LiParticipantComponent, LiPersonRowComponent, LiPipCardComponent, LiPipComponent, LiPlayHeaderComponent, LiQrPanelComponent, LiQuestionCardComponent, LiQuestionListComponent, LiReportDownloadComponent, LiReportQuestionComponent, LiReportsComponent, LiResultsComponent, LiRunMemory, LiStageChannel, LiStageComponent, LiStatusPillComponent, LiTelemetry, LiTextAnswersComponent, LiTimerControlComponent, LiWordCloudComponent, LiveInteractionPlayModule, RTS_CLOSE_ABNORMAL, RTS_CLOSE_FULL, RTS_CLOSE_GOING_AWAY, RTS_CLOSE_NORMAL, RTS_CLOSE_UNAUTHORIZED, RTS_ERROR_CLOSED, RTS_ERROR_NOT_CONNECTED, RTS_ERROR_TIMEOUT, RTS_STOP_CLOSE_CODES, RtsRequestError, RtsSessionStore, RtsSocketConnection, isRtsErrorFrame, liAnswerValid, liAskToLeave, liAssignWordColours, liBarRows, liCanAnswer, liCardMeta, liContextFromValidatePath, liCorrectIds, liElapsedAgo, liEmptyCardState, liFormQuestionId, liFormatCountdown, liFormatElapsed, liHasAnswered, liIconSvg, liInitials, liIsNotEnrolled, liJoinErrorCode, liJoinRefusal, liJoinResultFrom, liLearnerScreen, liLiveCardState, liLiveCardValues, liMaxWords, liMotionAllowed, liOptionCounts, liOptionImageAlt, liOptionsFrom, liPercent, liPersonFrom, liPipView, liPlainText, liPlayQuestionFrom, liPlayQuestionFromPush, liPlayReducer, liPlayUserFrom, liPushFrom, liPushIndex, liPushQuestionBody, liQueryLearnerHost, liQuerySocketUrl, liQuestionId, liQuestionIndexFromId, liQuestionTarget, liQuestionTypeLabel, liReadPipPosition, liReportDownloadBody, liReportErrorCode, liReportErrorMessage, liReportErrorWithBody, liReportFileName, liReportFromSummary, liReportPercentCorrect, liReportRefusal, liReportRespondentsBody, liReportSummaryBody, liReportTotal, liReportTypeLine, liReportsView, liRespondentsFrom, liResultsFrom, liRoomKey, liRunStatusFromJoin, liRunStatusFromRefusal, liSafeImageUrl, liSameContext, liSaveBlob, liSocketConnectionFactory, liSocketUrl, liSocketUrlWithPass, liStageChannelName, liSubmissionResult, liSubmitAnswerBody, liTabAction, liTextAnswerFrom, liTextAnswerItems, liToMillis, liValidateAction, liValidateBody, liValidateErrorMessage, liValidatePath, liValidateRequestBody, liWordCloudLayout, liWordColour, resolveLiPlayConfig, resolveLiPlayLabels, rtsFrameError };
//# sourceMappingURL=sunbird-cb-live-interaction.mjs.map
