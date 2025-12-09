// src/app/admin/chip-admin.page.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ChipAdminService } from '../services/chip-admin.service';
import { Chip, ChipQuestion } from './chip-admin.models';
import { DragDropModule, CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { GlobalProgressService } from '../services/global-progress.service';
import { GlobalProgressOverlayComponent } from '../global-progress/global-progress-overlay.component';

type UploadRow = {
  // chip metadata (optional)
  chip_code?: string;
  title?: string;
  subtitle?: string;
  icon?: string;
  base_points_cost?: number | null;
  is_premium_only?: boolean;
  is_active?: boolean;
  priority?: number | null;
  modules?: string[];

  // question
  question_text: string;
  points_cost: number | null;
  ai_prompt_key: string;
  sort_order: number;
  is_default: boolean;
};

@Component({
  standalone: true,
  selector: 'app-chip-admin',
  imports: [CommonModule, FormsModule, DragDropModule,GlobalProgressOverlayComponent],
  templateUrl: './chip-admin.page.html',
  styleUrls: ['./chip-admin.page.css'],
})
export class ChipAdminPage implements OnInit {
  chips: Chip[] = [];
  selectedChip: Chip | null = null;

  // module editor popup
  moduleEditorOpen = false;
  moduleEditorChip: Chip | null = null;
  moduleEditorModules: string[] = [];

  get unassignedModules(): string[] {
    const current = new Set(this.moduleEditorModules);
    return this.availableModules.filter((m) => !current.has(m));
  }

  // new / edit chip form
  newChip: Chip = {
    chip_code: '',
    title: '',
    subtitle: '',
    icon: '',
    base_points_cost: 0,
    is_premium_only: false,
    is_active: true,
    priority: 0,
    modules: [],
  };
  editingChipId: number | null = null;

  questions: ChipQuestion[] = [];

  // single question form (add new)
  newQuestion: ChipQuestion = {
    question_text: '',
    points_cost: null,
    ai_prompt_key: '',
    sort_order: 0,
    is_default: false,
  };

  private resetNewChip(): void {
    this.newChip = {
      chip_code: '',
      title: '',
      subtitle: '',
      icon: '',
      base_points_cost: 0,
      is_premium_only: false,
      is_active: true,
      priority: 0,
      modules: [],
    };
  }

  // question edit state
  editingQuestionId: number | null = null;
  editingQuestion: ChipQuestion | null = null;

  statusMessage = '';

  // drag & drop flag
  isDragOver = false;

  constructor(
    private globalProgress: GlobalProgressService,
    private chipService: ChipAdminService
  ) {}

  ngOnInit(): void {
    this.loadChips();
  }

  // ─── HEADER ACTIONS ──────────────────────────────
  goBack(): void {
    window.history.back();
  }

  logout(): void {
    localStorage.clear();
    window.location.href = '/login';
  }

  // ─── DATA LOAD / SELECT ─────────────────────────
  loadChips() {
    this.globalProgress.show({
      title: 'Loading chips…',
      message: 'Aligning cosmic chips…',
      progress: 15,
    });

    this.chipService.getChips().subscribe({
      next: (res) => {
        this.chips = res;
        this.statusMessage = '';
        this.globalProgress.setProgress(100, 'Chips loaded');
      this.globalProgress.hide();
      },
      error: () => {
        this.statusMessage = 'Failed to load chips';
        this.globalProgress.hide();
      },
    });
  }

  selectChip(chip: Chip) {
    this.selectedChip = chip;
    this.statusMessage = '';
    this.editingQuestionId = null;
    this.editingQuestion = null;
    this.loadQuestionsForSelected();
  }

  loadQuestionsForSelected() {
    if (!this.selectedChip?.chip_id) return;

    this.globalProgress.show({
      title: 'Loading questions…',
      message: 'Fetching chip questions…',
      progress: 10,
    });

    this.chipService.getChipQuestions(this.selectedChip.chip_id).subscribe({
      next: (res) => {
        this.questions = res;
        this.globalProgress.setProgress(100, 'Questions loaded');
      this.globalProgress.hide();
      },
      error: () => {
        this.statusMessage = 'Failed to load questions';
        this.globalProgress.hide();
      },
    });
  }

  // ─── CHIP CREATE / EDIT / DELETE ────────────────
  startCreateChip() {
    this.editingChipId = null;
    this.resetNewChip();
  }

  beginEditChip(chip: Chip, event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.editingChipId = chip.chip_id ?? null;
    this.newChip = {
      chip_code: chip.chip_code,
      title: chip.title,
      subtitle: chip.subtitle || '',
      icon: chip.icon || '',
      base_points_cost: chip.base_points_cost ?? 0,
      is_premium_only: chip.is_premium_only ?? false,
      is_active: chip.is_active ?? true,
      priority: chip.priority ?? 0,
      chip_id: chip.chip_id,
      modules: chip.modules ? [...chip.modules] : [],
    };
    this.statusMessage = `Editing chip "${chip.title}"`;
  }

  cancelEditChip() {
    this.editingChipId = null;
    this.resetNewChip();
  }

  startEditChip(chip: Chip) {
    if (!chip.chip_id) return;
    this.editingChipId = chip.chip_id;
    this.selectedChip = chip;

    this.newChip = {
      chip_code: chip.chip_code,
      title: chip.title,
      subtitle: chip.subtitle ?? '',
      icon: chip.icon ?? '',
      base_points_cost: chip.base_points_cost ?? 0,
      is_premium_only: !!chip.is_premium_only,
      is_active: chip.is_active !== false,
      priority: chip.priority ?? 0,
      modules: chip.modules ? [...chip.modules] : [],
    };
  }

  // ─── MODULE EDITOR ──────────────────────────────
  openModuleEditor(chip: Chip, event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.moduleEditorChip = chip;
    this.moduleEditorModules = [...(chip.modules || [])];
    this.moduleEditorOpen = true;
  }

  closeModuleEditor() {
    this.moduleEditorOpen = false;
    this.moduleEditorChip = null;
    this.moduleEditorModules = [];
  }

  addModuleToEditor(module: string) {
    if (!this.moduleEditorModules.includes(module)) {
      this.moduleEditorModules.push(module);
    }
  }

  removeModuleFromEditor(module: string) {
    this.moduleEditorModules = this.moduleEditorModules.filter(
      (m) => m !== module
    );
  }

  dropModule(event: CdkDragDrop<string[]>) {
    moveItemInArray(
      this.moduleEditorModules,
      event.previousIndex,
      event.currentIndex
    );
  }

  saveModuleAssignments() {
    if (!this.moduleEditorChip?.chip_id) return;

    this.globalProgress.show({
      title: 'Saving module mapping…',
      message: 'Updating chip-module links…',
      progress: 15,
    });

    const payload: Chip = {
      ...this.moduleEditorChip,
      modules: [...this.moduleEditorModules],
    };

    this.chipService
      .updateChip(this.moduleEditorChip.chip_id, payload)
      .subscribe({
        next: (updated) => {
          const idx = this.chips.findIndex((c) => c.chip_id === updated.chip_id);
          if (idx !== -1) this.chips[idx] = updated;

          if (this.selectedChip?.chip_id === updated.chip_id) {
            this.selectedChip = updated;
          }

          this.statusMessage = `Modules updated for "${updated.title}"`;
          this.globalProgress.setProgress(100, 'Module mapping saved');
        this.globalProgress.hide();
          this.closeModuleEditor();
        },
        error: () => {
          this.statusMessage = 'Failed to update modules';
          this.globalProgress.hide();
        },
      });
  }

  saveChip() {
    if (!this.newChip.chip_code || !this.newChip.title) {
      this.statusMessage = 'chip_code and title are required';
      return;
    }

    const payload: Chip = {
      ...this.newChip,
      modules: this.newChip.modules ?? [],
    };

    // UPDATE mode
    if (this.editingChipId) {
      this.globalProgress.show({
        title: 'Updating chip…',
        message: 'Saving chip changes…',
        progress: 15,
      });

      this.chipService.updateChip(this.editingChipId, payload).subscribe({
        next: (updated) => {
          this.statusMessage = `Chip "${updated.title}" updated`;

          const idx = this.chips.findIndex((c) => c.chip_id === updated.chip_id);
          if (idx !== -1) {
            this.chips[idx] = updated;
          }

          this.selectedChip = updated;
          this.editingChipId = null;
          this.resetNewChip();

          this.globalProgress.setProgress(100, 'Chip updated');
        this.globalProgress.hide();
        },
        error: (err) => {
          const msg = err?.error?.error || 'Failed to update chip';
          this.statusMessage = msg;
          this.globalProgress.hide();
        },
      });

      return;
    }

    // CREATE mode
    this.globalProgress.show({
      title: 'Creating chip…',
      message: 'Adding a new cosmic chip…',
      progress: 15,
    });

    this.chipService.createChip(payload).subscribe({
      next: (created) => {
        this.statusMessage = `Chip "${created.title}" created`;
        this.chips.push(created);
        this.selectedChip = created;
        this.resetNewChip();

        this.globalProgress.setProgress(100, 'Chip created');
      this.globalProgress.hide();
      },
      error: (err) => {
        const msg = err?.error?.error || 'Failed to create chip';
        this.statusMessage = msg;
        this.globalProgress.hide();
      },
    });
  }

  deleteSelectedChip() {
    if (!this.selectedChip || !this.selectedChip.chip_id) {
      this.statusMessage = 'Select a chip first';
      return;
    }

    // 🔒 Front-end guard: chip cannot be deleted if it still has questions
    if (this.questions && this.questions.length > 0) {
      const msg =
        'Chip cannot be deleted as child questions are still present. ' +
        'Please delete all questions for this chip before deleting the chip.';
      this.statusMessage = msg;
      alert(msg);
      return;
    }

    const id = this.selectedChip.chip_id;
    const title = this.selectedChip.title;

    const confirmed = confirm(
      `Delete chip "${title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    this.globalProgress.show({
      title: 'Deleting chip…',
      message: 'Removing chip from the cosmos…',
      progress: 20,
    });

    this.chipService.deleteChip(id).subscribe({
      next: () => {
        this.statusMessage = `Chip "${title}" deleted`;
        this.chips = this.chips.filter((c) => c.chip_id !== id);
        this.selectedChip = null;
        this.editingChipId = null;
        this.resetNewChip();
        this.questions = [];

        this.globalProgress.setProgress(100, 'Chip deleted');
      this.globalProgress.hide();
      },
      error: (err) => {
        const msg =
          err?.error?.error || 'Failed to delete chip. Please try again.';
        this.statusMessage = msg;
        alert(msg);
        this.globalProgress.hide();
      },
    });
  }

  // ─── MODULE LIST ────────────────────────────────
  availableModules = [
    'DAILY_HOROSCOPE',
    'WEEKLY_HOROSCOPE',
    'MONTHLY_HOROSCOPE',
    'LOVE_INSIGHT',
    'CAREER_READING',
    'HEALTH_GUIDANCE',
    'ASK_AI_CHAT',
    'COMPATIBILITY',
    'TAROT',
    'PALM_READING',
  ];

  uploadMode: 'questions' | 'chips_questions' | 'modules_chips_questions' =
    'modules_chips_questions';

  // ─── QUESTION ADD / EDIT / DELETE ───────────────
  addSingleQuestion() {
    if (!this.selectedChip?.chip_id) {
      this.statusMessage = 'Select a chip first';
      return;
    }

    if (!this.newQuestion.question_text?.trim()) {
      this.statusMessage = 'Question text is required';
      return;
    }

    this.globalProgress.show({
      title: 'Adding question…',
      message: 'Linking your new question…',
      progress: 20,
    });

    this.chipService
      .createChipQuestion(this.selectedChip.chip_id, this.newQuestion)
      .subscribe({
        next: (created) => {
          this.statusMessage = 'Question added';
          this.questions.push(created);
          this.newQuestion = {
            question_text: '',
            points_cost: null,
            ai_prompt_key: '',
            sort_order: 0,
            is_default: false,
          };

          this.globalProgress.setProgress(100, 'Question added');
        this.globalProgress.hide();
        },
        error: () => {
          this.statusMessage = 'Failed to add question';
          this.globalProgress.hide();
        },
      });
  }

  startEditQuestion(q: ChipQuestion) {
    this.editingQuestionId = q.question_id ?? null;
    this.editingQuestion = { ...q };
  }

  cancelEditQuestion() {
    this.editingQuestionId = null;
    this.editingQuestion = null;
  }

  saveQuestionEdit() {
    if (
      !this.selectedChip?.chip_id ||
      !this.editingQuestionId ||
      !this.editingQuestion
    ) {
      return;
    }

    if (!this.editingQuestion.question_text?.trim()) {
      this.statusMessage = 'Question text is required';
      return;
    }

    this.globalProgress.show({
      title: 'Updating question…',
      message: 'Saving question changes…',
      progress: 20,
    });

    this.chipService
      .updateChipQuestion(
        this.selectedChip.chip_id,
        this.editingQuestionId,
        this.editingQuestion
      )
      .subscribe({
        next: (updated) => {
          const idx = this.questions.findIndex(
            (q) => q.question_id === this.editingQuestionId
          );
          if (idx >= 0) this.questions[idx] = updated;
          this.statusMessage = 'Question updated';
          this.cancelEditQuestion();

          this.globalProgress.setProgress(100, 'Question updated');
        this.globalProgress.hide();
        },
        error: () => {
          this.statusMessage = 'Failed to update question';
          this.globalProgress.hide();
        },
      });
  }

  deleteQuestion(q: ChipQuestion) {
    if (!this.selectedChip?.chip_id || !q.question_id) return;

    if (!confirm('Delete this question?')) return;

    this.globalProgress.show({
      title: 'Deleting question…',
      message: 'Removing question from template…',
      progress: 25,
    });

    this.chipService
      .deleteChipQuestion(this.selectedChip.chip_id, q.question_id)
      .subscribe({
        next: () => {
          this.questions = this.questions.filter(
            (x) => x.question_id !== q.question_id
          );
          this.statusMessage = 'Question deleted';

          this.globalProgress.setProgress(100, 'Question deleted');
        this.globalProgress.hide();
        },
        error: () => {
          this.statusMessage = 'Failed to delete question';
          this.globalProgress.hide();
        },
      });
  }
testProgress() {
  this.globalProgress.show({
    title: 'Test progress…',
    message: 'Demo only…',
    progress: 10,
  });

  setTimeout(() => this.globalProgress.setProgress(60, 'Midway…'), 300);
  setTimeout(() => this.globalProgress.setProgress(100, 'Almost done…'), 700);
  setTimeout(() => this.globalProgress.hide(), 800);
}

  // ─── FILE UPLOAD (CSV / JSON) ────────────────────
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.processFile(file);
  }

  // Drag & drop handlers
  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;

    const file = event.dataTransfer?.files?.[0];
    if (!file) {
      this.statusMessage = 'No file dropped';
      return;
    }
    this.processFile(file);
  }

  private processFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const content = reader.result?.toString() || '';
      if (file.name.toLowerCase().endsWith('.json')) {
        this.handleJsonUpload(content);
      } else {
        this.handleCsvUpload(content);
      }
    };
    reader.readAsText(file);
  }

  // ========== JSON ==========
  private handleJsonUpload(json: string) {
    try {
      const data = JSON.parse(json);
      if (!Array.isArray(data)) {
        this.statusMessage = 'JSON must be an array';
        return;
      }

      const hasChipMeta = data.some(
        (item: any) =>
          item?.chip_code ||
          item?.title ||
          item?.subtitle ||
          item?.icon ||
          item?.base_points_cost != null ||
          item?.is_premium_only != null ||
          item?.is_active != null ||
          item?.priority != null
      );

      if (!hasChipMeta) {
        if (!this.selectedChip?.chip_id) {
          this.statusMessage =
            'Select a chip first, or include chip_code in JSON rows.';
          return;
        }

        const questions: ChipQuestion[] = data.map(
          (q: any, idx: number): ChipQuestion => ({
            question_text: q.question_text || '',
            points_cost: q.points_cost ?? null,
            ai_prompt_key: q.ai_prompt_key || '',
            sort_order: q.sort_order ?? idx,
            is_default: !!q.is_default,
          })
        );

        this.bulkUpload(questions);
        return;
      }

      const rows: UploadRow[] = data
        .filter((q: any) => q.question_text)
        .map(
          (q: any, idx: number): UploadRow => ({
            chip_code: q.chip_code,
            title: q.title,
            subtitle: q.subtitle,
            icon: q.icon,
            base_points_cost:
              q.base_points_cost !== undefined
                ? Number(q.base_points_cost)
                : null,
            is_premium_only:
              q.is_premium_only !== undefined
                ? !!q.is_premium_only
                : undefined,
            is_active:
              q.is_active !== undefined ? !!q.is_active : undefined,
            priority:
              q.priority !== undefined ? Number(q.priority) : null,
            question_text: q.question_text,
            points_cost:
              q.points_cost !== undefined && q.points_cost !== null
                ? Number(q.points_cost)
                : null,
            ai_prompt_key: q.ai_prompt_key || '',
            sort_order:
              q.sort_order !== undefined ? Number(q.sort_order) : idx,
            is_default: !!q.is_default,
          })
        );

      this.bulkUploadWithChips(rows).catch((err) => {
        console.error(err);
        this.statusMessage = 'Bulk upload (JSON) failed';
      });
    } catch (e) {
      console.error(e);
      this.statusMessage = 'Invalid JSON file';
    }
  }

  // ========== CSV ==========
  private handleCsvUpload(csv: string) {
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      this.statusMessage = 'CSV must have header and at least one row';
      return;
    }

    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());

    const idxText = header.indexOf('question_text');
    if (idxText === -1) {
      this.statusMessage = 'CSV must contain "question_text" column';
      return;
    }
    const idxPoints = header.indexOf('points_cost');
    const idxPrompt = header.indexOf('ai_prompt_key');
    const idxSort = header.indexOf('sort_order');
    const idxDefault = header.indexOf('is_default');

    // chip metadata
    const idxChip = header.indexOf('chip_code');
    const idxTitle = header.indexOf('title');
    const idxSubtitle = header.indexOf('subtitle');
    const idxIcon = header.indexOf('icon');
    const idxBasePoints = header.indexOf('base_points_cost');
    const idxPremium = header.indexOf('is_premium_only');
    const idxActive = header.indexOf('is_active');
    const idxPriority = header.indexOf('priority');

    const rows: UploadRow[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (!cols[idxText]) continue;

      const row: UploadRow = {
        chip_code: idxChip >= 0 ? cols[idxChip] || undefined : undefined,
        title: idxTitle >= 0 ? cols[idxTitle] || undefined : undefined,
        subtitle:
          idxSubtitle >= 0 ? cols[idxSubtitle] || undefined : undefined,
        icon: idxIcon >= 0 ? cols[idxIcon] || undefined : undefined,
        base_points_cost:
          idxBasePoints >= 0 && cols[idxBasePoints] !== ''
            ? Number(cols[idxBasePoints])
            : null,
        is_premium_only:
          idxPremium >= 0 && cols[idxPremium] !== ''
            ? cols[idxPremium].toLowerCase() === 'true'
            : undefined,
        is_active:
          idxActive >= 0 && cols[idxActive] !== ''
            ? cols[idxActive].toLowerCase() === 'true'
            : undefined,
        priority:
          idxPriority >= 0 && cols[idxPriority] !== ''
            ? Number(cols[idxPriority])
            : null,

        question_text: cols[idxText],
        points_cost:
          idxPoints >= 0 && cols[idxPoints] !== ''
            ? Number(cols[idxPoints])
            : null,
        ai_prompt_key: idxPrompt >= 0 ? cols[idxPrompt] : '',
        sort_order:
          idxSort >= 0 && cols[idxSort] !== ''
            ? Number(cols[idxSort])
            : i - 1,
        is_default:
          idxDefault >= 0
            ? cols[idxDefault].toLowerCase() === 'true'
            : false,
      };

      rows.push(row);
    }

    if (!rows.length) {
      this.statusMessage = 'No valid rows found in CSV';
      return;
    }

    const hasChipMeta = rows.some(
      (r) =>
        r.chip_code ||
        r.title ||
        r.subtitle ||
        r.icon ||
        r.base_points_cost != null ||
        r.is_premium_only != null ||
        r.is_active != null ||
        r.priority != null
    );

    if (!hasChipMeta && this.selectedChip?.chip_id) {
      const questions: ChipQuestion[] = rows.map((r, idx) => ({
        question_text: r.question_text,
        points_cost: r.points_cost,
        ai_prompt_key: r.ai_prompt_key,
        sort_order: r.sort_order ?? idx,
        is_default: r.is_default,
      }));
      this.bulkUpload(questions);
      return;
    }

    this.bulkUploadWithChips(rows).catch((err) => {
      console.error(err);
      this.statusMessage = 'Bulk upload (CSV) failed';
    });
  }

  // OLD bulk for single chip
  private bulkUpload(questions: ChipQuestion[]) {
    if (!this.selectedChip?.chip_id) {
      this.statusMessage = 'Select a chip first';
      return;
    }

    this.statusMessage = 'Uploading questions for selected chip…';
    this.globalProgress.show({
      title: 'Uploading questions…',
      message: 'Syncing questions to chip…',
      progress: 10,
    });

    this.chipService
      .bulkUploadQuestions(this.selectedChip.chip_id, questions)
      .subscribe({
        next: (res) => {
          this.statusMessage = `Uploaded ${res.insertedCount} questions`;
          this.loadQuestionsForSelected();
          this.globalProgress.setProgress(100, 'Upload complete');
          setTimeout(() => this.globalProgress.hide(), 400);
        },
        error: () => {
          this.statusMessage = 'Bulk upload failed';
          this.globalProgress.hide();
        },
      });
  }

  // NEW: bulk across chips
  private async bulkUploadWithChips(rows: UploadRow[]): Promise<void> {
    this.statusMessage = 'Uploading questions from file...';
    this.globalProgress.show({
      title: 'Bulk uploading…',
      message: 'Distributing questions across chips…',
      progress: 10,
    });

    try {
      const byChip = new Map<string, UploadRow[]>();

      for (const row of rows) {
        let code = (row.chip_code || '').trim();

        if (!code && this.selectedChip?.chip_code) {
          code = this.selectedChip.chip_code;
        }

        if (!code) continue;

        if (!byChip.has(code)) byChip.set(code, []);
        byChip.get(code)!.push(row);
      }

      if (byChip.size === 0) {
        this.statusMessage =
          'No chip_code found in file and no chip selected. Nothing to import.';
        this.globalProgress.hide();
        return;
      }

      let totalInserted = 0;
      let chipsCreated = 0;
      let chipsExisting = 0;

      const totalChips = byChip.size;
      let processedChips = 0;

      for (const [chipCode, chipRows] of byChip.entries()) {
        let chip = this.chips.find((c) => c.chip_code === chipCode);

        if (!chip) {
          const first = chipRows[0];
          const newChip: Chip = {
            chip_code: chipCode,
            title: first.title || chipCode,
            subtitle: first.subtitle || '',
            icon: first.icon || '',
            base_points_cost: first.base_points_cost ?? 0,
            is_premium_only: first.is_premium_only ?? false,
            is_active: first.is_active ?? true,
            priority: first.priority ?? 0,
          };

          chip = await firstValueFrom(this.chipService.createChip(newChip));
          this.chips.push(chip);
          chipsCreated++;
        } else {
          chipsExisting++;
        }

        const questions: ChipQuestion[] = chipRows.map((r, idx) => ({
          question_text: r.question_text,
          points_cost: r.points_cost,
          ai_prompt_key: r.ai_prompt_key,
          sort_order: r.sort_order ?? idx,
          is_default: r.is_default,
        }));

        const result = await firstValueFrom(
          this.chipService.bulkUploadQuestions(chip.chip_id!, questions)
        );

        const inserted =
          (result && (result as any).insertedCount) ?? questions.length;
        totalInserted += inserted;

        if (
          this.selectedChip &&
          this.selectedChip.chip_code === chipCode
        ) {
          this.loadQuestionsForSelected();
        }

        processedChips++;
        const pct = 10 + Math.round((processedChips / totalChips) * 80);
        this.globalProgress.setProgress(
          pct,
          `Processed ${processedChips}/${totalChips} chips…`
        );
      }

      this.loadChips();

      this.statusMessage = `Uploaded ${totalInserted} questions across ${byChip.size} chip(s). Created ${chipsCreated}, existing ${chipsExisting}.`;
      this.globalProgress.setProgress(100, 'Bulk upload complete');
      setTimeout(() => this.globalProgress.hide(), 400);
    } catch (err) {
      console.error(err);
      this.statusMessage = 'Bulk upload failed';
      this.globalProgress.hide();
    }
  }
}
