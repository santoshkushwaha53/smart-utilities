import { TestBed } from '@angular/core/testing';

import { HoroscopeApi } from './horoscope-api';

describe('HoroscopeApi', () => {
  let service: HoroscopeApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(HoroscopeApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
