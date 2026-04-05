import { CommonModule } from '@angular/common';
import { Component, ElementRef, Inject, OnDestroy, OnInit, PLATFORM_ID, Renderer2, ViewChild, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface BrowserSourceItem {
  id: string;
  name: string;
  path: string;
  extension: string;
  size: number;
  lastModified: number;
  selected: boolean;
  depth: number;
  file?: File;
  handle?: any;
}

interface SearchSnippet {
  line: number;
  html: string;
}

interface SearchResultItem {
  id: string;
  path: string;
  name: string;
  extension: string;
  size: number;
  lastModified: number;
  totalMatches: number;
  lines: number[];
  snippets: SearchSnippet[];
  filenameMatched: boolean;
  contentKind: string;
}

interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
  includeSubfolders: boolean;
  searchFilenames: boolean;
  skipBinary: boolean;
  onlyCheckedFiles: boolean;
  includeExtText: string;
  excludeExtText: string;
  maxFileSizeMb: number;
}

@Component({
  selector: 'app-file-seeker-pro-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './file-seeker-pro.page.html',
  styleUrl: './file-seeker-pro.page.scss',
  encapsulation: ViewEncapsulation.None,
})
export class FileSeekerProPageComponent implements OnInit, OnDestroy {
  @ViewChild('folderFallbackInput') folderFallbackInput?: ElementRef<HTMLInputElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  readonly supportedTextExtensions = [
    'txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'css', 'scss', 'less', 'js', 'jsx', 'ts', 'tsx',
    'sql', 'cs', 'java', 'kt', 'swift', 'go', 'rb', 'php', 'py', 'r', 'yml', 'yaml', 'ini', 'conf', 'log',
    'env', 'gitignore', 'sh', 'bat', 'ps1', 'vue', 'svelte', 'properties'
  ];

