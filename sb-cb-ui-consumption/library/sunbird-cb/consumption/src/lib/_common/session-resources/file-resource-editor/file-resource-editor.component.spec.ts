import { sessionResourceType } from '../config/session-resource-types'
import { FileDropZoneComponent } from '../file-drop-zone/file-drop-zone.component'
import { SessionResource } from '../models/session-resource.model'
import { FileResourceEditorComponent } from './file-resource-editor.component'

describe('FileResourceEditorComponent', () => {
  let component: FileResourceEditorComponent
  let dataSource: { saveFileResource: jest.Mock, saveResources: jest.Mock }
  const html = sessionResourceType('html')!
  const file = () => new File(['<p>hi</p>'], 'agenda.html', { type: 'text/html' })
  const saved: SessionResource = { identifier: 'do_html', name: 'Agenda', type: 'html', artifactUrl: 'https://x/do_html/agenda%20v1.html', order: 1 }

  function create(resource: SessionResource | null = null) {
    dataSource = { saveFileResource: jest.fn(() => Promise.resolve({ ...saved })), saveResources: jest.fn() }
    component = new FileResourceEditorComponent()
    component.sessionId = 'do_session'
    component.type = html
    component.dataSource = dataSource as any
    component.resource = resource
    component.ngOnChanges({ resource: {} as any })
  }

  it('needs a title and a file to add', () => {
    create()
    expect(component.canSubmit).toBe(false)
    component.title = 'Agenda'
    expect(component.canSubmit).toBe(false)
    component.onFile(file())
    expect(component.canSubmit).toBe(true)
    component.title = '  '
    expect(component.canSubmit).toBe(false)
  })

  it('checks the title against the portal pattern', () => {
    create()
    component.titlePattern = /^[a-zA-Z ]*$/
    component.title = 'Agenda #1'
    expect(component.titleError).toContain('characters are supported')
  })

  it('creates the resource through the host, emits it and resets', async () => {
    create()
    const events: SessionResource[] = []
    component.saved.subscribe((resource: SessionResource) => events.push(resource))
    const picked = file()
    component.title = ' Agenda '
    component.onFile(picked)

    await component.submit()

    expect(dataSource.saveFileResource).toHaveBeenCalledWith({ sessionId: 'do_session', type: html, title: 'Agenda', file: picked }, null)
    expect(events).toEqual([saved])
    expect(component.title).toBe('')
    expect(component.file).toBeNull()
  })

  it('shows an error and keeps the draft when saving fails', async () => {
    create()
    dataSource.saveFileResource.mockReturnValue(Promise.reject(new Error('x')))
    component.title = 'Agenda'
    component.onFile(file())

    await component.submit()

    expect(component.saveError).toContain('Couldn\'t upload')
    expect(component.file).not.toBeNull()
    expect(component.saving).toBe(false)
  })

  it('edits a saved resource: rename alone, or replace its file', async () => {
    create(saved)
    expect(component.isEdit).toBe(true)
    expect(component.savedFileName).toBe('agenda v1.html')
    expect(component.canSubmit).toBe(false)

    component.title = 'Day 1 agenda'
    expect(component.canSubmit).toBe(true)
    await component.submit()
    expect(dataSource.saveFileResource).toHaveBeenCalledWith(expect.objectContaining({ title: 'Day 1 agenda', file: null }), saved)

    create(saved)
    component.removeFile()
    expect(component.canSubmit).toBe(false)
    component.onFile(file())
    expect(component.canSubmit).toBe(true)
  })

  it('takes the host title lengths and pattern message', () => {
    create()
    component.titleMinLength = 10
    component.titleMaxLength = 100
    component.titlePattern = /^[^<>]*$/
    component.titlePatternError = 'HTML or Js is not allowed'
    component.title = 'Short'
    expect(component.titleError).toBe('Use at least 10 characters')
    component.title = 'x'.repeat(101)
    expect(component.titleError).toBe('Use at most 100 characters')
    component.title = '<b>Long enough title</b>'
    expect(component.titleError).toBe('HTML or Js is not allowed')
    component.title = 'Long enough title'
    expect(component.titleError).toBe('')
  })

  it('Delete drops the draft and tells the container', () => {
    create()
    let cancelled = 0
    component.cancelled.subscribe(() => cancelled++)
    component.title = 'Agenda'
    component.discard()
    expect(component.title).toBe('')
    expect(cancelled).toBe(1)
  })
})

describe('FileDropZoneComponent', () => {
  const zone = new FileDropZoneComponent()
  zone.extensions = ['.html']
  zone.maxFileSizeBytes = 10
  zone.typeLabel = 'HTML'

  it('accepts a file of the type and size', () => {
    expect(zone.check(new File(['<p>hi</p>'], 'A.HTML'))).toBe('')
  })

  it('refuses other types, files too large and empty files', () => {
    expect(zone.check(new File(['x'], 'a.pdf'))).toBe('Only HTML files are supported')
    expect(zone.check(new File(['x'.repeat(11)], 'a.html'))).toBe('The file is larger than 1 KB')
    expect(zone.check(new File([], 'a.html'))).toBe('The file is empty')
  })
})
