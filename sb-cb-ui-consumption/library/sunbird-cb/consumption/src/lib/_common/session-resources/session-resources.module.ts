import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressBarModule } from '@angular/material/progress-bar'
import { MatTooltipModule } from '@angular/material/tooltip'
import { DialogComponentsModule } from '../dialog-components/dialog-components.module'
import { LiveInteractionAuthoringModule } from '@sunbird-cb/live-interaction'
import { FileDropZoneComponent } from './file-drop-zone/file-drop-zone.component'
import { FileResourceEditorComponent } from './file-resource-editor/file-resource-editor.component'
import { LinkResourceEditorComponent } from './link-resource-editor/link-resource-editor.component'
import { ResourceListTableComponent } from './resource-list-table/resource-list-table.component'
import { SessionResourcesComponent } from './session-resources.component'

/**
 * The Resources section of an Offline Session (HTML and Live Interaction now; PDF, MP3, MP4, attachment and url
 * by config).
 * The host provides SESSION_RESOURCE_DATA_SOURCE (or binds [dataSource]) and may provide SESSION_RESOURCE_CONFIG.
 */
@NgModule({
  declarations: [
    SessionResourcesComponent,
    FileResourceEditorComponent,
    LinkResourceEditorComponent,
    FileDropZoneComponent,
    ResourceListTableComponent,
  ],
  imports: [
    CommonModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTooltipModule,
    DialogComponentsModule,
    LiveInteractionAuthoringModule,
  ],
  exports: [SessionResourcesComponent],
})
export class SessionResourcesModule { }
