import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { DragDropModule } from '@angular/cdk/drag-drop'
import { MatButtonModule } from '@angular/material/button'
import { MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatTooltipModule } from '@angular/material/tooltip'
import { LiCopyTitleDialogComponent } from './li-copy-title-dialog/li-copy-title-dialog.component'
import { LiFormViewDialogComponent } from './li-form-view-dialog/li-form-view-dialog.component'
import { LiFormBuilderComponent } from './li-form-builder/li-form-builder.component'
import { LiFormsPickerDialogComponent } from './li-forms-picker-dialog/li-forms-picker-dialog.component'
import { LiOptionListComponent } from './li-option-list/li-option-list.component'
import { LiFormQuestionsComponent } from './li-form-questions/li-form-questions.component'
import { LiQuestionEditorComponent } from './li-question-editor/li-question-editor.component'
import { LiRichTextComponent } from './li-rich-text/li-rich-text.component'
import { LiResourceComponent } from './li-resource/li-resource.component'

/**
 * Live Interaction (real-time survey) forms. Independent of session resources, so any host can use it (spec §5.2).
 * The host provides 'environment' for option image upload, and may provide LIVE_INTERACTION_CONFIG and
 * LI_RICH_TEXT_EDITOR (its own rich text editor for the question and options).
 */
@NgModule({
  declarations: [
    LiFormBuilderComponent,
    LiQuestionEditorComponent,
    LiOptionListComponent,
    LiRichTextComponent,
    LiFormsPickerDialogComponent,
    LiCopyTitleDialogComponent,
    LiResourceComponent,
    LiFormQuestionsComponent,
    LiFormViewDialogComponent,
  ],
  imports: [
    CommonModule,
    DragDropModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  exports: [
    LiFormBuilderComponent,
    LiFormsPickerDialogComponent,
    LiCopyTitleDialogComponent,
    LiResourceComponent,
    LiFormQuestionsComponent,
    LiFormViewDialogComponent,
  ],
})
export class LiveInteractionAuthoringModule { }