  readonly structuredDocumentExtensions = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'ods', 'dat'];

  readonly binaryExtensions = [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'mp4', 'mov', 'avi', 'mkv', 'mp3', 'wav', 'ogg',
    'zip', 'rar', '7z', 'gz', 'woff', 'woff2', 'ttf', 'eot', 'exe', 'dll', 'bin', 'dmg', 'iso'
  ];

  query = '';
  sourceFilter = '';
  sourceModeLabel = 'No sources selected';
  statusMessage = 'Choose a folder or selected files to begin a local search.';
  errorMessage = '';
  progressLabel = 'Idle';
  progressPercent = 0;
  isSearching = false;
  cancelRequested = false;
  sortMode: 'matches' | 'name' | 'path' | 'recent' = 'matches';

  recentQueries: string[] = this.readRecentQueries();

  options: SearchOptions = {
    caseSensitive: false,
    wholeWord: false,
    regex: false,
    includeSubfolders: true,
    searchFilenames: true,
    skipBinary: true,
    onlyCheckedFiles: false,
    includeExtText: '',
    excludeExtText: '',
    maxFileSizeMb: 25,
  };

  sourceItems: BrowserSourceItem[] = [];
  results: SearchResultItem[] = [];
  activeResult: SearchResultItem | null = null;

  constructor(
    private renderer: Renderer2,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  ngOnInit(): void {
    if (typeof document !== 'undefined') {
      this.renderer.addClass(document.body, 'su-file-seeker-theme');
    }
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      this.renderer.removeClass(document.body, 'su-file-seeker-theme');
    }
  }

  get supportsDirectoryPicker(): boolean {
    return typeof (window as any).showDirectoryPicker === 'function';
  }

  get hasSources(): boolean {
    return this.sourceItems.length > 0;
  }

  get selectedCount(): number {
    return this.sourceItems.filter((item) => item.selected).length;
  }

  get topLevelCount(): number {
    return this.sourceItems.filter((item) => item.depth === 0).length;
  }

  get nestedCount(): number {
    return this.sourceItems.filter((item) => item.depth > 0).length;
  }

  get filteredSourceItems(): BrowserSourceItem[] {
    const term = this.sourceFilter.trim().toLowerCase();
    if (!term) {
      return this.sourceItems;
    }

    return this.sourceItems.filter((item) => {
      return item.name.toLowerCase().includes(term) || item.path.toLowerCase().includes(term);
    });
  }

  get skippedBinaryCount(): number {
    return this.sourceItems.filter((item) => this.isProbablyBinary(item)).length;
  }

  get officeLikeCount(): number {
    return this.sourceItems.filter((item) => ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ods'].includes(item.extension)).length;
  }

  get datLikeCount(): number {
    return this.sourceItems.filter((item) => item.extension === 'dat').length;
  }

  get oversizedCount(): number {
    const limit = this.options.maxFileSizeMb * 1024 * 1024;
    return this.sourceItems.filter((item) => item.size > limit).length;
  }

  get totalResultMatches(): number {
    return this.results.reduce((sum, item) => sum + item.totalMatches, 0);
  }

  get searchableFileSupportLabel(): string {
    return 'txt, json, csv, pdf, docx, doc, xlsx, xls, dat and more';
  }

  get resultsCaption(): string {
    if (!this.query.trim()) {
      return 'Run a search to see matched files, counts, lines, and snippets.';
    }

    return `Query: “${this.query}” • ${this.results.length} files matched • ${this.totalResultMatches} total matches`;
  }

  async pickFolder(): Promise<void> {
    this.errorMessage = '';

    if (!this.supportsDirectoryPicker) {
      this.openFallbackFolderPicker();
      return;
    }

    try {
      const directoryHandle = await (window as any).showDirectoryPicker();
      const discovered = await this.walkDirectory(directoryHandle, '');
      this.consumeDiscoveredSources(discovered, `Folder selected: ${directoryHandle.name}`);
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        this.errorMessage = 'Unable to access the chosen folder. Try the fallback folder mode if needed.';
      }
    }
  }

  openFallbackFolderPicker(): void {
    this.folderFallbackInput?.nativeElement.click();
  }

  openFilePicker(): void {
    this.fileInput?.nativeElement.click();
  }

  async onFolderFallbackSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);

    if (!files.length) {
      return;
    }

    const discovered = files.map((file, index) => {
      const rawPath = (file as any).webkitRelativePath || file.name;
      const path = rawPath.replace(/^\/+/, '');
      const depth = path.includes('/') ? path.split('/').length - 2 : 0;

      return this.createSourceFromFile(file, path, depth, `fallback-${index}`);
    });

    this.consumeDiscoveredSources(discovered, `Folder fallback loaded: ${files.length} files`);
    input.value = '';
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);

    if (!files.length) {
      return;
    }

    const discovered = files.map((file, index) => this.createSourceFromFile(file, file.name, 0, `file-${index}`));
    this.consumeDiscoveredSources(discovered, `${files.length} selected files loaded`);
    input.value = '';
  }

  async beginSearch(): Promise<void> {
    this.errorMessage = '';
    this.statusMessage = '';

    const normalizedQuery = this.query.trim();
    if (!normalizedQuery) {
      this.errorMessage = 'Enter a keyword, phrase, or regex before starting the search.';
      return;
    }

    const eligibleSources = this.getEligibleSources();
    if (!eligibleSources.length) {
      this.errorMessage = 'No eligible files found for the current filters. Adjust checked files, extensions, or size rules.';
      return;
    }

    this.rememberRecentQuery(normalizedQuery);
    this.results = [];
    this.activeResult = null;
    this.isSearching = true;
    this.cancelRequested = false;
    this.progressPercent = 0;
    this.progressLabel = 'Preparing search';
    this.statusMessage = `Scanning ${eligibleSources.length} files locally...`;

    let matcher: RegExp | null = null;
    if (this.options.regex) {
      matcher = this.buildSearchRegex(normalizedQuery);
      if (!matcher) {
        this.isSearching = false;
        this.errorMessage = 'Invalid regex pattern. Please correct the expression and try again.';
        this.progressLabel = 'Regex error';
        return;
      }
    }

    const collected: SearchResultItem[] = [];

    for (let index = 0; index < eligibleSources.length; index += 1) {
      if (this.cancelRequested) {
        this.statusMessage = 'Search stopped by user.';
        break;
      }

      const source = eligibleSources[index];
      this.progressPercent = Math.max(1, Math.round(((index + 1) / eligibleSources.length) * 100));
      this.progressLabel = `Scanning ${index + 1} of ${eligibleSources.length}`;

      const filenameResult = this.options.searchFilenames
        ? this.buildFilenameMatchResult(source, normalizedQuery, matcher)
        : null;

      const text = await this.readSourceText(source);
      const contentResult = text !== null ? this.searchInsideText(source, text, normalizedQuery, matcher) : null;

      const merged = this.mergeSearchResults(source, filenameResult, contentResult);
      if (merged) {
        collected.push(merged);
      }

      if ((index + 1) % 12 === 0) {
        await this.yieldToUi();
      }
    }

    this.results = collected;
    this.applyResultSorting();
    this.activeResult = this.results[0] || null;
    this.isSearching = false;
    this.progressLabel = this.cancelRequested ? 'Stopped' : 'Search complete';
    this.progressPercent = this.cancelRequested ? this.progressPercent : 100;

    if (!this.cancelRequested) {
      this.statusMessage = this.results.length
        ? `Search complete. Found ${this.totalResultMatches} matches across ${this.results.length} files.`
        : 'Search complete. No matches found for the current query and filters.';
    }
  }

  cancelSearch(): void {
    this.cancelRequested = true;
  }

  clearAll(): void {
    this.query = '';
    this.sourceFilter = '';
    this.sourceItems = [];
    this.results = [];
    this.activeResult = null;
    this.progressPercent = 0;
    this.progressLabel = 'Idle';
    this.errorMessage = '';
    this.statusMessage = 'Choose a folder or selected files to begin a local search.';
    this.sourceModeLabel = 'No sources selected';
  }

  toggleSelectAllSources(value: boolean): void {
    this.sourceItems = this.sourceItems.map((item) => ({ ...item, selected: value }));
  }

  selectResult(result: SearchResultItem): void {
    this.activeResult = result;
  }

  applyResultSorting(): void {
    const copy = [...this.results];

    copy.sort((a, b) => {
      switch (this.sortMode) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'path':
          return a.path.localeCompare(b.path);
        case 'recent':
          return b.lastModified - a.lastModified;
        default:
          if (b.totalMatches !== a.totalMatches) {
            return b.totalMatches - a.totalMatches;
          }
          return a.path.localeCompare(b.path);
      }
    });

    this.results = copy;
    if (this.activeResult) {
      this.activeResult = this.results.find((item) => item.id === this.activeResult?.id) || this.results[0] || null;
    }
  }

  exportResultsCsv(): void {
    if (!this.results.length) {
      return;
    }

    const lines = [
      ['File Path', 'File Name', 'Extension', 'Matches', 'Matching Lines', 'Filename Matched', 'Content Kind', 'Size Bytes', 'Modified'].join(','),
      ...this.results.map((result) => {
        return [
          this.escapeCsv(result.path),
          this.escapeCsv(result.name),
          this.escapeCsv(result.extension),
          result.totalMatches,
          this.escapeCsv(result.lines.join('|')),
          result.filenameMatched ? 'Yes' : 'No',
          this.escapeCsv(result.contentKind),
          result.size,
          new Date(result.lastModified).toISOString(),
        ].join(',');
      }),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartutilitiesai-fileseeker-results-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  useRecentQuery(query: string): void {
    this.query = query;
  }

  trackBySourceId(_: number, item: BrowserSourceItem): string {
    return item.id;
  }

  trackByResultId(_: number, item: SearchResultItem): string {
    return item.id;
  }

  iconForExtension(ext: string): string {
    const value = ext.toLowerCase();
    if (['ts', 'tsx', 'js', 'jsx'].includes(value)) return '🧠';
    if (['json', 'yml', 'yaml', 'xml'].includes(value)) return '🧩';
    if (['md', 'txt', 'log', 'dat'].includes(value)) return '📝';
    if (['sql'].includes(value)) return '🗃️';
    if (['html', 'css', 'scss', 'less'].includes(value)) return '🎨';
    if (['csv', 'xls', 'xlsx', 'ods'].includes(value)) return '📊';
    if (['doc', 'docx'].includes(value)) return '📘';
    if (['pdf'].includes(value)) return '📕';
    return '📄';
  }

  formatBytes(bytes: number): string {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = bytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }
    return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
  }

  formatDate(timestamp: number): string {
    if (!timestamp) return 'Unknown';
    return new Date(timestamp).toLocaleString();
  }

  private consumeDiscoveredSources(items: BrowserSourceItem[], status: string): void {
    const deduped = new Map<string, BrowserSourceItem>();
    for (const item of items) {
      deduped.set(item.path, item);
    }

    this.sourceItems = Array.from(deduped.values()).sort((a, b) => a.path.localeCompare(b.path));
    this.results = [];
    this.activeResult = null;
    this.progressPercent = 0;
    this.progressLabel = 'Ready';
    this.statusMessage = status;
    this.errorMessage = '';
    this.sourceModeLabel = this.detectSourceModeLabel();
  }

  private detectSourceModeLabel(): string {
    if (!this.sourceItems.length) {
      return 'No sources selected';
    }

    const hasFolderDepth = this.sourceItems.some((item) => item.depth > 0 || item.path.includes('/'));
    return hasFolderDepth ? 'Folder browser mode' : 'Selected files mode';
  }

  private getEligibleSources(): BrowserSourceItem[] {
    const include = this.parseExtensionText(this.options.includeExtText);
    const exclude = this.parseExtensionText(this.options.excludeExtText);
    const maxBytes = this.options.maxFileSizeMb * 1024 * 1024;

    return this.sourceItems.filter((item) => {
      if (this.options.onlyCheckedFiles && !item.selected) {
        return false;
      }

      if (!this.options.includeSubfolders && item.depth > 0) {
        return false;
      }

      if (item.size > maxBytes) {
        return false;
      }

      const ext = item.extension.toLowerCase();
      if (include.length && !include.includes(ext)) {
        return false;
      }

      if (exclude.length && exclude.includes(ext)) {
        return false;
      }

      if (this.options.skipBinary && this.isProbablyBinary(item)) {
        return false;
      }

      return true;
    });
  }

  private parseExtensionText(value: string): string[] {
    return value
      .split(',')
      .map((part) => part.trim().replace(/^\./, '').toLowerCase())
      .filter(Boolean);
  }

  private isProbablyBinary(item: BrowserSourceItem): boolean {
    const ext = item.extension.toLowerCase();
    return this.binaryExtensions.includes(ext);
  }

  private createSourceFromFile(file: File, path: string, depth: number, idSeed: string): BrowserSourceItem {
    return {
      id: `${idSeed}-${path}-${file.size}-${file.lastModified}`,
      name: file.name,
      path,
      extension: this.getExtension(file.name),
      size: file.size,
      lastModified: file.lastModified,
      selected: true,
      depth,
      file,
    };
  }

  private async walkDirectory(directoryHandle: any, currentPath: string): Promise<BrowserSourceItem[]> {
    const output: BrowserSourceItem[] = [];

    for await (const [name, handle] of directoryHandle.entries()) {
      const path = currentPath ? `${currentPath}/${name}` : name;
      const depth = currentPath ? path.split('/').length - 2 : 0;

      if (handle.kind === 'file') {
        const file = await handle.getFile();
        output.push({
          id: `dir-${path}-${file.size}-${file.lastModified}`,
          name,
          path,
          extension: this.getExtension(name),
          size: file.size,
          lastModified: file.lastModified,
          selected: true,
          depth,
          handle,
        });
      } else if (handle.kind === 'directory') {
        const child = await this.walkDirectory(handle, path);
        output.push(...child);
      }
    }

    return output;
  }

  private async readSourceText(source: BrowserSourceItem): Promise<string | null> {
    try {
      const file = source.file || (source.handle ? await source.handle.getFile() : null);
      if (!file) {
        return null;
      }

      const ext = source.extension.toLowerCase();

      if (this.supportedTextExtensions.includes(ext) || !ext) {
        return await file.text();
      }

      if (ext === 'pdf') {
        return await this.extractPdfText(file);
      }

      if (ext === 'docx') {
        return await this.extractDocxText(file);
      }

      if (['xls', 'xlsx', 'ods'].includes(ext)) {
        return await this.extractSpreadsheetText(file);
      }

      if (ext === 'dat') {
        return await this.extractDatText(file);
      }

      if (ext === 'doc') {
        return await this.extractLooseBinaryText(file);
      }

      if (!this.options.skipBinary) {
        return await this.extractLooseBinaryText(file);
      }

      return null;
    } catch {
      return null;
    }
  }

  private async extractPdfText(file: File): Promise<string | null> {
    try {
      const pdfjs = await import('pdfjs-dist');
      const anyPdfjs: any = pdfjs as any;
      try {
        if (anyPdfjs.GlobalWorkerOptions && !anyPdfjs.GlobalWorkerOptions.workerSrc) {
          anyPdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
      } catch {
        // best effort
      }

      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = anyPdfjs.getDocument({ data });
      const pdf = await loadingTask.promise;
      const pageTexts: string[] = [];
      const pageCount = Math.min(pdf.numPages || 0, 25);

      for (let pageNo = 1; pageNo <= pageCount; pageNo += 1) {
        const page = await pdf.getPage(pageNo);
        const content = await page.getTextContent();
        const text = (content.items || [])
          .map((item: any) => ('str' in item ? item.str : ''))
          .join(' ');
        pageTexts.push(text);
      }

      return pageTexts.join('\n');
    } catch {
      return await this.extractLooseBinaryText(file);
    }
  }

  private async extractDocxText(file: File): Promise<string | null> {
    try {
      const mammoth: any = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return result?.value || null;
    } catch {
      return await this.extractLooseBinaryText(file);
    }
  }

  private async extractSpreadsheetText(file: File): Promise<string | null> {
    try {
      const XLSX: any = await import('xlsx');
      const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()));
      const sheetTexts = workbook.SheetNames.map((sheetName: string) => {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
        return `# Sheet: ${sheetName}\n${csv}`;
      });
      return sheetTexts.join('\n\n');
    } catch {
      return null;
    }
  }

  private async extractDatText(file: File): Promise<string | null> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const utf8 = this.decodeBytes(bytes, 'utf-8');
    if (this.looksLikeUsefulText(utf8)) {
      return utf8;
    }

    const latin1 = this.decodeBytes(bytes, 'latin1');
    if (this.looksLikeUsefulText(latin1)) {
      return latin1;
    }

    return this.extractPrintableAscii(bytes);
  }

  private async extractLooseBinaryText(file: File): Promise<string | null> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const utf8 = this.decodeBytes(bytes, 'utf-8');
    if (this.looksLikeUsefulText(utf8)) {
      return utf8;
    }

    return this.extractPrintableAscii(bytes);
  }

  private decodeBytes(bytes: Uint8Array, encoding: string): string {
    try {
      return new TextDecoder(encoding as any, { fatal: false }).decode(bytes);
    } catch {
      return '';
    }
  }

  private extractPrintableAscii(bytes: Uint8Array): string | null {
    let out = '';
    let run = '';

    for (let index = 0; index < bytes.length && out.length < 240000; index += 1) {
      const value = bytes[index];
      const printable = value === 9 || value === 10 || value === 13 || (value >= 32 && value <= 126);

      if (printable) {
        run += String.fromCharCode(value);
        continue;
      }

      if (run.length >= 3) {
        out += `${run} `;
      }
      run = '';
    }

    if (run.length >= 3) {
      out += run;
    }

    return out.trim() || null;
  }

  private looksLikeUsefulText(value: string | null): boolean {
    if (!value) {
      return false;
    }

    const clean = value.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 3) {
      return false;
    }

    const printableCount = Array.from(clean).filter((char) => /[\p{L}\p{N}\p{P}\p{S}\s]/u.test(char)).length;
    return printableCount / clean.length > 0.6;
  }

  private buildSearchRegex(query: string): RegExp | null {
    try {
      return new RegExp(query, this.options.caseSensitive ? 'g' : 'gi');
    } catch {
      return null;
    }
  }

  private buildFilenameMatchResult(source: BrowserSourceItem, query: string, regex: RegExp | null): SearchResultItem | null {
    const haystack = source.path;
    const matches = this.options.regex
      ? this.findRegexMatches(haystack, regex)
      : this.findStringMatches(haystack, query);

    if (!matches.length) {
      return null;
    }

    const snippet = this.highlightSnippet(haystack, matches);

    return {
      id: source.id,
      path: source.path,
      name: source.name,
      extension: source.extension,
      size: source.size,
      lastModified: source.lastModified,
      totalMatches: matches.length,
      lines: [0],
      snippets: [{ line: 0, html: snippet }],
      filenameMatched: true,
      contentKind: 'filename',
    };
  }

  private searchInsideText(source: BrowserSourceItem, text: string, query: string, regex: RegExp | null): SearchResultItem | null {
    const lines = text.split(/\r?\n/);
    const matchedLines: number[] = [];
    const snippets: SearchSnippet[] = [];
    let totalMatches = 0;

    for (let index = 0; index < lines.length; index += 1) {
      const lineText = lines[index];
      const matches = this.options.regex
        ? this.findRegexMatches(lineText, regex)
        : this.findStringMatches(lineText, query);

      if (!matches.length) {
        continue;
      }

      totalMatches += matches.length;
      matchedLines.push(index + 1);

      if (snippets.length < 18) {
        snippets.push({
          line: index + 1,
          html: this.highlightSnippet(lineText, matches),
        });
      }
    }

    if (!totalMatches) {
      return null;
    }

    return {
      id: source.id,
      path: source.path,
      name: source.name,
      extension: source.extension,
      size: source.size,
      lastModified: source.lastModified,
      totalMatches,
      lines: matchedLines,
      snippets,
      filenameMatched: false,
      contentKind: this.detectContentKind(source.extension),
    };
  }

  private mergeSearchResults(
    source: BrowserSourceItem,
    filenameResult: SearchResultItem | null,
    contentResult: SearchResultItem | null,
  ): SearchResultItem | null {
    if (!filenameResult && !contentResult) {
      return null;
    }

    if (filenameResult && !contentResult) {
      return filenameResult;
    }

    if (!filenameResult && contentResult) {
      return contentResult;
    }

    const mergedLines = Array.from(new Set([...(filenameResult?.lines || []), ...(contentResult?.lines || [])])).sort((a, b) => a - b);
    const mergedSnippets = [...(filenameResult?.snippets || []), ...(contentResult?.snippets || [])].slice(0, 18);

    return {
      id: source.id,
      path: source.path,
      name: source.name,
      extension: source.extension,
      size: source.size,
      lastModified: source.lastModified,
      totalMatches: (filenameResult?.totalMatches || 0) + (contentResult?.totalMatches || 0),
      lines: mergedLines,
      snippets: mergedSnippets,
      filenameMatched: true,
      contentKind: contentResult?.contentKind || 'filename',
    };
  }

  private detectContentKind(ext: string): string {
    if (ext === 'pdf') return 'pdf';
    if (ext === 'docx' || ext === 'doc') return 'word';
    if (['xls', 'xlsx', 'ods', 'csv'].includes(ext)) return 'sheet';
    if (ext === 'dat') return 'dat';
    return 'text';
  }

  private findStringMatches(value: string, rawQuery: string): Array<{ start: number; end: number }> {
    const query = this.options.caseSensitive ? rawQuery : rawQuery.toLowerCase();
    const haystack = this.options.caseSensitive ? value : value.toLowerCase();
    if (!query) {
      return [];
    }

    const matches: Array<{ start: number; end: number }> = [];
    let fromIndex = 0;

    while (fromIndex <= haystack.length) {
      const found = haystack.indexOf(query, fromIndex);
      if (found === -1) {
        break;
      }

      const end = found + query.length;
      if (this.options.wholeWord && !this.isWholeWord(value, found, end)) {
        fromIndex = found + 1;
        continue;
      }

      matches.push({ start: found, end });
      fromIndex = end || found + 1;
    }

    return matches;
  }

  private findRegexMatches(value: string, regex: RegExp | null): Array<{ start: number; end: number }> {
    if (!regex) {
      return [];
    }

    const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
    const safeRegex = new RegExp(regex.source, flags);
    const matches: Array<{ start: number; end: number }> = [];

    let result: RegExpExecArray | null;
    while ((result = safeRegex.exec(value)) !== null) {
      const matchText = result[0] || '';
      const start = result.index;
      const end = start + matchText.length;

      if (!matchText.length) {
        safeRegex.lastIndex += 1;
        continue;
      }

      if (this.options.wholeWord && !this.isWholeWord(value, start, end)) {
        continue;
      }

      matches.push({ start, end });
    }

    return matches;
  }

  private isWholeWord(text: string, start: number, end: number): boolean {
    const left = start > 0 ? text[start - 1] : '';
    const right = end < text.length ? text[end] : '';
    const leftOk = !left || !/[\p{L}\p{N}_]/u.test(left);
    const rightOk = !right || !/[\p{L}\p{N}_]/u.test(right);
    return leftOk && rightOk;
  }

  private highlightSnippet(text: string, matches: Array<{ start: number; end: number }>): string {
    if (!matches.length) {
      return this.escapeHtml(text);
    }

    let html = '';
    let cursor = 0;

    for (const match of matches) {
      html += this.escapeHtml(text.slice(cursor, match.start));
      html += `<mark>${this.escapeHtml(text.slice(match.start, match.end))}</mark>`;
      cursor = match.end;
    }

    html += this.escapeHtml(text.slice(cursor));
    return html;
  }

  private getExtension(name: string): string {
    const clean = name.split('/').pop() || name;
    const dotIndex = clean.lastIndexOf('.');
    if (dotIndex === -1 || dotIndex === clean.length - 1) {
      return '';
    }
    return clean.slice(dotIndex + 1).toLowerCase();
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private escapeCsv(value: string): string {
    const escaped = value.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  private async yieldToUi(): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  private readRecentQueries(): string[] {
    try {
      const raw = localStorage.getItem('smartutilitiesai-fileseeker-recent');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 8) : [];
    } catch {
      return [];
    }
  }

  private rememberRecentQuery(query: string): void {
    const next = [query, ...this.recentQueries.filter((item) => item !== query)].slice(0, 8);
    this.recentQueries = next;
    try {
      localStorage.setItem('smartutilitiesai-fileseeker-recent', JSON.stringify(next));
    } catch {
      // ignore storage issues
    }
  }
}
