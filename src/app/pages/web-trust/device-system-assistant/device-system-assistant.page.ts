import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';

type TipTone = 'good' | 'warn' | 'info';
type DeviceTier = 'entry' | 'balanced' | 'power';

interface TipCard {
  tone: TipTone;
  icon: string;
  title: string;
  body: string;
}

interface WorkloadCard {
  icon: string;
  title: string;
  body: string;
}

interface FolderItem {
  path: string;
  size: number;
}

interface AnalysisMetric {
  key: string;
  label: string;
  icon: string;
  score: number;
}

interface AnalysisAxis {
  label: string;
  icon: string;
  x: number;
  y: number;
  lx: number;
  ly: number;
  score: number;
}

interface NetworkLike extends EventTarget {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

type NavigatorLike = Navigator & {
  deviceMemory?: number;
  userAgentData?: any;
  connection?: NetworkLike;
  mozConnection?: NetworkLike;
  webkitConnection?: NetworkLike;
  getBattery?: () => Promise<any>;
};

@Component({
  selector: 'app-device-system-assistant-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './device-system-assistant.page.html',
  styleUrls: ['./device-system-assistant.page.scss'],
})
export class DeviceSystemAssistantPage implements OnInit, OnDestroy {
  loading = false;
  pdfBusy = false;
  error = '';

  healthScore = 0;
  deviceTier: DeviceTier = 'balanced';
  profileLabel = 'Balanced device';
  readinessMessage = '';

  tips: TipCard[] = [];
  workloadGuide: WorkloadCard[] = [];

  analysisMetrics: AnalysisMetric[] = [];
  analysisNotes: TipCard[] = [];
  radarAxes: AnalysisAxis[] = [];
  radarRingPoints: string[] = [];
  radarPolygonPoints = '';

  snapshot: any = this.createEmptySnapshot();

  folderAnalysisSupported = false;
  folderStatus: 'idle' | 'scanning' | 'done' | 'cancelled' | 'unsupported' | 'error' =
    'unsupported';
  folderMessage = 'Folder scanning is not available in this browser.';
  folderRootName = '';
  folderSummary = {
    totalFiles: 0,
    totalFolders: 0,
    totalBytes: 0,
  };
  largestFiles: FolderItem[] = [];
  largestFolders: FolderItem[] = [];
  readonly maxFolderScanFiles = 5000;

  private cleanupFns: Array<() => void> = [];
  private batteryManager: any = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.folderAnalysisSupported =
        typeof (window as any).showDirectoryPicker === 'function';

