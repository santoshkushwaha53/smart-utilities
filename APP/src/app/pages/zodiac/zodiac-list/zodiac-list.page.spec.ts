import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ZodiacListPage } from './zodiac-list.page';

describe('ZodiacListPage', () => {
  let component: ZodiacListPage;
  let fixture: ComponentFixture<ZodiacListPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ZodiacListPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
