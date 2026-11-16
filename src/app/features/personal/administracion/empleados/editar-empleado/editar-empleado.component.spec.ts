import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { componentTestProviders } from '../../../../../testing/component-test.providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditarEmpleadoComponent } from './editar-empleado.component';

describe('EditarEmpleadoComponent', () => {
  let component: EditarEmpleadoComponent;
  let fixture: ComponentFixture<EditarEmpleadoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditarEmpleadoComponent],
      providers: [...componentTestProviders(), { provide: MAT_DIALOG_DATA, useValue: { empleado: null } }, { provide: MatDialogRef, useValue: {} }]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditarEmpleadoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