      this.folderStatus = this.folderAnalysisSupported ? 'idle' : 'unsupported';
      this.folderMessage = this.folderAnalysisSupported
        ? 'Pick a folder such as Downloads, Videos, or Desktop to find the biggest files.'
        : 'Folder scanning is not available in this browser.';
    }
  }

  async ngOnInit(): Promise<void> {
    await this.bindLiveSignals();
    await this.refreshScan();
  }

  ngOnDestroy(): void {
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns = [];
  }

  async refreshScan(): Promise<void> {
    if (typeof window === 'undefined') return;

    this.loading = true;
    this.error = '';

    try {
      const nav = navigator as NavigatorLike;

      const uaHints = await this.readUaHints(nav);
      const browserInfo = this.detectBrowser(nav.userAgent, uaHints);
      const screenInfo = this.readScreen();
      const deviceType = this.detectDeviceType(
        nav.userAgent,
        !!uaHints?.mobile,
        screenInfo.innerWidth,
        nav.maxTouchPoints || 0
      );
      const os = this.detectOs(nav.userAgent, uaHints?.platform || '');
      const network = this.readNetwork(nav);
      const storage = await this.readStorage();
      const battery = await this.readBattery(nav);
      const gpu = this.getGpuInfo();
      const input = this.readInput();
      const preferences = this.readPreferences();
      const permissions = await this.readPermissionsSnapshot();
      const sensors = this.readSensorsSnapshot();

      this.snapshot = {
        scannedAt: new Date().toISOString(),
        secureContext: !!window.isSecureContext,
        online: navigator.onLine,
        deviceType,
        os,
        browser: browserInfo.name,
        browserVersion: browserInfo.version,
        model: this.cleanText(uaHints?.model),
        architecture: this.cleanText(uaHints?.architecture),
        bitness: this.cleanText(uaHints?.bitness),
        platformVersion: this.cleanText(uaHints?.platformVersion),
        locale: navigator.language || 'Not available',
        timezone:
          Intl.DateTimeFormat().resolvedOptions().timeZone || 'Not available',
        touchPoints: navigator.maxTouchPoints || 0,
        screen: screenInfo,
        hardware: {
          cores:
            typeof nav.hardwareConcurrency === 'number'
              ? nav.hardwareConcurrency
              : null,
          memoryGb:
            typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
          gpuVendor: gpu.vendor,
          gpuRenderer: gpu.renderer,
        },
        display: {
          screenWidth: screenInfo.width,
          screenHeight: screenInfo.height,
          viewportWidth: screenInfo.innerWidth,
          viewportHeight: screenInfo.innerHeight,
          pixelRatio: screenInfo.pixelRatio,
          colorDepth: screenInfo.colorDepth,
          orientation: screenInfo.orientation,
        },
        input,
        preferences,
        permissions,
        sensors,
        advanced: {
          uaBrands: Array.isArray(uaHints?.brands)
            ? uaHints.brands.map((b: any) => `${b.brand} ${b.version}`).join(', ')
            : 'Not available',
          uaPlatform: this.cleanText(uaHints?.platform),
          uaPlatformVersion: this.cleanText(uaHints?.platformVersion),
          uaArchitecture: this.cleanText(uaHints?.architecture),
          uaBitness: this.cleanText(uaHints?.bitness),
          uaModel: this.cleanText(uaHints?.model),
          uaMobile:
            typeof uaHints?.mobile === 'boolean'
              ? uaHints.mobile
                ? 'Yes'
                : 'No'
              : 'Not available',
        },
        storage,
        network,
        battery,
        support: {
          webgl: gpu.supported,
          webgpu: !!(nav as any).gpu,
          serviceWorker: 'serviceWorker' in nav,
          webAssembly: typeof WebAssembly !== 'undefined',
          sharedArrayBuffer:
            typeof (window as any).SharedArrayBuffer !== 'undefined',
          crossOriginIsolated: (window as any).crossOriginIsolated === true,
          fsAccess: this.folderAnalysisSupported,
        },
      };

      this.healthScore = this.computeHealthScore(this.snapshot);
      this.deviceTier = this.computeDeviceTier(this.snapshot);
      this.profileLabel = this.getProfileLabel(this.deviceTier);
      this.readinessMessage = this.buildReadinessMessage(
        this.snapshot,
        this.deviceTier
      );
      this.workloadGuide = this.buildWorkloadGuide(
        this.snapshot,
        this.deviceTier
      );
      this.tips = this.buildTips(this.snapshot, this.deviceTier);
      this.buildAnalysisDashboard();
    } catch (err: any) {
      this.error = err?.message || 'Unable to inspect this device.';
    } finally {
      this.loading = false;
    }
  }

  exportReport(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      healthScore: this.healthScore,
      deviceTier: this.deviceTier,
      profileLabel: this.profileLabel,
      readinessMessage: this.readinessMessage,
      snapshot: this.snapshot,
      analysisMetrics: this.analysisMetrics,
      analysisNotes: this.analysisNotes,
      folderAnalysis:
        this.folderStatus === 'done'
          ? {
              rootName: this.folderRootName,
              summary: this.folderSummary,
              largestFiles: this.largestFiles,
              largestFolders: this.largestFolders,
            }
          : null,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });

    const fileName = `device-system-assistant-${this.timestampForFile()}.json`;
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();

    URL.revokeObjectURL(url);
  }

  async downloadPdfReport(): Promise<void> {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const reportEl = document.getElementById('device-report-root');
    if (!reportEl) {
      this.error = 'Report area was not found.';
      return;
    }

    this.pdfBusy = true;
    this.error = '';

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

     const canvas = await html2canvas(reportEl, {
  scale: 2,
  useCORS: true,
  backgroundColor:
    getComputedStyle(document.documentElement)
      .getPropertyValue('--ds-pdf-bg')
      ?.trim() || '#ffffff',
  ignoreElements: (el) =>
    (el as HTMLElement)?.dataset?.['pdfHide'] === 'true',
});
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');

      const margin = 8;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const usableWidth = pageWidth - margin * 2;
      const fullImageHeight = (canvas.height * usableWidth) / canvas.width;

      let heightLeft = fullImageHeight;
      let position = margin;

      pdf.setProperties({
        title: 'Device System Assistant Report',
        subject: 'SmartUtilitiesAI Device Analysis Report',
        author: 'SmartUtilitiesAI',
        creator: 'SmartUtilitiesAI',
      });

      pdf.addImage(
        imgData,
        'PNG',
        margin,
        position,
        usableWidth,
        fullImageHeight,
        undefined,
        'FAST'
      );
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 0) {
        position = heightLeft - fullImageHeight + margin;
        pdf.addPage();
        pdf.addImage(
          imgData,
          'PNG',
          margin,
          position,
          usableWidth,
          fullImageHeight,
          undefined,
          'FAST'
        );
        heightLeft -= pageHeight - margin * 2;
      }

      pdf.save(`device-system-report-${this.timestampForFile()}.pdf`);
    } catch (err: any) {
      this.error =
        err?.message ||
        'PDF export failed. Make sure jspdf and html2canvas are installed.';
    } finally {
      this.pdfBusy = false;
    }
  }

  async pickFolderAndAnalyze(): Promise<void> {
    if (!this.folderAnalysisSupported || typeof window === 'undefined') {
      this.folderStatus = 'unsupported';
      this.folderMessage = 'Folder scanning is not available in this browser.';
      return;
    }

    this.folderStatus = 'scanning';
    this.folderMessage =
      'Scanning the selected folder locally. Only the folder you choose is analyzed.';
    this.folderRootName = '';
    this.folderSummary = {
      totalFiles: 0,
      totalFolders: 0,
      totalBytes: 0,
    };
    this.largestFiles = [];
    this.largestFolders = [];

    try {
      const dirHandle = await (window as any).showDirectoryPicker();
      this.folderRootName = dirHandle?.name || 'Selected folder';

      const summary = {
        totalFiles: 0,
        totalFolders: 0,
        totalBytes: 0,
      };
      const topFiles: FolderItem[] = [];
      const topFolders: FolderItem[] = [];

      const rootSize = await this.scanDirectoryRecursive(
        dirHandle,
        '',
        summary,
        topFiles,
        topFolders
      );

      this.pushTop(topFolders, { path: this.folderRootName, size: rootSize }, 12);

      this.folderSummary = summary;
      this.largestFiles = [...topFiles].sort((a, b) => b.size - a.size);
      this.largestFolders = [...topFolders].sort((a, b) => b.size - a.size);

      this.folderStatus = 'done';
      this.folderMessage = `Scan complete for ${this.folderRootName}. This is the selected folder only, not the whole device.`;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        this.folderStatus = 'cancelled';
        this.folderMessage = 'Folder selection was cancelled.';
        return;
      }

      this.folderStatus = 'error';
      this.folderMessage =
        err?.message || 'Could not scan the selected folder.';
    }
  }

  clearFolderAnalysis(): void {
    this.folderRootName = '';
    this.folderSummary = {
      totalFiles: 0,
      totalFolders: 0,
      totalBytes: 0,
    };
    this.largestFiles = [];
    this.largestFolders = [];
    this.folderStatus = this.folderAnalysisSupported ? 'idle' : 'unsupported';
    this.folderMessage = this.folderAnalysisSupported
      ? 'Pick a folder such as Downloads, Videos, or Desktop to find the biggest files.'
      : 'Folder scanning is not available in this browser.';
  }

  formatBytes(value: number | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return 'Not available';
    }

    if (value === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let size = value;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex += 1;
    }

    const digits = unitIndex === 0 ? 0 : unitIndex === 1 ? 1 : 2;
    return `${size.toFixed(digits)} ${units[unitIndex]}`;
  }

  formatPercent(value: number | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return 'Not available';
    }
    return `${value}%`;
  }

  formatBatteryTime(seconds: number | null | undefined): string {
    if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
      return 'Not available';
    }

    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  }

  yesNo(value: boolean | null | undefined, yes = 'Yes', no = 'No'): string {
    if (value === null || value === undefined) return 'Not available';
    return value ? yes : no;
  }

  statusTone(score: number): 'good' | 'mid' | 'warn' {
    if (score >= 80) return 'good';
    if (score >= 60) return 'mid';
    return 'warn';
  }

  valueLabel(value: any): string {
    if (value === null || value === undefined || value === '') return 'Not available';
    if (typeof value === 'boolean') return value ? 'Available' : 'Limited';
    return String(value);
  }

  private createEmptySnapshot(): any {
    return {
      scannedAt: '',
      secureContext: false,
      online: true,
      deviceType: 'Unknown',
      os: 'Unknown',
      browser: 'Unknown',
      browserVersion: 'Not available',
      model: 'Not available',
      architecture: 'Not available',
      bitness: 'Not available',
      platformVersion: 'Not available',
      locale: 'Not available',
      timezone: 'Not available',
      touchPoints: 0,
      screen: {
        width: 0,
        height: 0,
        availWidth: 0,
        availHeight: 0,
        innerWidth: 0,
        innerHeight: 0,
        pixelRatio: 1,
        colorDepth: 0,
        orientation: 'Not available',
      },
      display: {
        screenWidth: 0,
        screenHeight: 0,
        viewportWidth: 0,
        viewportHeight: 0,
        pixelRatio: 1,
        colorDepth: 0,
        orientation: 'Not available',
      },
      hardware: {
        cores: null,
        memoryGb: null,
        gpuVendor: 'Not available',
        gpuRenderer: 'Not available',
      },
      input: {
        touchSupported: false,
        maxTouchPoints: 0,
        pointerHint: 'Not available',
        shareSupported: false,
        clipboardSupported: false,
        fullscreenSupported: false,
      },
      preferences: {
        theme: 'light',
        cookiesEnabled: false,
        localStorage: false,
        sessionStorage: false,
      },
      permissions: {
        geolocation: 'Limited',
        camera: 'Limited',
        microphone: 'Limited',
        notifications: 'Limited',
      },
      sensors: {
        motionSupported: false,
        orientationSupported: false,
        motionPermissionRequired: false,
        orientationPermissionRequired: false,
      },
      advanced: {
        uaBrands: 'Not available',
        uaPlatform: 'Not available',
        uaPlatformVersion: 'Not available',
        uaArchitecture: 'Not available',
        uaBitness: 'Not available',
        uaModel: 'Not available',
        uaMobile: 'Not available',
      },
      storage: {
        usage: null,
        quota: null,
        usagePct: null,
        persisted: null,
        note: 'Site/origin storage only — not full disk free space.',
      },
      network: {
        type: 'Not available',
        effectiveType: 'Not available',
        downlinkMbps: null,
        rttMs: null,
        saveData: null,
      },
      battery: {
        supported: false,
        levelPct: null,
        charging: null,
        chargingTime: null,
        dischargingTime: null,
      },
      support: {
        webgl: false,
        webgpu: false,
        serviceWorker: false,
        webAssembly: false,
        sharedArrayBuffer: false,
        crossOriginIsolated: false,
        fsAccess: false,
      },
    };
  }

  private async bindLiveSignals(): Promise<void> {
    if (typeof window === 'undefined') return;

    const refresh = () => {
      if (!this.loading) void this.refreshScan();
    };

    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener('resize', refresh);

    this.cleanupFns.push(() => window.removeEventListener('online', refresh));
    this.cleanupFns.push(() => window.removeEventListener('offline', refresh));
    this.cleanupFns.push(() => window.removeEventListener('resize', refresh));

    const nav = navigator as NavigatorLike;
    const connection = this.getConnection(nav);

    if (connection?.addEventListener) {
      connection.addEventListener('change', refresh);
      this.cleanupFns.push(() => connection.removeEventListener('change', refresh));
    }

    if (typeof nav.getBattery === 'function') {
      try {
        this.batteryManager = await nav.getBattery();
        const batteryRefresh = () => {
          if (!this.loading) void this.refreshScan();
        };

        [
          'chargingchange',
          'levelchange',
          'chargingtimechange',
          'dischargingtimechange',
        ].forEach((evt) => {
          this.batteryManager?.addEventListener?.(evt, batteryRefresh);
          this.cleanupFns.push(() =>
            this.batteryManager?.removeEventListener?.(evt, batteryRefresh)
          );
        });
      } catch {
        // ignore
      }
    }
  }

  private async readUaHints(nav: NavigatorLike): Promise<any> {
    const uaData = nav.userAgentData;
    if (!uaData) return null;

    let highEntropy: any = {};
    if (typeof uaData.getHighEntropyValues === 'function') {
      try {
        highEntropy = await uaData.getHighEntropyValues([
          'architecture',
          'bitness',
          'model',
          'platformVersion',
          'uaFullVersion',
        ]);
      } catch {
        highEntropy = {};
      }
    }

    return {
      brands: uaData.brands || [],
      mobile: !!uaData.mobile,
      platform: uaData.platform || '',
      ...highEntropy,
    };
  }

  private readScreen() {
    if (typeof window === 'undefined') {
      return {
        width: 0,
        height: 0,
        availWidth: 0,
        availHeight: 0,
        innerWidth: 0,
        innerHeight: 0,
        pixelRatio: 1,
        colorDepth: 0,
        orientation: 'Not available',
      };
    }

    return {
      width: window.screen?.width || 0,
      height: window.screen?.height || 0,
      availWidth: window.screen?.availWidth || 0,
      availHeight: window.screen?.availHeight || 0,
      innerWidth: window.innerWidth || 0,
      innerHeight: window.innerHeight || 0,
      pixelRatio: window.devicePixelRatio || 1,
      colorDepth: window.screen?.colorDepth || 0,
      orientation: window.screen?.orientation?.type || 'Not available',
    };
  }

  private readInput() {
    return {
      touchSupported:
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0),
      maxTouchPoints: navigator.maxTouchPoints || 0,
      pointerHint: this.getPointerHint(),
      shareSupported: this.hasShareSupport(),
      clipboardSupported: this.hasClipboardSupport(),
      fullscreenSupported: this.hasFullscreenSupport(),
    };
  }

  private readPreferences() {
    return {
      theme: this.getThemePreference(),
      cookiesEnabled: navigator.cookieEnabled,
      localStorage: this.hasLocalStorage(),
      sessionStorage: this.hasSessionStorage(),
    };
  }

  private readNetwork(nav: NavigatorLike) {
    const connection = this.getConnection(nav);

    return {
      type: this.cleanText(connection?.type),
      effectiveType: this.cleanText(connection?.effectiveType),
      downlinkMbps:
        typeof connection?.downlink === 'number' ? connection.downlink : null,
      rttMs: typeof connection?.rtt === 'number' ? connection.rtt : null,
      saveData:
        typeof connection?.saveData === 'boolean' ? connection.saveData : null,
    };
  }

  private async readStorage() {
    const result = {
      usage: null as number | null,
      quota: null as number | null,
      usagePct: null as number | null,
      persisted: null as boolean | null,
      note: 'Site/origin storage only — browsers do not expose full disk free space to normal web pages.',
    };

    const storageApi = (navigator as any)?.storage;

    if (storageApi?.estimate) {
      try {
        const estimate = await storageApi.estimate();
        result.usage =
          typeof estimate?.usage === 'number' ? estimate.usage : null;
        result.quota =
          typeof estimate?.quota === 'number' ? estimate.quota : null;

        if (result.usage !== null && result.quota && result.quota > 0) {
          result.usagePct = Math.min(
            100,
            Math.round((result.usage / result.quota) * 100)
          );
        }
      } catch {
        // ignore
      }
    }

    if (storageApi?.persisted) {
      try {
        result.persisted = await storageApi.persisted();
      } catch {
        // ignore
      }
    }

    return result;
  }

  private async readBattery(nav: NavigatorLike) {
    let battery = this.batteryManager;

    if (!battery && typeof nav.getBattery === 'function') {
      try {
        battery = await nav.getBattery();
        this.batteryManager = battery;
      } catch {
        battery = null;
      }
    }

    if (!battery) {
      return {
        supported: false,
        levelPct: null,
        charging: null,
        chargingTime: null,
        dischargingTime: null,
      };
    }

    return {
      supported: true,
      levelPct:
        typeof battery.level === 'number'
          ? Math.round(battery.level * 100)
          : null,
      charging:
        typeof battery.charging === 'boolean' ? battery.charging : null,
      chargingTime:
        Number.isFinite(battery.chargingTime) ? battery.chargingTime : null,
      dischargingTime:
        Number.isFinite(battery.dischargingTime)
          ? battery.dischargingTime
          : null,
    };
  }

  private async readPermissionsSnapshot() {
    return {
      geolocation: await this.readPermissionState('geolocation'),
      camera: await this.readPermissionState('camera'),
      microphone: await this.readPermissionState('microphone'),
      notifications: await this.readPermissionState('notifications'),
    };
  }

  private readSensorsSnapshot() {
    const w = typeof window !== 'undefined' ? (window as any) : null;

    return {
      motionSupported:
        !!w && ('DeviceMotionEvent' in w || 'ondevicemotion' in w),
      orientationSupported:
        !!w && ('DeviceOrientationEvent' in w || 'ondeviceorientation' in w),
      motionPermissionRequired:
        typeof w?.DeviceMotionEvent?.requestPermission === 'function',
      orientationPermissionRequired:
        typeof w?.DeviceOrientationEvent?.requestPermission === 'function',
    };
  }

  private async readPermissionState(name: string): Promise<string> {
    try {
      const perms = (navigator as any)?.permissions;
      if (!perms?.query) return 'Not supported';

      const result = await perms.query({ name } as any);
      return result?.state || 'Limited';
    } catch {
      if (name === 'notifications') {
        try {
          const notificationState = (window as any)?.Notification?.permission;
          return notificationState || 'Limited';
        } catch {
          return 'Limited';
        }
      }
      return 'Limited';
    }
  }

  private getGpuInfo(): { supported: boolean; vendor: string; renderer: string } {
    if (typeof document === 'undefined') {
      return {
        supported: false,
        vendor: 'Not available',
        renderer: 'Not available',
      };
    }

    const canvas = document.createElement('canvas');
    const gl: any =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');

    if (!gl) {
      return {
        supported: false,
        vendor: 'Not available',
        renderer: 'Not available',
      };
    }

    let vendor = 'Not available';
    let renderer = 'Not available';

    try {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        vendor =
          String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || vendor);
        renderer =
          String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || renderer);
      } else {
        vendor = String(gl.getParameter(gl.VENDOR) || vendor);
        renderer = String(gl.getParameter(gl.RENDERER) || renderer);
      }
    } catch {
      // ignore
    }

    return {
      supported: true,
      vendor,
      renderer,
    };
  }

  private getConnection(nav: NavigatorLike): NetworkLike | null {
    return nav.connection || nav.mozConnection || nav.webkitConnection || null;
  }

  private detectDeviceType(
    ua: string,
    mobileHint: boolean,
    viewportWidth: number,
    touchPoints: number
  ): string {
    const lower = ua.toLowerCase();

    if (/ipad|tablet|playbook|silk/i.test(lower)) return 'Tablet';
    if (/iphone|ipod/i.test(lower)) return 'Mobile';
    if (/android/i.test(lower) && /mobile/i.test(lower)) return 'Mobile';
    if (/android/i.test(lower) && !/mobile/i.test(lower)) return 'Tablet';

    if (/macintosh/i.test(lower) && touchPoints > 1) return 'Tablet';
    if (mobileHint) return viewportWidth >= 768 ? 'Tablet' : 'Mobile';
    if (viewportWidth <= 767 && touchPoints > 0) return 'Mobile';
    if (viewportWidth <= 1024 && touchPoints > 0) return 'Tablet';

    return 'Desktop';
  }

  private detectOs(ua: string, platformHint: string): string {
    const source = `${platformHint} ${ua}`.toLowerCase();

    if (source.includes('windows')) return 'Windows';
    if (source.includes('android')) return 'Android';
    if (source.includes('iphone') || source.includes('ipad') || source.includes('ios')) {
      return 'iOS / iPadOS';
    }
    if (source.includes('cros')) return 'ChromeOS';
    if (source.includes('mac os') || source.includes('macintosh') || source.includes('macos')) {
      return 'macOS';
    }
    if (source.includes('linux')) return 'Linux';

    return this.cleanText(platformHint, 'Unknown');
  }

  private detectBrowser(
    ua: string,
    uaHints: any
  ): { name: string; version: string } {
    const uaFullVersion = this.cleanText(uaHints?.uaFullVersion, '');

    if (/edg\//i.test(ua)) {
      return {
        name: 'Microsoft Edge',
        version: this.matchVersion(ua, /Edg\/([\d.]+)/i, uaFullVersion),
      };
    }

    if (/opr\//i.test(ua) || /opera/i.test(ua)) {
      return {
        name: 'Opera',
        version: this.matchVersion(ua, /(?:OPR|Opera)\/([\d.]+)/i, uaFullVersion),
      };
    }

    if (/chrome\//i.test(ua) && !/edg\//i.test(ua) && !/opr\//i.test(ua)) {
      return {
        name: 'Chrome',
        version: this.matchVersion(ua, /Chrome\/([\d.]+)/i, uaFullVersion),
      };
    }

    if (/firefox\//i.test(ua)) {
      return {
        name: 'Firefox',
        version: this.matchVersion(ua, /Firefox\/([\d.]+)/i, uaFullVersion),
      };
    }

    if (/safari\//i.test(ua) && /version\//i.test(ua)) {
      return {
        name: 'Safari',
        version: this.matchVersion(ua, /Version\/([\d.]+)/i, uaFullVersion),
      };
    }

    const brands = Array.isArray(uaHints?.brands) ? uaHints.brands : [];
    const brand =
      brands.find((b: any) => typeof b?.brand === 'string' && !/not/i.test(b.brand))
        ?.brand || 'Browser';

    return {
      name: brand,
      version: uaFullVersion || 'Not available',
    };
  }

  private matchVersion(ua: string, regex: RegExp, fallback: string): string {
    const match = ua.match(regex);
    return match?.[1] || fallback || 'Not available';
  }

  private cleanText(value: any, fallback = 'Not available'): string {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
  }

  private getThemePreference(): 'light' | 'dark' {
    if (typeof window === 'undefined' || !window.matchMedia) return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private getPointerHint(): string {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return 'Not available';
    }

    if (window.matchMedia('(pointer: coarse)').matches) return 'Touch';
    if (window.matchMedia('(pointer: fine)').matches) return 'Mouse';
    return 'Not available';
  }

  private hasClipboardSupport(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.clipboard;
  }

  private hasFullscreenSupport(): boolean {
    return typeof document !== 'undefined' && !!document.documentElement?.requestFullscreen;
  }

  private hasShareSupport(): boolean {
    return typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function';
  }

  private hasLocalStorage(): boolean {
    try {
      const key = '__ds_local_test__';
      localStorage.setItem(key, '1');
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  private hasSessionStorage(): boolean {
    try {
      const key = '__ds_session_test__';
      sessionStorage.setItem(key, '1');
      sessionStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  private computeHealthScore(snapshot: any): number {
    let score = 78;

    const mem = snapshot.hardware.memoryGb as number | null;
    const cores = snapshot.hardware.cores as number | null;
    const net = snapshot.network.effectiveType as string;
    const battery = snapshot.battery.levelPct as number | null;

    if (snapshot.secureContext) score += 2;
    else score -= 4;

    if (mem !== null) {
      if (mem >= 16) score += 10;
      else if (mem >= 8) score += 7;
      else if (mem >= 4) score += 2;
      else score -= 12;
    }

    if (cores !== null) {
      if (cores >= 12) score += 9;
      else if (cores >= 8) score += 7;
      else if (cores >= 4) score += 3;
      else score -= 10;
    }

    if (snapshot.support.webgl) score += 4;
    else score -= 10;

    if (net === '4g') score += 3;
    if (net === '3g') score -= 5;
    if (net === '2g' || net === 'slow-2g') score -= 12;

    if (snapshot.network.saveData === true) score -= 5;

    if (
      snapshot.battery.supported &&
      battery !== null &&
      battery < 20 &&
      snapshot.battery.charging === false
    ) {
      score -= 6;
    }

    return Math.max(45, Math.min(98, score));
  }

  private computeDeviceTier(snapshot: any): DeviceTier {
    const mem = snapshot.hardware.memoryGb ?? 0;
    const cores = snapshot.hardware.cores ?? 0;

    if (mem >= 8 || cores >= 8) return 'power';
    if (mem >= 4 || cores >= 4) return 'balanced';
    return 'entry';
  }

  private getProfileLabel(tier: DeviceTier): string {
    if (tier === 'power') return 'Power-ready';
    if (tier === 'balanced') return 'Balanced device';
    return 'Light-workflow mode';
  }

  private buildReadinessMessage(snapshot: any, tier: DeviceTier): string {
    const slowNetwork =
      snapshot.network.effectiveType === '2g' ||
      snapshot.network.effectiveType === 'slow-2g' ||
      snapshot.network.effectiveType === '3g';

    if (tier === 'power') {
      return slowNetwork
        ? 'This device looks strong, but the current network may slow downloads or online tasks.'
        : 'This device looks well suited for bigger browser workflows, medium media jobs, and heavier multi-tool sessions.';
    }

    if (tier === 'balanced') {
      return 'This device should handle most daily browser tools comfortably. Keep long exports and very large batches moderate.';
    }

    return 'This device is better for lighter workflows. Use smaller batches, shorter media jobs, and close other heavy tabs first.';
  }

  private buildWorkloadGuide(snapshot: any, tier: DeviceTier): WorkloadCard[] {
    if (tier === 'power') {
      return [
        {
          icon: '🧾',
          title: 'PDF workflows',
          body: 'Comfortable with larger merge, split, compress, and OCR sessions in the browser.',
        },
        {
          icon: '🖼️',
          title: 'Image batches',
          body: 'Good fit for bigger image sets, higher resolutions, and multi-step edits.',
        },
        {
          icon: '🎬',
          title: 'Video work',
          body: 'Best suited for short-to-medium browser exports, smoother previews, and 1080p-friendly workflows.',
        },
        {
          icon: '🎧',
          title: 'Audio processing',
          body: 'Should handle longer trims, joins, and format conversions smoothly.',
        },
      ];
    }

    if (tier === 'balanced') {
      return [
        {
          icon: '🧾',
          title: 'PDF workflows',
          body: 'Great for normal day-to-day document tasks and medium document sizes.',
        },
        {
          icon: '🖼️',
          title: 'Image batches',
          body: 'Best with moderate image batches and sensible export quality.',
        },
        {
          icon: '🎬',
          title: 'Video work',
          body: 'Use short clips, moderate effects, and avoid too many simultaneous exports.',
        },
        {
          icon: '🎧',
          title: 'Audio processing',
          body: 'Audio trimming, joining, and extraction should work well in typical jobs.',
        },
      ];
    }

    return [
      {
        icon: '🧾',
        title: 'PDF workflows',
        body: 'Prefer smaller files and shorter sessions for a smoother experience.',
      },
      {
        icon: '🖼️',
        title: 'Image batches',
        body: 'Use fewer images at a time and avoid very large resolutions where possible.',
      },
      {
        icon: '🎬',
        title: 'Video work',
        body: 'Keep jobs short, choose lighter settings, and avoid background-heavy editing.',
      },
      {
        icon: '🎧',
        title: 'Audio processing',
        body: 'Audio tools should still be practical, especially for shorter tracks and simple edits.',
      },
    ];
  }

  private buildTips(snapshot: any, tier: DeviceTier): TipCard[] {
    const tips: TipCard[] = [
      {
        tone: 'good',
        icon: '🔒',
        title: 'Local-first device check',
        body: 'This page inspects browser-exposed device signals locally and lets the user export a report safely.',
      },
    ];

    if (!snapshot.secureContext) {
      tips.push({
        tone: 'warn',
        icon: '🌐',
        title: 'Use HTTPS or localhost',
        body: 'Some browser signals are hidden outside secure contexts, so production should run under HTTPS for the best results.',
      });
    }

    if ((snapshot.hardware.memoryGb ?? 0) > 0 && snapshot.hardware.memoryGb <= 4) {
      tips.push({
        tone: 'warn',
        icon: '🧠',
        title: 'Low-memory mode',
        body: 'Close unused tabs, reduce export quality, and split big media jobs into smaller parts for better stability.',
      });
    }

    if ((snapshot.hardware.cores ?? 0) > 0 && snapshot.hardware.cores <= 4) {
      tips.push({
        tone: 'info',
        icon: '⚙️',
        title: 'Keep heavy work focused',
        body: 'Run one demanding browser task at a time instead of multiple large conversions together.',
      });
    }

    if (
      snapshot.network.effectiveType === '2g' ||
      snapshot.network.effectiveType === 'slow-2g' ||
      snapshot.network.effectiveType === '3g'
    ) {
      tips.push({
        tone: 'warn',
        icon: '📶',
        title: 'Network looks limited',
        body: 'Prefer smaller uploads, lower-bitrate previews, and compressed downloads while the connection is slow.',
      });
    }

    if (snapshot.network.saveData === true) {
      tips.push({
        tone: 'info',
        icon: '💾',
        title: 'Data saver is on',
        body: 'Use lighter assets, reduced preview quality, and smaller downloads to match the user’s data preference.',
      });
    }

    if (
      snapshot.battery.supported &&
      snapshot.battery.levelPct !== null &&
      snapshot.battery.levelPct < 20 &&
      snapshot.battery.charging === false
    ) {
      tips.push({
        tone: 'warn',
        icon: '🔋',
        title: 'Battery is low',
        body: 'Plug in before long jobs such as video export, big uploads, or large folder scans.',
      });
    }

    if (snapshot.hardware.gpuRenderer === 'Not available') {
      tips.push({
        tone: 'info',
        icon: '🎛️',
        title: 'GPU details are limited',
        body: 'Some browsers hide graphics details for privacy. Use lighter preview effects as the safest default.',
      });
    }

    tips.push({
      tone: tier === 'entry' ? 'warn' : 'info',
      icon: '🗂️',
      title: 'Find large files faster',
      body: this.folderAnalysisSupported
        ? 'Use the folder analyzer below on Downloads, Videos, or Desktop to locate the biggest files in the selected folder.'
        : 'Use your operating system storage settings to inspect installed apps and large files, because this browser cannot access system-wide app storage.',
    });

    return tips.slice(0, 8);
  }

  private buildAnalysisDashboard(): void {
    const performance = this.computePerformanceScore();
    const storage = this.computeStorageScore();
    const network = this.computeNetworkScore();
    const compatibility = this.computeCompatibilityScore();
    const mobility = this.computeMobilityScore();
    const privacy = this.computePrivacyScore();

    this.analysisMetrics = [
      { key: 'performance', label: 'Performance', icon: '⚡', score: performance },
      { key: 'storage', label: 'Storage', icon: '💾', score: storage },
      { key: 'network', label: 'Network', icon: '📶', score: network },
      { key: 'compatibility', label: 'Compatibility', icon: '🧩', score: compatibility },
      { key: 'mobility', label: 'Mobility', icon: '📱', score: mobility },
      { key: 'privacy', label: 'Privacy', icon: '🔒', score: privacy },
    ];

    const geometry = this.buildRadarGeometry(this.analysisMetrics);
    this.radarAxes = geometry.axes;
    this.radarRingPoints = geometry.rings;
    this.radarPolygonPoints = geometry.points;

    const lowest = [...this.analysisMetrics].sort((a, b) => a.score - b.score);
    const highest = [...this.analysisMetrics].sort((a, b) => b.score - a.score);

    this.analysisNotes = [
      {
        tone: 'good',
        icon: highest[0]?.icon || '✅',
        title: `${highest[0]?.label || 'Best area'} is your strongest area`,
        body: `Current score: ${highest[0]?.score ?? 0}/100. This is where the device looks most comfortable right now.`,
      },
      {
        tone: lowest[0]?.score < 60 ? 'warn' : 'info',
        icon: lowest[0]?.icon || '⚠️',
        title: `${lowest[0]?.label || 'Attention area'} needs the most attention`,
        body: `Current score: ${lowest[0]?.score ?? 0}/100. This is the first place to optimize for a smoother experience.`,
      },
      {
        tone: this.healthScore >= 80 ? 'good' : this.healthScore >= 65 ? 'info' : 'warn',
        icon: '📊',
        title: 'Overall device confidence',
        body: `Readiness is ${this.healthScore}/100. ${this.readinessMessage}`,
      },
    ];
  }

  private computePerformanceScore(): number {
    let score = 45;

    const cores = this.snapshot.hardware.cores ?? 0;
    const mem = this.snapshot.hardware.memoryGb ?? 0;

    if (cores >= 12) score += 30;
    else if (cores >= 8) score += 22;
    else if (cores >= 4) score += 14;
    else if (cores > 0) score += 6;

    if (mem >= 16) score += 25;
    else if (mem >= 8) score += 18;
    else if (mem >= 4) score += 10;
    else if (mem > 0) score += 4;

    if (this.snapshot.support.webgl) score += 10;
    if (this.snapshot.support.webAssembly) score += 8;

    return Math.max(20, Math.min(100, score));
  }

  private computeStorageScore(): number {
    let score = 55;

    if (this.snapshot.storage.usagePct !== null) {
      score = Math.max(20, 100 - this.snapshot.storage.usagePct);
    }

    if (this.snapshot.storage.persisted === true) score += 8;
    if (this.snapshot.preferences.localStorage) score += 6;
    if (this.snapshot.preferences.sessionStorage) score += 6;

    return Math.max(20, Math.min(100, score));
  }

  private computeNetworkScore(): number {
    if (!this.snapshot.online) return 15;

    let score = 55;
    const effectiveType = this.snapshot.network.effectiveType;
    const downlink = this.snapshot.network.downlinkMbps ?? 0;
    const rtt = this.snapshot.network.rttMs ?? null;

    if (effectiveType === '4g') score += 22;
    else if (effectiveType === '3g') score += 5;
    else if (effectiveType === '2g' || effectiveType === 'slow-2g') score -= 18;

    if (downlink >= 30) score += 14;
    else if (downlink >= 10) score += 8;
    else if (downlink >= 3) score += 3;
    else if (downlink > 0) score -= 5;

    if (rtt !== null) {
      if (rtt <= 60) score += 8;
      else if (rtt <= 120) score += 3;
      else if (rtt >= 300) score -= 10;
    }

    if (this.snapshot.network.saveData === true) score -= 8;

    return Math.max(10, Math.min(100, score));
  }

  private computeCompatibilityScore(): number {
    const supportFlags = Object.values(this.snapshot.support || {});
    const total = supportFlags.length || 1;
    const supported = supportFlags.filter(Boolean).length;
    return Math.round((supported / total) * 100);
  }

  private computeMobilityScore(): number {
    let score = 40;

    if (this.snapshot.deviceType === 'Mobile' || this.snapshot.deviceType === 'Tablet') {
      score += 18;
    }

    if (this.snapshot.input.touchSupported) score += 14;
    if (this.snapshot.input.shareSupported) score += 8;
    if (this.snapshot.battery.supported) score += 12;
    if (this.snapshot.battery.charging === true) score += 4;
    if (
      this.snapshot.battery.supported &&
      this.snapshot.battery.levelPct !== null &&
      this.snapshot.battery.levelPct < 20 &&
      this.snapshot.battery.charging === false
    ) {
      score -= 10;
    }

    return Math.max(20, Math.min(100, score));
  }

  private computePrivacyScore(): number {
    let score = this.snapshot.secureContext ? 75 : 48;

    if (this.snapshot.permissions.geolocation === 'granted') score += 5;
    if (this.snapshot.permissions.camera === 'granted') score += 4;
    if (this.snapshot.permissions.microphone === 'granted') score += 4;
    if (this.snapshot.permissions.notifications === 'denied') score += 2;
    if (this.snapshot.preferences.cookiesEnabled) score += 3;

    return Math.max(20, Math.min(100, score));
  }

  private buildRadarGeometry(metrics: AnalysisMetric[]) {
    const center = 110;
    const radius = 82;
    const labelRadius = 101;
    const steps = [25, 50, 75, 100];

    const axes = metrics.map((metric, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / metrics.length;
      const x = center + radius * Math.cos(angle);
      const y = center + radius * Math.sin(angle);
      const lx = center + labelRadius * Math.cos(angle);
      const ly = center + labelRadius * Math.sin(angle);

      return {
        label: metric.label,
        icon: metric.icon,
        x,
        y,
        lx,
        ly,
        score: metric.score,
      };
    });

    const rings = steps.map((step) =>
      metrics
        .map((_, index) => {
          const angle = -Math.PI / 2 + (index * 2 * Math.PI) / metrics.length;
          const r = (radius * step) / 100;
          const x = center + r * Math.cos(angle);
          const y = center + r * Math.sin(angle);
          return `${x},${y}`;
        })
        .join(' ')
    );

    const points = metrics
      .map((metric, index) => {
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / metrics.length;
        const r = (radius * metric.score) / 100;
        const x = center + r * Math.cos(angle);
        const y = center + r * Math.sin(angle);
        return `${x},${y}`;
      })
      .join(' ');

    return { axes, rings, points };
  }

  private async scanDirectoryRecursive(
    dirHandle: any,
    path: string,
    summary: { totalFiles: number; totalFolders: number; totalBytes: number },
    topFiles: FolderItem[],
    topFolders: FolderItem[]
  ): Promise<number> {
    let directoryTotal = 0;

    for await (const [name, entry] of dirHandle.entries()) {
      const currentPath = path ? `${path}/${name}` : name;

      if (entry.kind === 'file') {
        summary.totalFiles += 1;

        if (summary.totalFiles > this.maxFolderScanFiles) {
          throw new Error(
            `Stopped after ${this.maxFolderScanFiles.toLocaleString()} files to keep the browser responsive. Choose a smaller folder for a deeper scan.`
          );
        }

        const file = await entry.getFile();
        const size = file?.size || 0;

        summary.totalBytes += size;
        directoryTotal += size;

        this.pushTop(topFiles, { path: currentPath, size }, 12);
      } else if (entry.kind === 'directory') {
        summary.totalFolders += 1;
        const childTotal = await this.scanDirectoryRecursive(
          entry,
          currentPath,
          summary,
          topFiles,
          topFolders
        );
        directoryTotal += childTotal;
        this.pushTop(topFolders, { path: currentPath, size: childTotal }, 12);
      }
    }

    return directoryTotal;
  }

  private pushTop(bucket: FolderItem[], item: FolderItem, limit = 12): void {
    if (!item.size) return;
    bucket.push(item);
    bucket.sort((a, b) => b.size - a.size);
    if (bucket.length > limit) {
      bucket.length = limit;
    }
  }

  private timestampForFile(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');

    return [
      now.getFullYear(),
      pad(now.getMonth() + 1),
      pad(now.getDate()),
      '-',
      pad(now.getHours()),
      pad(now.getMinutes()),
      pad(now.getSeconds()),
    ].join('');
  }
}