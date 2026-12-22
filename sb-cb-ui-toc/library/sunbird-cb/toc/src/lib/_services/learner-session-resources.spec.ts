import {
  findLearnerSessionResource,
  formatResourceDuration,
  formatSessionClock,
  hostOf,
  isSessionOnDay,
  isYoutubeUrl,
  learnerSessionResources,
  LEGACY_SESSION_CONTENT_TITLE,
  youtubeEmbedUrl,
} from './learner-session-resources'

const CS = 'https://portal.qa.karmayogibharat.net/content-store/content/do_1/artifact'

describe('learnerSessionResources', () => {
  describe('order (spec §4 / I/O matrix "Merge")', () => {
    it('merges creator, legacy sessionContent, PC resources and handouts in that order', () => {
      const content = {
        sessionResources: [
          { identifier: 'do_li', name: 'Quick poll', type: 'liveInteraction', groupId: 'do_li', order: 2 },
          { identifier: 'do_html', name: 'Intro page', type: 'html', artifactUrl: `${CS}/intro.html`, order: 1 },
        ],
      }
      const session = {
        sessionContent: `${CS}/intro.html`,
        resources: [
          { resourceType: 'Resource Video(MP4)', resourceTitle: 'Talk', resourceLink: `${CS}/talk.mp4` },
          { resourceType: 'URL', resourceTitle: 'Clip', resourceLink: 'https://www.youtube.com/watch?v=abcdefghijk' },
          { resourceType: 'Attachment(PDF,DOC)', resourceTitle: 'Notes', resourceLink: `${CS}/notes.docx` },
        ],
        sessionHandouts: [{ title: 'Handout', url: `${CS}/handout.pdf`, mimeType: 'application/pdf' }],
      }
      const list = learnerSessionResources(session, content)
      expect(list.map(r => r.kind)).toEqual(['html', 'liveInteraction', 'video', 'youtube', 'document', 'pdf'])
      expect(list.map(r => r.title)).toEqual(['Intro page', 'Quick poll', 'Talk', 'Clip', 'Notes', 'Handout'])
      expect(list.map(r => r.source)).toEqual(['creator', 'creator', 'coordinator', 'coordinator', 'coordinator', 'legacy'])
    })

    it('appends attachLinks after sessionHandouts', () => {
      const list = learnerSessionResources({
        attachLinks: [{ title: 'Site', url: 'https://example.org/a' }],
        sessionHandouts: [{ title: 'Doc', url: `${CS}/a.pptx` }],
      }, null)
      expect(list.map(r => [r.kind, r.title])).toEqual([['document', 'Doc'], ['link', 'Site']])
    })

    it('keeps creator resources without an order in array order after ordered ones', () => {
      const list = learnerSessionResources(null, {
        sessionResources: [
          { identifier: 'a', name: 'A', type: 'pdf', artifactUrl: `${CS}/a.pdf` },
          { identifier: 'b', name: 'B', type: 'pdf', artifactUrl: `${CS}/b.pdf`, order: 1 },
        ],
      })
      expect(list.map(r => r.title)).toEqual(['B', 'A'])
    })

    it('returns an empty list when nothing is stored', () => {
      expect(learnerSessionResources(undefined, undefined)).toEqual([])
      expect(learnerSessionResources({}, {})).toEqual([])
      expect(learnerSessionResources({ resources: 'bad' }, { sessionResources: {} })).toEqual([])
    })
  })

  describe('legacy sessionContent', () => {
    it('is shown when no creator resource has its link', () => {
      const list = learnerSessionResources({ sessionContent: `${CS}/old.html` }, { sessionResources: [] })
      expect(list).toEqual([
        expect.objectContaining({ kind: 'html', title: LEGACY_SESSION_CONTENT_TITLE, url: `${CS}/old.html`, source: 'legacy' }),
      ])
    })

    it('is dropped when a creator resource has the same link', () => {
      const list = learnerSessionResources(
        { sessionContent: `${CS}/same.html` },
        { sessionResources: [{ identifier: 'x', name: 'X', type: 'html', artifactUrl: `${CS}/same.html` }] },
      )
      expect(list.length).toBe(1)
      expect(list[0].source).toBe('creator')
    })

    it('reads the content sessionContent too, once', () => {
      const list = learnerSessionResources({ sessionContent: `${CS}/s.html` }, { sessionContent: `${CS}/s.html` })
      expect(list.length).toBe(1)
    })
  })

  describe('kind mapping (spec §4 table)', () => {
    const creator = (type: string, url = '', extra: any = {}) =>
      learnerSessionResources(null, { sessionResources: [{ identifier: 'c', name: 'C', type, artifactUrl: url, ...extra }] })[0]
    const pc = (resourceType: string, resourceLink = '', extra: any = {}) =>
      learnerSessionResources({ resources: [{ resourceType, resourceTitle: 'P', resourceLink, ...extra }] }, null)[0]

    it('creator mp4 / PC Resource Video(MP4) → video', () => {
      expect(creator('mp4', `${CS}/v.mp4`).kind).toBe('video')
      expect(pc('Resource Video(MP4)', `${CS}/v.mp4`).kind).toBe('video')
    })

    it('creator mp3 / PC Resource Audio(MP3) → audio', () => {
      expect(creator('mp3', `${CS}/a.mp3`).kind).toBe('audio')
      expect(pc('Resource Audio(MP3)', `${CS}/a.mp3`).kind).toBe('audio')
    })

    it('creator pdf and PC attachment ending in .pdf → pdf', () => {
      expect(creator('pdf', `${CS}/f.pdf`).kind).toBe('pdf')
      expect(pc('Attachment(PDF,DOC)', `${CS}/f.PDF?x=1`).kind).toBe('pdf')
    })

    it('creator attachment, PC attachment and handouts: pdf by extension, else document', () => {
      expect(creator('attachment', `${CS}/f.pdf`).kind).toBe('pdf')
      expect(creator('attachment', `${CS}/f.doc`).kind).toBe('document')
      expect(pc('Attachment(PDF,DOC)', `${CS}/f.xlsx`).kind).toBe('document')
      const handouts = learnerSessionResources({
        sessionHandouts: [{ title: 'a', url: `${CS}/a.pdf` }, { title: 'b', url: `${CS}/b.ppt` }],
      }, null)
      expect(handouts.map(r => r.kind)).toEqual(['pdf', 'document'])
    })

    it('an attachment or handout that is an mp4 / mp3 file plays as video / audio', () => {
      expect(creator('attachment', `${CS}/talk.mp4`).kind).toBe('video')
      expect(pc('Attachment(PDF,DOC)', `${CS}/pod.MP3?x=1`).kind).toBe('audio')
      const handouts = learnerSessionResources({
        sessionHandouts: [{ title: 'v', url: `${CS}/v.webm` }, { title: 'a', url: `${CS}/a.m4a` }],
      }, null)
      expect(handouts.map(r => r.kind)).toEqual(['video', 'audio'])
    })

    it('creator html / PC Resource HTML / sessionContent → html', () => {
      expect(creator('html', `${CS}/i.html`).kind).toBe('html')
      expect(pc('Resource HTML', `${CS}/i.html`).kind).toBe('html')
      expect(learnerSessionResources({ sessionContent: `${CS}/i.html` }, null)[0].kind).toBe('html')
    })

    it('creator url / PC URL / attachLinks → youtube for youtube links, else link', () => {
      expect(creator('url', 'https://youtu.be/abcdefghijk').kind).toBe('youtube')
      expect(creator('url', 'https://example.org').kind).toBe('link')
      expect(pc('URL', 'https://m.youtube.com/watch?v=abcdefghijk').kind).toBe('youtube')
      expect(pc('URL', 'https://example.org/page').kind).toBe('link')
      expect(learnerSessionResources({ attachLinks: [{ title: 'y', url: 'https://youtube.com/embed/abcdefghijk' }] }, null)[0].kind)
        .toBe('youtube')
    })

    it('creator liveInteraction / PC Live Interaction → liveInteraction with its groupId', () => {
      const c = creator('liveInteraction', '', { identifier: 'g1', groupId: 'g1' })
      expect(c).toEqual(expect.objectContaining({ kind: 'liveInteraction', groupId: 'g1', url: '' }))
      const p = pc('Live Interaction', '', { groupId: 'g2' })
      expect(p).toEqual(expect.objectContaining({ kind: 'liveInteraction', groupId: 'g2', url: '' }))
    })

    it('reads rtsQuestionGroupId first, for creator and PC rows', () => {
      const c = creator('LiveInteraction', '', { identifier: 'do_i1', rtsQuestionGroupId: 'q1' })
      expect(c).toEqual(expect.objectContaining({ kind: 'liveInteraction', groupId: 'q1', url: '' }))
      const p = pc('Live Interaction', '', { rtsQuestionGroupId: 'q2', groupId: 'old' })
      expect(p).toEqual(expect.objectContaining({ kind: 'liveInteraction', groupId: 'q2', url: '' }))
    })

    it('creator Live Interaction stored as { identifier: groupId, type: LiveInteraction } → that group', () => {
      const c = creator('LiveInteraction', '', { identifier: 'do_g3' })
      expect(c).toEqual(expect.objectContaining({ kind: 'liveInteraction', groupId: 'do_g3', key: 'do_g3', url: '' }))
    })

    it('a Live Interaction without a group → unknown', () => {
      expect(pc('Live Interaction', '').kind).toBe('unknown')
      expect(pc('Live Interaction', '', { identifier: 'x' }).kind).toBe('unknown')
      expect(creator('liveInteraction', '', { identifier: '' }).kind).toBe('unknown')
    })

    it('anything else → unknown', () => {
      expect(creator('scorm', `${CS}/x.zip`).kind).toBe('unknown')
      expect(pc('Something New', `${CS}/x`).kind).toBe('unknown')
    })
  })

  describe('keys', () => {
    it('uses identifier, then groupId, then a link hash, then the position', () => {
      const list = learnerSessionResources({
        resources: [
          { resourceType: 'Resource Video(MP4)', resourceTitle: 'a', resourceLink: `${CS}/a.mp4`, identifier: 'do_a' },
          { resourceType: 'Live Interaction', resourceTitle: 'b', resourceLink: '', groupId: 'grp_b' },
          { resourceType: 'URL', resourceTitle: 'c', resourceLink: 'https://example.org/c' },
          { resourceType: 'Live Interaction', resourceTitle: 'd', resourceLink: '' },
        ],
      }, null)
      expect(list[0].key).toBe('do_a')
      expect(list[1].key).toBe('grp_b')
      expect(list[2].key).toMatch(/^link:[0-9a-z]+$/)
      expect(list[3].key).toBe('idx:3')
    })

    it('is stable across calls and unique within a session', () => {
      const session = {
        resources: [{ resourceType: 'URL', resourceTitle: 'x', resourceLink: 'https://example.org/x' }],
        attachLinks: [{ title: 'x again', url: 'https://example.org/x' }],
      }
      const first = learnerSessionResources(session, null).map(r => r.key)
      const second = learnerSessionResources(session, null).map(r => r.key)
      expect(first).toEqual(second)
      expect(new Set(first).size).toBe(2)
      expect(first[1]).toBe(`${first[0]}~2`)
    })

    it('finds a resource by key', () => {
      const list = learnerSessionResources({ resources: [{ resourceType: 'URL', resourceTitle: 'x', resourceLink: 'https://e.org' }] }, null)
      expect(findLearnerSessionResource(list, list[0].key)).toBe(list[0])
      expect(findLearnerSessionResource(list, 'nope')).toBeNull()
      expect(findLearnerSessionResource(list, null)).toBeNull()
    })
  })

  describe('duration', () => {
    it('uses durationSec when present, else duration, else nothing', () => {
      const list = learnerSessionResources(null, {
        sessionResources: [
          { identifier: 'a', name: 'a', type: 'mp4', artifactUrl: `${CS}/a.mp4`, durationSec: 720 },
          { identifier: 'b', name: 'b', type: 'mp4', artifactUrl: `${CS}/b.mp4`, duration: '90' },
          { identifier: 'c', name: 'c', type: 'mp4', artifactUrl: `${CS}/c.mp4` },
        ],
      })
      expect(list.map(r => r.durationSec)).toEqual([720, 90, undefined])
      expect('durationSec' in list[2]).toBe(false)
    })

    it('formats the meta duration', () => {
      expect(formatResourceDuration(720)).toBe('12 min')
      expect(formatResourceDuration(45)).toBe('45 sec')
      expect(formatResourceDuration(3900)).toBe('1 hr 5 min')
      expect(formatResourceDuration(7200)).toBe('2 hr')
      expect(formatResourceDuration(undefined)).toBe('')
      expect(formatResourceDuration(0)).toBe('')
    })
  })

  describe('helpers', () => {
    it('formats session clock times', () => {
      expect(formatSessionClock('10:00')).toBe('10:00 AM')
      expect(formatSessionClock('14:30')).toBe('2:30 PM')
      expect(formatSessionClock('0:15')).toBe('12:15 AM')
      expect(formatSessionClock('12:00')).toBe('12:00 PM')
      expect(formatSessionClock('2:30 pm')).toBe('2:30 PM')
      expect(formatSessionClock('later')).toBe('later')
      expect(formatSessionClock(undefined)).toBe('')
    })

    it('matches a session date to the local day of the clock', () => {
      const evening = new Date(2026, 11, 21, 23, 30).getTime()
      expect(isSessionOnDay('2026-12-21', evening)).toBe(true)
      expect(isSessionOnDay(' 2026-12-21T00:00:00Z ', evening)).toBe(true)
      expect(isSessionOnDay('2026-12-22', evening)).toBe(false)
      expect(isSessionOnDay('2026-12-20', evening)).toBe(false)
      expect(isSessionOnDay('', evening)).toBe(false)
      expect(isSessionOnDay(null, evening)).toBe(false)
      expect(isSessionOnDay('21-12-2026', evening)).toBe(false)
      expect(isSessionOnDay('2026-12-21', NaN)).toBe(false)
    })

    it('builds YouTube embed URLs', () => {
      expect(youtubeEmbedUrl('https://www.youtube.com/watch?v=abcdefghijk&t=3')).toBe('https://www.youtube.com/embed/abcdefghijk')
      expect(youtubeEmbedUrl('https://youtu.be/abcdefghijk?si=x')).toBe('https://www.youtube.com/embed/abcdefghijk')
      expect(youtubeEmbedUrl('https://www.youtube.com/embed/abcdefghijk')).toBe('https://www.youtube.com/embed/abcdefghijk')
      expect(youtubeEmbedUrl('https://www.youtube.com/shorts/abcdefghijk')).toBe('https://www.youtube.com/embed/abcdefghijk')
      expect(youtubeEmbedUrl('https://example.org/watch?v=abcdefghijk')).toBe('')
    })

    it('detects YouTube hosts and reads host names', () => {
      expect(isYoutubeUrl('https://notyoutube.com/x')).toBe(false)
      expect(isYoutubeUrl('https://www.youtube.com/x')).toBe(true)
      expect(hostOf('https://user@Example.ORG:8080/a')).toBe('example.org')
      expect(hostOf('not a url')).toBe('')
    })
  })
})
