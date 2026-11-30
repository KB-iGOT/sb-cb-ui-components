import { Inject, Injectable, Optional } from '@angular/core'
import { ConfigurationsService } from '@sunbird-cb/utils-v2'
import { UploadHelperService } from '../../assessments/ckeditor/plugins/upload-helper'

/** Images an option can carry; the upload helper sets the content type for these two */
export const LI_IMAGE_TYPES = ['image/png', 'image/jpeg']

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
    return url
  }
}
