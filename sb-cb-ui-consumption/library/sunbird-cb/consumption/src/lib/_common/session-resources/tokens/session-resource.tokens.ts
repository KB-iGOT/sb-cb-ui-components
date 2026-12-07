import { InjectionToken } from '@angular/core'
import { FileResourceInput, SessionResource, SessionResourceTypeKey } from '../models/session-resource.model'

/** Optional. Defaults: 3 resources, HTML and Live Interaction. */
export interface SessionResourceConfig {
  /** Infinity for no cap */
  maxResources?: number
  /** the Resource Type dropdown, in this order */
  enabledTypes?: SessionResourceTypeKey[]
  /** the host's wording for a type, in the dropdown and the table's Type column, e.g. 'Video (mp4)' */
  labels?: Partial<Record<SessionResourceTypeKey, string>>
  /** px height of the section's text inputs and full-width dropdowns; 32 (compact) when not set */
  controlHeight?: number
}

export const SESSION_RESOURCE_CONFIG = new InjectionToken<SessionResourceConfig>('SESSION_RESOURCE_CONFIG')

/**
 * What a host does for the Resources section, so the library never imports portal services (spec §5.3).
 * The creator stores resources on the Offline Session content; the Program Coordinator on the batch session.
 */
export abstract class SessionResourceDataSource {
  /**
   * Creates the content for a new file resource and uploads its file, or for an existing one changes its title
   * and, when input.file is set, replaces its file. Resolves to the resource; rejects when any step fails.
   */
  abstract saveFileResource(input: FileResourceInput, existing: SessionResource | null): Promise<SessionResource>

  /** Stores the session's whole resource list, after every add, change or delete. Rejects when it fails. */
  abstract saveResources(sessionId: string, resources: SessionResource[]): Promise<void>

  /**
   * Optional. Called when the user deletes a resource, before the list without it is stored, for what goes
   * with it, e.g. deleting a Live Interaction form. Rejects to keep the resource; the list is then not stored.
   */
  removeResource?(sessionId: string, resource: SessionResource): Promise<void>

  /**
   * Optional. True when removeResource deletes something for good with the row, e.g. a Live Interaction form made in
   * this session. Picks the delete prompt: "deleted permanently" when true, "removed from this session" when false.
   * Not given: nothing is deleted for good.
   */
  deletesPermanently?(sessionId: string, resource: SessionResource): boolean
}

/** The host's data source; <sb-uic-session-resources [dataSource]> takes precedence when both are given */
export const SESSION_RESOURCE_DATA_SOURCE = new InjectionToken<SessionResourceDataSource>('SESSION_RESOURCE_DATA_SOURCE')
