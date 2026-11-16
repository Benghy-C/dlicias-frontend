import { componentTestProviders } from '../../../../testing/component-test.providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdministracionEmpleadosComponent } from './administracion-empleados.component';

describe('AdministracionEmpleadosComponent', () => {
  let component: AdministracionEmpleadosComponent;
  let fixture: ComponentFixture<AdministracionEmpleadosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdministracionEmpleadosComponent],
      providers: [...componentTestProviders()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdministracionEmpleadosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
