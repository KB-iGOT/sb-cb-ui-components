import { TestBed } from '@angular/core/testing'
import { ConfigurationsService } from '@sunbird-cb/utils-v2'
import { LiCurrentUser, liPlayUserFrom } from './li-current-user'

describe('LiCurrentUser', () => {
  function create(configurations: any): LiCurrentUser {
    TestBed.configureTestingModule({
      providers: [LiCurrentUser, { provide: ConfigurationsService, useValue: configurations }],
    })
    return TestBed.inject(LiCurrentUser)
  }

  it('is null without a profile', () => {
    expect(create({ userProfile: null }).get()).toBeNull()
  })

  it('is null without a ConfigurationsService', () => {
    expect(create(null).get()).toBeNull()
  })

  it('is null when the ConfigurationsService cannot be read', () => {
    const configurations = {}
    Object.defineProperty(configurations, 'userProfile', {
      get: () => {
        throw new Error('no profile')
      },
    })
    expect(create(configurations).get()).toBeNull()
  })

  it('gives the user id, "First Last" and the profile image', () => {
    const user = create({
      userProfile: { userId: 'u-1', firstName: 'Anita', lastName: 'Sharma', profileImage: 'https://example.test/a.png' },
    }).get()
    expect(user).toEqual({ userId: 'u-1', name: 'Anita Sharma', avatarUrl: 'https://example.test/a.png' })
  })

  it('reads the profile when asked, so a profile loaded later is seen', () => {
    const configurations: any = { userProfile: null }
    const service = create(configurations)
    expect(service.get()).toBeNull()
    configurations.userProfile = { userId: 'u-1', firstName: 'Anita' }
    expect(service.get()).toEqual({ userId: 'u-1', name: 'Anita' })
  })
})

describe('liPlayUserFrom', () => {
  it('uses the first name alone, or the last name alone, when only one is there', () => {
    expect(liPlayUserFrom({ userId: 'u', firstName: 'Anita' })!.name).toBe('Anita')
    expect(liPlayUserFrom({ userId: 'u', lastName: 'Sharma' })!.name).toBe('Sharma')
  })

  it('falls back to givenName, then userName', () => {
    expect(liPlayUserFrom({ userId: 'u', givenName: 'Anita S', userName: 'anita_s' })!.name).toBe('Anita S')
    expect(liPlayUserFrom({ userId: 'u', firstName: '  ', userName: 'anita_s' })!.name).toBe('anita_s')
  })

  it('has an empty name when the profile has none', () => {
    expect(liPlayUserFrom({ userId: 'u' })).toEqual({ userId: 'u', name: '' })
  })

  it('leaves avatarUrl out without a profile image', () => {
    expect(liPlayUserFrom({ userId: 'u', firstName: 'A', profileImage: '' })).toEqual({ userId: 'u', name: 'A' })
  })

  it('is null for a profile without a userId', () => {
    expect(liPlayUserFrom({ firstName: 'Anita' } as any)).toBeNull()
    expect(liPlayUserFrom({ userId: '', firstName: 'Anita' })).toBeNull()
  })

  it('is null for no profile', () => {
    expect(liPlayUserFrom(null)).toBeNull()
    expect(liPlayUserFrom(undefined)).toBeNull()
  })
})
