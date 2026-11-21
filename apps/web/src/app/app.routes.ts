import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { AppShellComponent } from './layout/app-shell';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'members',
        loadComponent: () => import('./pages/members.page').then((m) => m.MembersPage),
      },
      {
        path: 'members/:id',
        loadComponent: () =>
          import('./pages/member-profile.page').then((m) => m.MemberProfilePage),
      },
      {
        path: 'activities',
        loadComponent: () => import('./pages/activities.page').then((m) => m.ActivitiesPage),
      },
      {
        path: 'achievements',
        loadComponent: () => import('./pages/achievements.page').then((m) => m.AchievementsPage),
      },
      {
        path: 'fees',
        loadComponent: () => import('./pages/fees.page').then((m) => m.FeesPage),
      },
      {
        path: 'reports',
        loadComponent: () => import('./pages/reports.page').then((m) => m.ReportsPage),
      },
      {
        path: 'import',
        loadComponent: () => import('./pages/import.page').then((m) => m.ImportPage),
      },
      {
        path: 'settings',
        loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage),
      },
      {
        path: 'design-system',
        loadComponent: () =>
          import('./pages/design-system.page').then((m) => m.DesignSystemPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
