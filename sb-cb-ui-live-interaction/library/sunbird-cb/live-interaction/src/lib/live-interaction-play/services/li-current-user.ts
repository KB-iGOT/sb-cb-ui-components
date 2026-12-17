import { Injectable, Injector } from '@angular/core'
import { ConfigurationsService, NsUser } from '@sunbird-cb/utils-v2'

/** The signed-in user, as the run-time screens show them */
export interface LiPlayUser {
  userId: string
  /** first + last name; else givenName; else userName */
  name: string
  /** the profile image, when there is one */
  avatarUrl?: string
}

function trimmed(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** the user from a utils-v2 profile; null without one, or without a userId */
export function liPlayUserFrom(profile: NsUser.IUserProfile | null | undefined): LiPlayUser | null {
  if (!profile || !profile.userId) {
    return null
  }
  const fullName = [trimmed(profile.firstName), trimmed(profile.lastName)].filter(part => !!part).join(' ')
  const user: LiPlayUser = {
    userId: profile.userId,
    name: fullName || trimmed(profile.givenName) || trimmed(profile.userName),
  }
  const avatarUrl = trimmed(profile.profileImage)
  if (avatarUrl) {
    user.avatarUrl = avatarUrl
  }
  return user
}

/**
 * The current user, read from utils-v2's root ConfigurationsService.userProfile. Provided by each container.
 * null when there is no profile (or it has no userId), or no ConfigurationsService to read it from.
 */
@Injectable()
export class LiCurrentUser {
  constructor(private readonly injector: Injector) { }

  get(): LiPlayUser | null {
    try {
      const configurations = this.injector.get(ConfigurationsService, null)
      return liPlayUserFrom(configurations ? configurations.userProfile : null)
    } catch {
      return null
    }
  }
}
