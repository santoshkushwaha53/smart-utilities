import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AiAdvicePage } from './ai-advice.page';

describe('AiAdvicePage', () => {
  let component: AiAdvicePage;
  let fixture: ComponentFixture<AiAdvicePage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(AiAdvicePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
