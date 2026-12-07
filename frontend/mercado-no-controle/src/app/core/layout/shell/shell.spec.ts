import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { CADASTROS_GROUPS, NAVIGATION_ITEMS, PRIMARY_NAVIGATION } from '../navigation';
import { Shell } from './shell';

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideRouter([{ path: '**', children: [] }]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    const http = TestBed.inject(HttpTestingController);
    http.match('/api/health');
    http.verify();
  });

  it('renders every menu item from the specification', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();

    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('mat-nav-list a'));

    expect(links.map((link) => link.querySelector('[matListItemTitle]')?.textContent?.trim())).toEqual(NAVIGATION_ITEMS.map((item) => item.label));
    expect(links.map((link) => link.getAttribute('href'))).toEqual(NAVIGATION_ITEMS.map((item) => item.path));
  });

  it('shows the brand and the API status indicator in the header', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.shell__brand')?.textContent).toContain('Mercado no Controle');
    expect(element.querySelector('app-api-status')).not.toBeNull();
  });

  it('shows the signed-in user and signs out', async () => {
    const auth = TestBed.inject(AuthService);
    const loaded = auth.ensureLoaded();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/auth/status').flush({
      enabled: true,
      setupRequired: false,
      authenticated: true,
      user: { id: 1, name: 'Pessoa', email: 'eu@example.com', lastLoginAt: null },
    });
    await loaded;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const button = element.querySelector<HTMLButtonElement>('.shell__user')!;
    expect(button.getAttribute('aria-label')).toBe('Conta de Pessoa');

    fixture.componentInstance.logout();
    http.expectOne('/api/auth/logout').flush(null);

    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(auth.user()).toBeNull();
  });

  it('hides the user menu without authentication', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.shell__user')).toBeNull();
  });

  it('shows the main screens in the top bar and groups the others under Cadastros', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const links = Array.from(element.querySelectorAll('.topbar__nav a')).map((a) => a.textContent!.trim());
    expect(links).toEqual(PRIMARY_NAVIGATION.map((item) => item.label));
    expect(element.querySelector('.topbar__new')!.getAttribute('href')).toBe('/receipts/new');

    (element.querySelector('.topbar__cadastros') as HTMLButtonElement).click();
    await fixture.whenStable();
    const panel = document.querySelector('.cadastros')!;
    expect([...panel.querySelectorAll('.cadastros__label')].map((l) => l.textContent!.trim())).toEqual(['Registrar', 'Cadastros', 'Mais']);
    expect([...panel.querySelectorAll('.cadastros__title')].map((t) => t.textContent!.trim())).toEqual(
      CADASTROS_GROUPS.flatMap((group) => group.items.map((item) => item.label)),
    );
  });

  it('highlights Cadastros on one of its screens', async () => {
    await TestBed.inject(Router).navigateByUrl('/products');
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.topbar__cadastros')!.classList).toContain('topbar__cadastros--active');
  });
});
