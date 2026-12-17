import { enabledSessionResourceTypes, resourceTitleError, sessionResourceType } from './session-resource-types'

describe('session resource types', () => {
  it('keeps the enabled order and applies host labels', () => {
    const types = enabledSessionResourceTypes(['url', 'html', 'url', 'nope' as any], { html: 'Web page' })
    expect(types.map(type => [type.key, type.label])).toEqual([['url', 'URL'], ['html', 'Web page']])
    expect(sessionResourceType('html')!.label).toBe('HTML')
  })

  it('takes .pdf, .doc and .docx as attachments', () => {
    const attachment = sessionResourceType('attachment')!
    expect(attachment.editor).toBe('file')
    expect(attachment.extensions).toEqual(['.pdf', '.doc', '.docx'])
    expect(sessionResourceType('url')!.editor).toBe('link')
  })

  it('checks a title against the rules', () => {
    const rules = { minLength: 1, maxLength: 70 }
    expect(resourceTitleError(' ', rules)).toBe('Resource title is mandatory')
    expect(resourceTitleError('ok', rules)).toBe('')
    expect(resourceTitleError('x'.repeat(71), rules)).toBe('Use at most 70 characters')
  })
})
