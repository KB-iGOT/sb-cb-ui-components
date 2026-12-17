import { viewerRouteGenerator } from './viewer-route-util'
import { NsContent } from './widget-content.model'

describe('viewerRouteGenerator', () => {
  it('adds the session resource key on top of the usual query params', () => {
    const link = viewerRouteGenerator(
      'do_session', NsContent.EMimeTypes.OFFLINE_SESSION, 'do_program', 'Blended Program', false,
      'Offline Session', 'batch_1', undefined, undefined, undefined, 'link:abc',
    )
    expect(link.url).toBe('/viewer/offline-session/do_session')
    expect(link.queryParams).toEqual(expect.objectContaining({
      primaryCategory: 'Offline Session',
      batchId: 'batch_1',
      resource: 'link:abc',
    }))
  })

  it('leaves resource out when none is given', () => {
    const link = viewerRouteGenerator('do_session', NsContent.EMimeTypes.OFFLINE_SESSION, 'do_program', 'Blended Program', false,
      'Offline Session', 'batch_1')
    expect('resource' in link.queryParams).toBe(false)
  })
})
