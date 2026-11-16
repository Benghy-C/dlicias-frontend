import { componentTestProviders } from '../../../../testing/component-test.providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SolicitarCorreoComponent } from './solicitar-correo.component';

describe('SolicitarCorreoComponent', () => {
  let component: SolicitarCorreoComponent;
  let fixture: ComponentFixture<SolicitarCorreoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SolicitarCorreoComponent],
      providers: [...componentTestProviders()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SolicitarCorreoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
