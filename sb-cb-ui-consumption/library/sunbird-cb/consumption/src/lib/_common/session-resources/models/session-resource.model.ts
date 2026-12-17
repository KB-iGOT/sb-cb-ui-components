// Session Resources models (spec §6). A session holds up to 3 resources, any mix of the enabled types.

/** attachment (pdf, doc) and url are the Program Coordinator's batch types (PC spec §7.1) */
export type SessionResourceTypeKey = 'html' | 'liveInteraction' | 'pdf' | 'mp3' | 'mp4' | 'attachment' | 'url'

/** One resource on a session, as it is stored on the session (`sessionResources`) */
export interface SessionResource {
  /** content do_ id for file types; the question group id for Live Interaction */
  identifier: string
  /** Resource Title */
  name: string
  type: SessionResourceTypeKey
  /** file types: e.g. application/vnd.ekstep.html */
  mimeType?: string
  /** file types: the file's URL; url type: the link */
  artifactUrl?: string
  /** Live Interaction: the question group id */
  groupId?: string
  /**
   * Live Interaction attached as it is from another session (Use Interaction): the session that owns the form.
   * The form is read and updated with it. Not set for a form made in this session.
   */
  sourceSessionId?: string
  /**
   * Live Interaction attached as it is: the program that owns the form (with sourceSessionId). Not set for a form
   * made in this session.
   */
  sourceProgramId?: string
  /** 1..3, the table's Sr. No. */
  order: number
  /** shown and opened, but not edited or deleted, e.g. the legacy single `sessionContent` file */
  readonly?: boolean
  /** who added it, e.g. 'Content Creator'; the table shows an Added by column when any row has it */
  addedBy?: string
}

/** One entry of the Resource Type dropdown */
export interface SessionResourceTypeConfig {
  key: SessionResourceTypeKey
  /** dropdown and table Type column */
  label: string
  editor: 'file' | 'liveInteraction' | 'link'
  /** file types: accepted extensions, lower case with the dot */
  extensions?: string[]
  /** file types: the mimeType of the content created for the file */
  mimeType?: string
  /** file types */
  maxFileSizeBytes?: number
}

/** What the file editor hands the host to create or change a file resource */
export interface FileResourceInput {
  sessionId: string
  type: SessionResourceTypeConfig
  title: string
  /** null when only the title changed */
  file: File | null
}

/** What the link editor hands the container to add or change a url resource */
export interface LinkResourceInput {
  title: string
  url: string
}
