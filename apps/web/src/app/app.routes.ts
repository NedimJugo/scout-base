import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'design-system',
    loadComponent: () => import('./pages/design-system.page').then((m) => m.DesignSystemPage),
  },
  { path: '**', redirectTo: 'design-system' },
];
