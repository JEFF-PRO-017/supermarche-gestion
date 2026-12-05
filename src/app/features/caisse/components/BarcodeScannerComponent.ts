import {
  Component, inject, OnInit, OnDestroy,
  ViewChild, ElementRef, signal, effect, untracked, NgZone
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { ScanService } from '../../../core/services/ScanService';

declare const BarcodeDetector: any;

@Component({
  selector: 'app-barcode-scanner',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="scan-box rounded overflow-hidden position-relative bg-dark" [class.ok]="flash()">

      <video #videoEl [style.display]="active() ? 'block' : 'none'"
             class="w-100 h-100" style="object-fit:cover" playsinline muted autoplay></video>

      @if (active()) {
        <div class="position-absolute top-50 start-50 translate-middle"
             style="width:60%;aspect-ratio:3/1;border:2px solid rgba(255,255,255,.7);border-radius:4px;pointer-events:none">
          <div class="position-absolute start-0 end-0"
               style="height:2px;background:rgba(255,80,80,.8);animation:scanline 1.5s ease-in-out infinite"></div>
        </div>

        @if (torchDisponible()) {
          <button class="btn position-absolute top-0 end-0 m-2"
                  style="min-width:44px;min-height:44px"
                  [class.btn-warning]="torchActive()" [class.btn-outline-light]="!torchActive()"
                  (click)="toggleTorch()" title="Lampe torche">
            <i class="fa-solid fa-bolt"></i>
          </button>
        }

        <span class="badge position-absolute bottom-0 start-0 m-2"
              [class.bg-success]="moteur() === 'natif'" [class.bg-secondary]="moteur() === 'zxing'">
          {{ moteur() === 'natif' ? 'Natif' : 'ZXing' }}
        </span>
      }

      @if (!active() && !erreur()) {
        <div class="d-flex flex-column align-items-center justify-content-center text-white-50 h-100 gap-2 p-3">
          <span class="spinner-border spinner-border-sm"></span>
          <small>Démarrage de la caméra…</small>
        </div>
      }

      @if (erreur()) {
        <div class="position-absolute top-0 start-0 end-0 bottom-0 d-flex flex-column align-items-center
                    justify-content-center bg-dark bg-opacity-75 text-danger small text-center p-2 gap-2">
          <div><i class="fa-solid fa-triangle-exclamation me-1"></i>{{ erreur() }}</div>
          <button class="btn btn-light btn-sm" (click)="demarrer()">Réessayer</button>
        </div>
      }
    </div>

    @if (cameras().length > 1 && active()) {
      <select class="form-select mt-1" [value]="selectedCamera()" (change)="changerCamera($event)">
        @for (cam of cameras(); track cam.deviceId) {
          <option [value]="cam.deviceId">{{ cam.label || 'Caméra ' + ($index + 1) }}</option>
        }
      </select>
    }
  `,
  styles: [`
    .scan-box { aspect-ratio: 4/3; max-height: 240px; border: 3px solid transparent; transition: border-color .15s; }
    .scan-box.ok { border-color: #198754; }
    @keyframes scanline { 0%{top:10%} 50%{top:85%} 100%{top:10%} }
  `],
})
export class BarcodeScannerComponent implements OnInit, OnDestroy {

  private scanSv = inject(ScanService);
  private zone = inject(NgZone);

  @ViewChild('videoEl', { static: true }) videoEl!: ElementRef<HTMLVideoElement>;

  active = signal(false);
  erreur = signal('');
  cameras = signal<MediaDeviceInfo[]>([]);
  selectedCamera = signal('');
  torchDisponible = signal(false);
  torchActive = signal(false);
  moteur = signal<'natif' | 'zxing'>('zxing');
  flash = signal(false);

  private stopped = false;
  private demarrage = false;
  private controls: IScannerControls | null = null;
  private nativeLoop: number | null = null;
  private nativeDetector: any = null;
  private mediaStream: MediaStream | null = null;

  // Lecteur de secours : codes-barres ET QR (l'ancien ne lisait que les QR)
  private reader = new BrowserMultiFormatReader(new Map<DecodeHintType, any>([
    [DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8, BarcodeFormat.QR_CODE,
    ]],
    [DecodeHintType.TRY_HARDER, true],
  ]));

  constructor() {
    if (typeof BarcodeDetector !== 'undefined') {
      try {
        this.nativeDetector = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8'] });
        this.moteur.set('natif');
      } catch { this.nativeDetector = null; }
    }
    effect(() => {
      const mode = this.scanSv.mode();
      untracked(() => mode === 'camera' ? this.demarrer() : this.arreter());
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void { if (this.scanSv.mode() === 'camera') this.demarrer(); }
  ngOnDestroy(): void { this.arreter(); }

  async demarrer(): Promise<void> {
    if (this.demarrage || this.controls || this.nativeLoop !== null) return;
    this.demarrage = true;
    this.stopped = false;
    this.erreur.set('');
    try {
      await (this.nativeDetector ? this.demarrerNatif() : this.demarrerZxing());
      if (this.stopped || this.scanSv.mode() !== 'camera') { this.arreter(); return; }  // mode changé pendant le démarrage
      this.active.set(true);
      await this.listerCameras();
    } catch (e: any) {
      this.arreter();
      this.erreur.set(/ermission|NotAllowed/i.test(`${e?.name} ${e?.message}`) ? 'Accès caméra refusé' : 'Caméra indisponible');
    } finally {
      this.demarrage = false;
    }
  }

  private flux(): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: this.selectedCamera() ? { exact: this.selectedCamera() } : undefined,
        facingMode: this.selectedCamera() ? undefined : { ideal: 'environment' },
        width: { ideal: 1280 }, height: { ideal: 720 },
      }
    });
  }

  private signaler(code: string): void {
    this.scanSv.emitFromCamera(code);
    this.flash.set(true);
    setTimeout(() => this.flash.set(false), 250);
  }

  private async demarrerNatif(): Promise<void> {
    this.mediaStream = await this.flux();
    const video = this.videoEl.nativeElement;
    video.srcObject = this.mediaStream;
    await video.play();

    const track = this.mediaStream.getVideoTracks()[0];
    this.torchDisponible.set(!!(track.getCapabilities?.() as any)?.torch);

    this.zone.runOutsideAngular(() => {
      let dernier = 0;
      const boucle = async (t: number) => {
        if (!this.nativeDetector || !this.mediaStream) return;
        if (t - dernier > 120) {                       // ~8 analyses/s : suffisant et léger pour la tablette
          dernier = t;
          try {
            const [code] = await this.nativeDetector.detect(video);
            if (code) this.zone.run(() => this.signaler(code.rawValue));
          } catch { /* image non décodable */ }
        }
        this.nativeLoop = requestAnimationFrame(boucle);
      };
      this.nativeLoop = requestAnimationFrame(boucle);
    });
  }

  private async demarrerZxing(): Promise<void> {
    this.mediaStream = await this.flux();
    const video = this.videoEl.nativeElement;
    video.srcObject = this.mediaStream;

    if (video.readyState < 1) {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Erreur chargement vidéo'));
      });
    }
    await video.play();

    const track = this.mediaStream.getVideoTracks()[0];
    this.torchDisponible.set(!!(track.getCapabilities?.() as any)?.torch);

    this.controls = await this.reader.decodeFromStream(this.mediaStream, video, (result) => {
      if (this.stopped || !result) return;
      this.signaler(result.getText());
    });
  }

  private async listerCameras(): Promise<void> {
    try {
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      this.cameras.set(devs);
      if (!this.selectedCamera()) {
        const cur = this.mediaStream?.getVideoTracks()[0]?.getSettings().deviceId;
        this.selectedCamera.set(cur ?? devs[0]?.deviceId ?? '');
      }
    } catch { /* liste facultative */ }
  }

  arreter(): void {
    this.stopped = true;
    if (this.nativeLoop !== null) { cancelAnimationFrame(this.nativeLoop); this.nativeLoop = null; }
    this.mediaStream?.getTracks().forEach(t => t.stop());
    this.mediaStream = null;
    this.controls?.stop();
    this.controls = null;
    const video = this.videoEl?.nativeElement;
    if (video) video.srcObject = null;
    this.active.set(false);
    this.torchDisponible.set(false);
    this.torchActive.set(false);
  }

  async changerCamera(event: Event): Promise<void> {
    this.selectedCamera.set((event.target as HTMLSelectElement).value);
    this.arreter();
    await this.demarrer();
  }

  async toggleTorch(): Promise<void> {
    if (!this.mediaStream) return;
    const track = this.mediaStream.getVideoTracks()[0];
    const newState = !this.torchActive();
    try {
      await (track as any).applyConstraints({ advanced: [{ torch: newState }] });
      this.torchActive.set(newState);
    } catch {
      this.torchDisponible.set(false);
    }
  }
}