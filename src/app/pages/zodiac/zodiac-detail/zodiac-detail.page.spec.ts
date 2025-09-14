import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ZodiacDetailPage } from './zodiac-detail.page';

describe('ZodiacDetailPage', () => {
  let component: ZodiacDetailPage;
  let fixture: ComponentFixture<ZodiacDetailPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ZodiacDetailPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
