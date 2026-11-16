import { componentTestProviders } from '../../../testing/component-test.providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AccesoPersonalComponent } from './acceso-personal.component';


describe('AccesoPersonalComponent', () => {
  let component: AccesoPersonalComponent;
  let fixture: ComponentFixture<AccesoPersonalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccesoPersonalComponent],
      providers: [...componentTestProviders()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AccesoPersonalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
