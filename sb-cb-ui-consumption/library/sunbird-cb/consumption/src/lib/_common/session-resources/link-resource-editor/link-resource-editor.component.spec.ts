import { SessionResource } from '../models/session-resource.model'
import { LinkResourceEditorComponent } from './link-resource-editor.component'

describe('LinkResourceEditorComponent', () => {
  let component: LinkResourceEditorComponent
  const saved: SessionResource = { identifier: 'url-1', name: 'Reading list', type: 'url', artifactUrl: 'https://a.example', order: 1 }

  function create(resource: SessionResource | null = null) {
    component = new LinkResourceEditorComponent()
    component.resource = resource
    component.ngOnChanges({ resource: {} as any })
  }

  it('needs a title and an http(s) link', () => {
    create()
    expect(component.canSubmit).toBe(false)
    component.title = 'Reading list'
    component.url = 'example.com'
    expect(component.urlError).toContain('valid URL')
    expect(component.canSubmit).toBe(false)
    component.url = 'https://example.com'
    expect(component.canSubmit).toBe(true)
  })

  it('applies the host title rules', () => {
    create()
    component.titleMinLength = 10
    component.url = 'https://example.com'
    component.title = 'Short'
    expect(component.titleError).toBe('Use at least 10 characters')
    expect(component.canSubmit).toBe(false)
  })

  it('emits the trimmed title and link, then resets', () => {
    create()
    const events: any[] = []
    component.saved.subscribe((event: any) => events.push(event))
    component.title = ' Reading list '
    component.url = ' https://example.com '
    component.submit()
    expect(events).toEqual([{ title: 'Reading list', url: 'https://example.com' }])
    expect(component.title).toBe('')
  })

  it('edits a saved link only when something changed', () => {
    create(saved)
    expect(component.isEdit).toBe(true)
    expect(component.url).toBe('https://a.example')
    expect(component.canSubmit).toBe(false)
    component.url = 'https://b.example'
    expect(component.canSubmit).toBe(true)
  })

  it('discards the draft with the host label', () => {
    create()
    component.discardLabel = 'Clear'
    let cancelled = 0
    component.cancelled.subscribe(() => cancelled++)
    component.title = 'Draft'
    component.discard()
    expect(component.title).toBe('')
    expect(cancelled).toBe(1)
  })
})
