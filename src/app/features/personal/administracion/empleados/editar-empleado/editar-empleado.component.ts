import { ChangeDetectorRef, Component, Inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { EmpleadoAdministrado } from '../../models/empleado-administrado.model';
import { Rol } from '../../models/rol.model';
import { AdministracionService } from '../../administracion.service';

const CONTRASENA_SEGURA = /(?=.*\d)(?=.*[\W_]).{8,}/;

@Component({
  selector: 'app-editar-empleado',
  standalone: true,
  imports: [FormsModule, MatDialogModule],
  templateUrl: './editar-empleado.component.html',
  styleUrl: './editar-empleado.component.css',
})
export class EditarEmpleadoComponent implements OnInit {
  empleado: EmpleadoAdministrado = { nombre: '', apellido: '', usuarioLogin: '', contrasenaHash: '', rol: null };
  roles: Rol[] = [];
  isSaving = false;
  ocultarPassword = true;
  intentoGuardar = false;
  error = '';

  constructor(
    private readonly dialogRef: MatDialogRef<EditarEmpleadoComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { empleado: EmpleadoAdministrado | null },
    private readonly gerenteService: AdministracionService,
    private readonly cdRef: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (this.data?.empleado) {
      this.empleado = structuredClone(this.data.empleado);
      this.empleado.contrasenaHash = '';
    }
    this.gerenteService.listarRoles().subscribe(r => {
      this.roles = (r || []).filter(rol => rol.idRol !== 1 || this.empleado.rol?.idRol === 1);
      this.cdRef.detectChanges();
    });
  }

  get esCargoFijo(): boolean {
    return ['Administrador', 'Sistema'].includes(this.empleado.rol?.nombreRol ?? '');
  }

  get cambiaContrasena(): boolean {
    return !!this.empleado.contrasenaHash;
  }

  get contrasenaValida(): boolean {
    return CONTRASENA_SEGURA.test(this.empleado.contrasenaHash ?? '');
  }

  get iniciales(): string {
    return `${this.empleado.nombre?.trim()[0] ?? ''}${this.empleado.apellido?.trim()[0] ?? ''}`.toUpperCase() || '?';
  }

  cancelar() {
    this.dialogRef.close(false);
  }

  guardar() {
    if (this.isSaving) return;
    this.intentoGuardar = true;
    this.error = '';

    const { nombre, apellido, usuarioLogin, rol } = this.empleado;
    if (!nombre?.trim() || !apellido?.trim() || !usuarioLogin?.trim() || !rol) {
      this.error = 'Completa nombres, apellidos, usuario y cargo.';
      return;
    }
    if (this.cambiaContrasena && !this.contrasenaValida) {
      this.error = 'La nueva contraseña necesita al menos 8 caracteres, un número y un símbolo.';
      return;
    }

    this.isSaving = true;
    const cambios = { ...this.empleado, nombre: nombre.trim(), apellido: apellido.trim(), usuarioLogin: usuarioLogin.trim() };
    this.gerenteService.actualizarEmpleados(this.empleado.idEmpleado!, cambios).subscribe({
      next: () => this.dialogRef.close('guardado'),
      error: (err) => {
        console.error('Error al actualizar empleado', err);
        this.isSaving = false;
        this.error = 'No se pudieron guardar los cambios. Intenta de nuevo.';
        this.cdRef.detectChanges();
      }
    });
  }

  compararRoles(o1: Rol | null, o2: Rol | null): boolean {
    return o1 && o2 ? o1.idRol === o2.idRol : o1 === o2;
  }
}
