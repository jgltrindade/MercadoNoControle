import { Routes } from '@angular/router';

export const SPENDING_ROUTES: Routes = [
  {
    path: '',
    title: 'Gastos por nota',
    loadComponent: () => import('./spending-page').then((m) => m.SpendingPage),
  },
];
