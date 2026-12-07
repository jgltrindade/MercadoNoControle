import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { NotificationService } from '../../services/notification.service';
import { ApiStatus } from '../api-status/api-status';
import { APP_NAME, AppTitleStrategy } from '../app-title.strategy';
import { CADASTROS_GROUPS, NAVIGATION_ITEMS, PRIMARY_NAVIGATION } from '../navigation';

/** Largura abaixo da qual a barra superior vira um menu lateral. */
export const COMPACT_LAYOUT_QUERY = '(max-width: 1099.98px)';

/**
 * Layout principal (identidade "Âmbar"): barra superior com as telas de consulta, menu
 * "Cadastros" com as demais e o botão de nova compra. Em telas menores, menu lateral.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatSidenavModule, MatListModule, MatIconModule, MatButtonModule, MatMenuModule, ApiStatus],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly titleStrategy = inject(AppTitleStrategy);
  private readonly drawer = viewChild.required(MatSidenav);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notification = inject(NotificationService);

  readonly appName = APP_NAME;
  readonly primaryItems = PRIMARY_NAVIGATION;
  readonly cadastrosGroups = CADASTROS_GROUPS;
  readonly navigationItems = NAVIGATION_ITEMS;
  readonly pageTitle = this.titleStrategy.currentPageTitle;

  /** Usuário da sessão (somente com a autenticação ativa). */
  readonly user = this.auth.user;
  readonly initials = computed(() =>
    (this.user()?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join(''),
  );

  readonly compact = toSignal(inject(BreakpointObserver).observe(COMPACT_LAYOUT_QUERY).pipe(map((result) => result.matches)), {
    initialValue: false,
  });

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => (event as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Destaca "Cadastros" quando a tela atual está no menu. */
  readonly cadastrosActive = computed(() => {
    const path = this.url().split('?')[0];
    return CADASTROS_GROUPS.some((group) => group.items.some((item) => path === item.path || path.startsWith(`${item.path}/`)));
  });

  logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => this.notification.error('Não foi possível encerrar a sessão. Tente novamente.'),
    });
  }

  openDrawer(): void {
    void this.drawer().open();
  }

  closeDrawer(): void {
    void this.drawer().close();
  }
}
