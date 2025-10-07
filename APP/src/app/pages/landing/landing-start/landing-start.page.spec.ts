import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LandingStartPage } from './landing-start.page';

describe('LandingStartPage', () => {
  let component: LandingStartPage;
  let fixture: ComponentFixture<LandingStartPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(LandingStartPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
