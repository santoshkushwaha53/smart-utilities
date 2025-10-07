import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { HoroscopePage } from './horoscope.page';

describe('HoroscopePage', () => {
  let component: HoroscopePage;
  let fixture: ComponentFixture<HoroscopePage>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [HoroscopePage],
    }).compileComponents();

    fixture = TestBed.createComponent(HoroscopePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
