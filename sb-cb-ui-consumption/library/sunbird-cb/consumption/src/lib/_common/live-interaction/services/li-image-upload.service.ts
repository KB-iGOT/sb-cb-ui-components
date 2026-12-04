import { Inject, Injectable, Optional } from '@angular/core'
import { ConfigurationsService } from '@sunbird-cb/utils-v2'
import { UploadHelperService } from '../../assessments/ckeditor/plugins/upload-helper'

/** Images an option can carry; the upload helper sets the content type for these two */
export const LI_IMAGE_TYPES = ['image/png', 'image/jpeg']

const STORAGE_HOST = 'https://storage.googleapis.com/'

/**
 * A storage URL (https://storage.googleapis.com/<bucket>/content/…) as the portal serves it:
 * <azureHost>/<azureBucket>/content/…, the rule the portals' own uploads follow (generateUrl). Any other URL,
 * or one with no azureHost to point at, is returned as it is.
 */
export function toPortalContentUrl(url: string, environment: { azureHost?: string, azureBucket?: string } | null): string {
  if (!url || !url.startsWith(STORAGE_HOST) || !environment || !environment.azureHost) {
    return url
  }
  const newChunk = environment.azureHost.split('/')
  return url.split('/').map((part, i) => i === 2 ? newChunk[i] : i === 3 ? environment.azureBucket || part : part).join('/')
}

/**
 * Uploads an option's image as an Asset, as assessment question images are uploaded, and gives back its URL.
 * Needs the host's 'environment' (cbpPortal), which the portals already provide for assessments.
 */
@Injectable({
  providedIn: 'root',
})
export class LiImageUploadService {

  constructor(
    private uploadHelper: UploadHelperService,
    private configSvc: ConfigurationsService,
    @Optional() @Inject('environment') private environment: any,
  ) { }

  /** Why the file cannot be used, or '' */
  check(file: File): string {
    return LI_IMAGE_TYPES.includes(file.type) ? '' : 'Only PNG and JPG images are supported'
  }

  async upload(file: File): Promise<string> {
    const cbpPortal = (this.environment && this.environment.cbpPortal) || ''
    const baseUrl = typeof location !== 'undefined' && location.hostname === 'localhost' ? 'http://localhost:3000/' : cbpPortal
    const profile: any = this.configSvc.userProfile || {}
    const url = await this.uploadHelper.uploadFile(file, {
      contentCreateUrl: `${baseUrl}apis/proxies/v8/action/content/v3/create`,
      fileUploadUrl: `${baseUrl}apis/proxies/v8/upload/action/content/v3/upload/`,
      artifactUrl: `${cbpPortal}assets/public`,
      fileRequestData: {
        request: {
          content: {
            contentType: 'Asset',
            createdBy: profile.userId,
            creator: profile.userName,
            mimeType: file.type,
            mediaType: 'image',
            language: ['English'],
            license: 'CC BY 4.0',
            primaryCategory: 'Asset',
          },
        },
      },
    })
    if (!url) {
      throw new Error('Image upload failed')
    }
    // the helper maps the URL for deployed hosts only; one it leaves on storage is not shown, so point it at the portal
    return toPortalContentUrl(url, this.environment)
  }
}
