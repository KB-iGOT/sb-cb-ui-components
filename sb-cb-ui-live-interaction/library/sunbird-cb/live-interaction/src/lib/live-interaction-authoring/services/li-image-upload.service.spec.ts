import { LiImageUploadService, toPortalContentUrl } from './li-image-upload.service'

describe('LiImageUploadService', () => {
  const helper = { uploadFile: jest.fn(() => Promise.resolve('https://cdn/a.png')) }
  const configSvc = { userProfile: { userId: 'u1', userName: 'Creator' } }
  const service = new LiImageUploadService(helper as any, configSvc as any, { cbpPortal: 'https://portal/' })

  it('takes PNG and JPG only', () => {
    expect(service.check(new File(['x'], 'a.png', { type: 'image/png' }))).toBe('')
    expect(service.check(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBe('')
    expect(service.check(new File(['x'], 'a.gif', { type: 'image/gif' }))).toContain('Only PNG and JPG')
  })

  it('uploads as an image Asset of the user and returns its URL', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await expect(service.upload(file)).resolves.toBe('https://cdn/a.png')
    const [sent, config] = (helper.uploadFile.mock.calls[0] as any[])
    expect(sent).toBe(file)
    expect(config.artifactUrl).toBe('https://portal/assets/public')
    expect(config.fileRequestData.request.content).toEqual(expect.objectContaining({
      contentType: 'Asset', primaryCategory: 'Asset', mimeType: 'image/png', mediaType: 'image', createdBy: 'u1',
    }))
  })

  it('points a URL the helper left on storage at the portal\'s content host', async () => {
    const env = { cbpPortal: 'http://localhost:3000/', azureHost: 'https://portal.dev.karmayogibharat.net/', azureBucket: 'content-store' }
    const local = new LiImageUploadService(helper as any, configSvc as any, env)
    helper.uploadFile.mockReturnValueOnce(Promise.resolve('https://storage.googleapis.com/igot/content/do_1/artifact/a.png'))
    await expect(local.upload(new File(['x'], 'a.png', { type: 'image/png' })))
      .resolves.toBe('https://portal.dev.karmayogibharat.net/content-store/content/do_1/artifact/a.png')
  })

  it('leaves other URLs, or any URL without an azureHost, as they are', () => {
    const env = { azureHost: 'https://portal.dev.karmayogibharat.net/', azureBucket: 'content-store' }
    expect(toPortalContentUrl('https://cbp.dev.karmayogibharat.net/assets/public/content/a.png', env))
      .toBe('https://cbp.dev.karmayogibharat.net/assets/public/content/a.png')
    const stored = 'https://storage.googleapis.com/igot/content/a.png'
    expect(toPortalContentUrl(stored, null)).toBe(stored)
    expect(toPortalContentUrl('', env)).toBe('')
  })

  it('fails when no URL comes back', async () => {
    helper.uploadFile.mockReturnValueOnce(Promise.resolve(''))
    await expect(service.upload(new File(['x'], 'a.png', { type: 'image/png' }))).rejects.toThrow('Image upload failed')
  })
})
