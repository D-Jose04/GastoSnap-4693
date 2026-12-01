import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import {
  AlertController,
  IonicModule,
  LoadingController,
  ToastController
} from '@ionic/angular';
import { AuthService, Usuario } from '../core/services/auth.service';
import { Gasto, GastosService } from '../core/services/gastos.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IonicModule],
})
export class HomePage {
  readonly ultimosCuatroCarne = '4693';

  usuario: Usuario | null = null;
  gastos: Gasto[] = [];
  categoriaSeleccionada = 'Todas';
  categoriasFiltro: string[] = [
    'Todas',
    'Alimentación',
    'Transporte',
    'Servicios',
    'Entretenimiento',
    'Otros'
  ];

  cargando = false;

  constructor(
    private gastosService: GastosService,
    private authService: AuthService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ionViewWillEnter(): void {
    this.usuario = this.authService.getUsuario();
    this.cargarGastos();
  }

  get gastosFiltrados(): Gasto[] {
    if (this.categoriaSeleccionada === 'Todas') {
      return this.gastos;
    }
    return this.gastos.filter((g) => g.categoria === this.categoriaSeleccionada);
  }

  get totalAcumulado(): number {
    const suma = this.gastosFiltrados.reduce((acc, g) => acc + Number(g.monto || 0), 0);
    return Math.round(suma * 100) / 100;
  }

  obtenerUrlFoto(gasto: Gasto): string | null {
    if (gasto.fotoUrl) {
      return gasto.fotoUrl;
    }
    if (gasto.foto) {
      return `${environment.apiUrl}${gasto.foto.startsWith('/') ? '' : '/'}${gasto.foto}`;
    }
    return null;
  }

  async cargarGastos(): Promise<void> {
    this.cargando = true;
    const loading = await this.loadingCtrl.create({
      message: 'Cargando gastos...'
    });
    await loading.present();

    this.gastosService.obtenerGastos().subscribe({
      next: async (data) => {
        this.gastos = Array.isArray(data) ? data : [];
        this.cargando = false;
        await loading.dismiss();
      },
      error: async (err) => {
        this.cargando = false;
        await loading.dismiss();
        if (err?.status === 401) {
          await this.authService.logout();
          this.router.navigate(['/login'], { replaceUrl: true });
          return;
        }
        const msg = err?.error?.mensaje || 'No se pudieron cargar los gastos.';
        await this.mostrarToast(msg, 'danger');
      }
    });
  }

  onCambioCategoria(): void {
    // gastosFiltrados y totalAcumulado se recalculan automáticamente
  }

  async confirmarEliminar(gasto: Gasto): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Confirmar eliminación',
      message: `¿Deseas eliminar el gasto "${gasto.descripcion}" por Q${Number(gasto.monto).toFixed(2)}?`,
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            void this.eliminarGasto(gasto.id);
          }
        }
      ]
    });

    await alert.present();
  }

  private async eliminarGasto(id: number): Promise<void> {
    const loading = await this.loadingCtrl.create({
      message: 'Eliminando gasto...'
    });
    await loading.present();

    this.gastosService.eliminarGasto(id).subscribe({
      next: async (res) => {
        await loading.dismiss();
        this.gastos = this.gastos.filter((g) => g.id !== id);
        await this.mostrarToast(res.mensaje || 'Gasto eliminado.', 'success');
      },
      error: async (err) => {
        await loading.dismiss();
        const msg = err?.error?.mensaje || 'No se pudo eliminar el gasto.';
        await this.mostrarToast(msg, 'danger');
      }
    });
  }

  async cerrarSesion(): Promise<void> {
    await this.authService.logout();
    await this.mostrarToast('Sesión cerrada.', 'success');
    this.router.navigate(['/login'], { replaceUrl: true });
  }

  irANuevoGasto(): void {
    this.router.navigate(['/nuevo-gasto']);
  }

  private async mostrarToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2500,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}