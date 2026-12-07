import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { settle } from '../../testing/settle';
import { CATEGORICAL_PALETTE } from '../../shared/charts/chart-theme';
import { PurchaseListItem } from '../dashboard/analytics.service';
import { SpendingPage } from './spending-page';
import { dayHours, heatLevel, monthGrid, previousRange, resolvePeriod, shiftAnchor, storeColor, toQueryRange } from './spending-periods';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('spending periods', () => {
  const saturday = new Date(2026, 10, 28); // sábado, 28/11/2026

  it('resolves calendar periods: one day, a Monday-to-Sunday week, one month', () => {
    const day = resolvePeriod('calendar', 'day', saturday);
    expect([iso(day.start), iso(day.end)]).toEqual(['2026-11-28', '2026-11-29']);
    expect(day.label).toBe('Sábado, 28 de novembro de 2026');

    const week = resolvePeriod('calendar', 'week', saturday);
    expect([iso(week.start), iso(week.end)]).toEqual(['2026-11-23', '2026-11-30']);
    expect(week.label).toBe('23 – 29 de nov de 2026');

    const month = resolvePeriod('calendar', 'month', saturday);
    expect([iso(month.start), iso(month.end)]).toEqual(['2026-11-01', '2026-12-01']);
    expect(month.label).toBe('Novembro de 2026');
    expect(month.buckets).toEqual([]);
  });

  it('resolves timeline groupings: days of a week, weeks of a month, six months', () => {
    const days = resolvePeriod('timeline', 'day', saturday);
    expect(days.buckets.map((b) => iso(b.start))).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
    expect(days.buckets[5].title).toBe('Sábado, 28 de novembro');

    const weeks = resolvePeriod('timeline', 'week', saturday);
    // Novembro/2026 começa num domingo: a 1ª semana (26/10 a 01/11) já entra.
    expect(weeks.buckets.map((b) => b.label)).toEqual(['26–1/11', '2–8/11', '9–15/11', '16–22/11', '23–29/11', '30–6/12']);

    const months = resolvePeriod('timeline', 'month', saturday);
    expect([iso(months.start), iso(months.end)]).toEqual(['2026-06-01', '2026-12-01']);
    expect(months.buckets.map((b) => b.label)).toEqual(['jun', 'jul', 'ago', 'set', 'out', 'nov']);
  });

  it('moves by the period of each view without passing the limit', () => {
    const max = new Date(2026, 10, 30);
    expect(iso(shiftAnchor('calendar', 'day', saturday, -1, max))).toBe('2026-11-27');
    expect(iso(shiftAnchor('calendar', 'week', saturday, -1, max))).toBe('2026-11-21');
    expect(iso(shiftAnchor('calendar', 'month', new Date(2026, 2, 31), -1, max))).toBe('2026-02-28');
    expect(iso(shiftAnchor('timeline', 'day', saturday, -1, max))).toBe('2026-11-21');
    expect(iso(shiftAnchor('timeline', 'week', saturday, -1, max))).toBe('2026-10-28');
    expect(iso(shiftAnchor('timeline', 'month', saturday, -1, max))).toBe('2026-05-28');
    expect(iso(shiftAnchor('calendar', 'month', saturday, 1, max))).toBe('2026-11-30');
  });

  it('builds the previous range, API dates, heat levels, grid and hours', () => {
    const week = previousRange('calendar', 'week', saturday);
    expect([iso(week.start), iso(week.end)]).toEqual(['2026-11-16', '2026-11-23']);
    const month = previousRange('calendar', 'month', saturday);
    expect([iso(month.start), iso(month.end)]).toEqual(['2026-10-01', '2026-11-01']);
    const semester = previousRange('timeline', 'month', saturday);
    expect([iso(semester.start), iso(semester.end)]).toEqual(['2025-12-01', '2026-06-01']);
    expect(toQueryRange(new Date(2026, 10, 1), new Date(2026, 11, 1))).toEqual({ from: '2026-11-01', to: '2026-11-30' });

    expect([heatLevel(0, 100), heatLevel(1, 100), heatLevel(50, 100), heatLevel(100, 100)]).toEqual([0, 1, 2, 4]);

    const grid = monthGrid(new Date(2026, 10, 1));
    expect(grid.length).toBe(42);
    expect(grid.slice(0, 6).every((d) => d === null)).toBe(true);
    expect(grid[6]!.getDate()).toBe(1);

    expect(dayHours([])).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    const late = { date: new Date(2026, 10, 28, 22, 30) } as never;
    expect(dayHours([late]).at(-1)).toBe(22);
  });

  it('keeps the same color for a store in any period', () => {
    expect(storeColor(1)).toBe(CATEGORICAL_PALETTE[0]);
    expect(storeColor(7)).toBe(CATEGORICAL_PALETTE[0]);
    expect(storeColor(6)).toBe(CATEGORICAL_PALETTE[5]);
  });
});

