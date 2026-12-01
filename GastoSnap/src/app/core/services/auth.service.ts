import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Preferences } from '@capacitor/preferences';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
}

export interface AuthResponse {
  mensaje: string;
  token: string;
  usuario: Usuario;
}

const TOKEN_KEY = 'gastosnap_token';
const USER_KEY = 'gastosnap_usuario';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = `${environment.apiUrl}/auth`;
  private tokenCache: string | null = null;
  private usuarioCache: Usuario | null = null;

  constructor(private http: HttpClient) {}

  async cargarSesion(): Promise<boolean> {
    const { value: token } = await Preferences.get({ key: TOKEN_KEY });
    const { value: userStr } = await Preferences.get({ key: USER_KEY });
    this.tokenCache = token;
    this.usuarioCache = userStr ? JSON.parse(userStr) : null;
    return !!this.tokenCache;
  }

  registro(datos: { nombre: string; correo: string; password: string }): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/registro`, datos).pipe(
      tap((res) => this.guardarSesion(res.token, res.usuario))
    );
  }

  login(datos: { correo: string; password: string }): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, datos).pipe(
      tap((res) => this.guardarSesion(res.token, res.usuario))
    );
  }

  private async guardarSesion(token: string, usuario: Usuario): Promise<void> {
    this.tokenCache = token;
    this.usuarioCache = usuario;
    await Preferences.set({ key: TOKEN_KEY, value: token });
    await Preferences.set({ key: USER_KEY, value: JSON.stringify(usuario) });
  }

  async logout(): Promise<void> {
    this.tokenCache = null;
    this.usuarioCache = null;
    await Preferences.remove({ key: TOKEN_KEY });
    await Preferences.remove({ key: USER_KEY });
  }

  async getToken(): Promise<string | null> {
    if (this.tokenCache) {
      return this.tokenCache;
    }
    const { value } = await Preferences.get({ key: TOKEN_KEY });
    this.tokenCache = value;
    return this.tokenCache;
  }

  getUsuario(): Usuario | null {
    return this.usuarioCache;
  }

  async estaAutenticado(): Promise<boolean> {
    const token = await this.getToken();
    return !!token;
  }
}