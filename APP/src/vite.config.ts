// vite.config.ts
import { defineConfig ,} from 'vite';

export default defineConfig({
  optimizeDeps: { force: true , include: ['swiper/element/bundle'],},
  
  resolve: { dedupe: ['@angular/core', '@angular/forms', '@angular/router'] },
});
