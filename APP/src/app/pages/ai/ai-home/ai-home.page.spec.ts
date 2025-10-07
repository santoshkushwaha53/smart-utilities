import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AiHomePage } from './ai-home.page';

describe('AiHomePage', () => {
  let component: AiHomePage;
  let fixture: ComponentFixture<AiHomePage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(AiHomePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
