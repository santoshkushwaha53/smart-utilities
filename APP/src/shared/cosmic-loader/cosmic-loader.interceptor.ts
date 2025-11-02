// src/app/shared/cosmic-loader/cosmic-loader.interceptor.ts
import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { finalize } from 'rxjs/operators';   // ⬅️ import operator
import { CosmicLoaderService } from './cosmic-loader.service';

export const cosmicLoaderInterceptor: HttpInterceptorFn = (req, next) => {
  const loader = inject(CosmicLoaderService);

  const url = req.url || '';
  const skip = url.endsWith('.svg') || url.endsWith('.png') || url.includes('/assets/');

  if (!skip) loader.show();

  return next(req).pipe(
    finalize(() => {           // ⬅️ use finalize operator
      if (!skip) loader.hide();
    })
  );
};