const purchase = (id: number, issuedAt: string, storeId: number, storeName: string, spent: number, extra: Partial<PurchaseListItem> = {}): PurchaseListItem => ({
  receiptId: id,
  issuedAt,
  storeId,
  storeName,
  number: String(1000 + id),
  paymentMethod: 'Pix',
  itemCount: 5,
  receiptTotal: spent,
  spent,
  ...extra,
});

/** Semana anterior (comparação) e a semana de 23 a 29/11/2026. */
const purchases: PurchaseListItem[] = [
  purchase(1, '2026-11-18T10:00:00', 2, 'Mercadinho São José', 50),
  purchase(2, '2026-11-25T09:15:00', 2, 'Mercadinho São José', 40),
  purchase(3, '2026-11-28T10:30:00', 1, 'Atacarejo Nordeste', 200),
  purchase(4, '2026-11-28T18:05:00', 3, 'Hortifruti Casa Amarela', 30),
];

describe('SpendingPage', () => {
  let fixture: ComponentFixture<SpendingPage>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;

  async function setup(params: Record<string, string>) {
    TestBed.configureTestingModule({
      imports: [SpendingPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
    fixture = TestBed.createComponent(SpendingPage);
    for (const [key, value] of Object.entries(params)) fixture.componentRef.setInput(key, value);
    await settle();
  }

  function flushPurchases(from: string, to: string, data = purchases) {
    const request = http.expectOne((r) => r.url === '/api/dashboard/purchases');
    expect(request.request.params.get('from')).toBe(from);
    expect(request.request.params.get('to')).toBe(to);
    request.flush(data);
  }

  function flushDetail(id: number) {
    http.expectOne(`/api/receipts/${id}`).flush({
      id,
      items: [
        { id: 1, lineNumber: 1, description: 'ARROZ', productName: 'Arroz Tipo 1 5kg', total: 29.3 },
        { id: 2, lineNumber: 2, description: 'SACOLA', productName: null, total: 0.2 },
      ],
    });
  }

  afterEach(() => http.verify());

  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page = () => fixture.componentInstance as any;

  it('stacks one block per receipt by day and groups the receipts, with the comparison to the previous week', async () => {
    await setup({ view: 'timeline', scale: 'day', date: '2026-11-28' });
    flushPurchases('2026-11-16', '2026-11-29');
    await settle();

    expect(text()).toContain('23 – 29 de nov de 2026');
    expect(text()).toMatch(/R\$\s*270,00/); // 40 + 200 + 30
    expect(text()).toContain('+440,0%'); // vs. 50,00 na semana anterior
    expect(element().querySelectorAll('.stack__segment').length).toBe(3);
    const saturday = element().querySelectorAll('.stack__column')[5];
    expect(saturday.querySelectorAll('.stack__segment').length).toBe(2);
    expect(saturday.querySelector('.stack__segment')!.getAttribute('style')).toContain('rgb(42, 120, 214)'); // CATEGORICAL_PALETTE[0]

    const groups = element().querySelectorAll('.group');
    expect(groups[0].textContent).toContain('Sábado, 28 de novembro');
    expect(groups[0].textContent).toContain('2 notas');
    expect(groups[0].querySelectorAll('.row')[0].textContent).toContain('Hortifruti Casa Amarela');
    expect(text()).toContain('Atacarejo Nordeste');
  });

  it('expands a receipt with its main items and a link to the full receipt', async () => {
    await setup({ view: 'timeline', scale: 'day', date: '2026-11-28' });
    flushPurchases('2026-11-16', '2026-11-29');
    await settle();

    page().toggle(3);
    await settle();
    flushDetail(3);
    await settle();

    const open = element().querySelector('.row--open')!;
    expect(open.textContent).toContain('Arroz Tipo 1 5kg');
    expect(open.textContent).toContain('SACOLA');
    expect(open.querySelector('a')!.getAttribute('href')).toBe('/receipts/3');
  });

  it('shows the month calendar, selects the latest receipt and opens a day', async () => {
    await setup({ view: 'calendar', scale: 'month', date: '2026-11-28' });
    flushPurchases('2026-10-01', '2026-11-30');
    await settle();
    flushDetail(4);
    await settle();

    const day28 = [...element().querySelectorAll('.month__cell')].find((c) => c.querySelector('.month__day span')?.textContent === '28')!;
    expect(day28.querySelectorAll('.chip').length).toBe(2);
    expect(element().querySelector('.calendar__panel')!.textContent).toContain('Hortifruti Casa Amarela');

    (day28.querySelector('.chip') as HTMLButtonElement).click();
    await settle();
    flushDetail(3);
    await settle();
    expect(element().querySelector('.calendar__panel')!.textContent).toContain('Atacarejo Nordeste');

    (day28.querySelector('.month__day') as HTMLButtonElement).click();
    await settle();
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { view: 'calendar', scale: 'day', date: '2026-11-28' } }));
    flushPurchases('2026-11-27', '2026-11-28');
    await settle();
    flushDetail(4);
    await settle();

    const slots = [...element().querySelectorAll('.day__row')].filter((row) => row.querySelector('.block'));
    expect(slots.map((row) => row.querySelector('.day__hour')!.textContent)).toEqual(['10:00', '18:00']);
  });

  it('shows the week as columns whose blocks grow with the receipt value', async () => {
    await setup({ view: 'calendar', scale: 'week', date: '2026-11-28' });
    flushPurchases('2026-11-16', '2026-11-29');
    await settle();
    flushDetail(4);
    await settle();

    const columns = element().querySelectorAll('.week__column');
    expect(columns.length).toBe(7);
    const blocks = columns[5].querySelectorAll<HTMLElement>('.block');
    expect(blocks.length).toBe(2);
    expect(parseInt(blocks[0].style.height, 10)).toBeGreaterThan(parseInt(blocks[1].style.height, 10));
  });

  it('shows the category amount and the receipt total when they differ', async () => {
    await setup({ view: 'calendar', scale: 'day', date: '2026-11-28' });
    flushPurchases('2026-11-27', '2026-11-28', [purchase(5, '2026-11-28T10:00:00', 1, 'Atacarejo Nordeste', 12, { receiptTotal: 80 })]);
    await settle();
    flushDetail(5);
    await settle();

    expect(element().querySelector('.calendar__panel')!.textContent).toMatch(/Total da nota: R\$\s*80,00/);
  });

  it('shows empty and error states', async () => {
    await setup({ view: 'timeline', scale: 'week', date: '2026-11-28' });
    flushPurchases('2026-10-01', '2026-11-30', []);
    await settle();
    expect(text()).toContain('Nenhuma compra confirmada no período');

    page().move(-1);
    await settle();
    http.expectOne((r) => r.url === '/api/dashboard/purchases').flush({ title: 'Erro' }, { status: 500, statusText: 'Error' });
    await settle();
    expect(text()).toContain('Não foi possível carregar as compras');
  });
});
