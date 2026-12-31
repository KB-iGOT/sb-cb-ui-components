import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { LiFormBuilderComponent, LiImageUploadService, LiResourceComponent, LiveInteractionService } from '@sunbird-cb/live-interaction'
import { FileResourceEditorComponent } from './file-resource-editor/file-resource-editor.component'
import { LinkResourceEditorComponent } from './link-resource-editor/link-resource-editor.component'
import { SessionResourcesComponent } from './session-resources.component'
import { SessionResourcesModule } from './session-resources.module'
import { SESSION_RESOURCE_CONFIG } from './tokens/session-resource.tokens'

// the Program Coordinator's title lengths and discard label reach every editor the section renders
describe('SessionResourcesComponent rendered', () => {
  let fixture: ComponentFixture<SessionResourcesComponent>
  let component: SessionResourcesComponent

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SessionResourcesModule, NoopAnimationsModule],
      providers: [
        { provide: SESSION_RESOURCE_CONFIG, useValue: { enabledTypes: ['attachment', 'liveInteraction', 'url'], maxResources: Infinity } },
        { provide: LiveInteractionService, useValue: { createGroup: jest.fn(), updateGroup: jest.fn(), searchGroups: jest.fn() } },
        { provide: LiImageUploadService, useValue: { check: () => '', upload: jest.fn() } },
      ],
    })
    fixture = TestBed.createComponent(SessionResourcesComponent)
    component = fixture.componentInstance
    component.programId = 'do_program'
    component.sessionId = 'do_session'
    component.titleMinLength = 10
    component.titleMaxLength = 100
    component.discardLabel = 'Clear'
    component.dataSource = { saveFileResource: jest.fn(), saveResources: jest.fn() } as any
    fixture.detectChanges()
  })

  function child<T>(type: new (...args: any[]) => T): T {
    const debug = fixture.debugElement.query(By.directive(type))
    expect(debug).toBeTruthy()
    return debug.componentInstance as T
  }

  function buttonLabels(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .map(button => (button.textContent || '').trim())
  }

  it('hands them to the file editor', () => {
    component.onType('attachment')
    fixture.detectChanges()
    const editor = child(FileResourceEditorComponent)
    expect([editor.titleMinLength, editor.titleMaxLength, editor.discardLabel]).toEqual([10, 100, 'Clear'])
    expect(buttonLabels()).toContain('Clear')
  })

  it('hands them to the link editor', () => {
    component.onType('url')
    fixture.detectChanges()
    const editor = child(LinkResourceEditorComponent)
    expect([editor.titleMinLength, editor.titleMaxLength, editor.discardLabel]).toEqual([10, 100, 'Clear'])
  })

  it.each(['attachment', 'url'] as const)('shows the short-title error while typing and keeps Add disabled (%s)', type => {
    component.titleMinLength = 5
    component.onType(type)
    fixture.detectChanges()
    if (type === 'attachment') {
      child(FileResourceEditorComponent).file = new File(['x'], 'notes.pdf', { type: 'application/pdf' })
    } else {
      child(LinkResourceEditorComponent).url = 'https://a.example'
    }
    const input = fixture.nativeElement.querySelector('input[id^="sr-"][id*="title"]') as HTMLInputElement
    const enter = (value: string) => {
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const add = () => fixture.nativeElement.querySelector('.li-btn-primary') as HTMLButtonElement
    enter('Note')
    expect(fixture.nativeElement.textContent).toContain('Use at least 5 characters')
    expect(add().disabled).toBe(true)
    enter('Notes')
    expect(fixture.nativeElement.textContent).not.toContain('Use at least')
    expect(add().disabled).toBe(false)
  })

  it('hands them through the Live Interaction editor to the form builder', () => {
    component.onType('liveInteraction')
    fixture.detectChanges()
    const resource = child(LiResourceComponent)
    expect([resource.titleMinLength, resource.titleMaxLength, resource.discardLabel]).toEqual([10, 100, 'Clear'])

    resource.createNew()
    fixture.detectChanges()
    const builder = child(LiFormBuilderComponent)
    expect([builder.titleMinLength, builder.titleMaxLength, builder.discardLabel]).toEqual([10, 100, 'Clear'])
    expect(buttonLabels()).toContain('Clear')
  })

  it('hands the Live Interaction title pattern and its message through the Live Interaction editor to the form builder', () => {
    const pattern = /^[^<>]*$/
    component.liveInteractionTitlePattern = pattern
    component.liveInteractionTitlePatternError = 'HTML or Js is not allowed'
    component.onType('liveInteraction')
    fixture.detectChanges()
    const resource = child(LiResourceComponent)
    expect([resource.titlePattern, resource.titlePatternError]).toEqual([pattern, 'HTML or Js is not allowed'])

    resource.createNew()
    fixture.detectChanges()
    const builder = child(LiFormBuilderComponent)
    expect([builder.titlePattern, builder.titlePatternError]).toEqual([pattern, 'HTML or Js is not allowed'])
  })

  it('keeps the file title pattern off the form builder, as on the creator screen', () => {
    component.titlePattern = /^[a-z ]*$/
    component.titlePatternError = 'Only letters'
    component.onType('liveInteraction')
    fixture.detectChanges()
    child(LiResourceComponent).createNew()
    fixture.detectChanges()
    const builder = child(LiFormBuilderComponent)
    expect([builder.titlePattern, builder.titlePatternError]).toEqual([null, null])
  })
})
