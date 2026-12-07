import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { map, of } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { fromIsoDate, toIsoDate } from '../../core/i18n/date-adapter';
import { EmptyState } from '../../shared/components/empty-state/empty-state';
import { AnalyticsService } from '../dashboard/analytics.service';
import { ReceiptsService } from '../receipts/receipts.service';
import { SpendingCalendar } from './spending-calendar';
import {
  HEAT_RAMP,
  Purchase,
  SpendingScale,
  SpendingView,
  addDays,
  dayHours,
  heatLevel,
  monthGrid,
  previousRange,
  resolvePeriod,
  shiftAnchor,
  startOfDay,
  storeColor,
  sumSpent,
  toQueryRange,
  within,
} from './spending-periods';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const wholeCurrency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

const STACK_HEIGHT = 200;

export const VIEWS: readonly { value: SpendingView; label: string; icon: string }[] = [
  { value: 'timeline', label: 'Linha do tempo', icon: 'bar_chart' },
  { value: 'calendar', label: 'Calendário', icon: 'calendar_month' },
];
export const SCALES: readonly { value: SpendingScale; label: string }[] = [
  { value: 'day', label: 'Dia' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
];

export const money = (value: number) => currency.format(value);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Gastos por nota fiscal: as compras confirmadas como linha do tempo (colunas empilhadas, um
 * bloco por nota) ou calendário (mês, semana ou dia), com o detalhe da nota escolhida.
 */
@Component({
  selector: 'app-spending-page',
  imports: [RouterLink, MatButtonModule, MatButtonToggleModule, MatCardModule, MatIconModule, MatProgressBarModule, EmptyState, SpendingCalendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './spending-page.html',
  styleUrl: './spending-page.scss',
})
export class SpendingPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly receipts = inject(ReceiptsService);
  private readonly router = inject(Router);

  // Estado vindo da URL.
  readonly view = input<string>();
  readonly scale = input<string>();
  readonly date = input<string>();

  protected readonly views = VIEWS;
  protected readonly scales = SCALES;
  protected readonly money = money;
  protected readonly today = startOfDay(new Date());

  protected readonly currentView = signal<SpendingView>('timeline');
  protected readonly currentScale = signal<SpendingScale>('week');
  protected readonly anchor = signal<Date>(this.today);
  /** Nota expandida na linha do tempo. */
  protected readonly openId = signal<number | null>(null);
  /** Nota escolhida no calendário (padrão: a mais recente do período). */
  protected readonly pickedId = signal<number | null>(null);

  protected readonly period = computed(() => resolvePeriod(this.currentView(), this.currentScale(), this.anchor()));
  private readonly previous = computed(() => previousRange(this.currentView(), this.currentScale(), this.anchor()));
  protected readonly atEnd = computed(() => this.period().end > this.today);

  /** Uma consulta cobre o período anterior e o atual (o anterior só alimenta a comparação). */
  protected readonly purchasesResource = rxResource({
    params: () => toQueryRange(this.previous().start, this.period().end),
    stream: ({ params }) =>
      this.analytics.purchases(params).pipe(map((items) => items.map((item): Purchase => ({ ...item, date: new Date(item.issuedAt) })))),
  });
  private readonly all = computed(() => (this.purchasesResource.hasValue() ? this.purchasesResource.value() : []));
  protected readonly loadError = computed(() => (this.purchasesResource.error() ? toApiError(this.purchasesResource.error()).message : null));
  protected readonly loaded = computed(() => this.purchasesResource.hasValue());

  protected readonly current = computed(() => within(this.all(), this.period().start, this.period().end));
  protected readonly summary = computed(() => {
    const purchases = this.current();
    const total = sumSpent(purchases);
    const before = sumSpent(within(this.all(), this.previous().start, this.previous().end));
    const delta = before > 0 ? ((total - before) / before) * 100 : null;
    return {
      total: money(total),
      count: purchases.length,
      average: purchases.length ? money(total / purchases.length) : '—',
      delta: delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(1).replace('.', ',')}%`,
    };
  });
  protected readonly stores = computed(() => {
    const seen = new Map<number, { id: number; name: string; color: string }>();
    for (const p of this.current()) seen.set(p.storeId, { id: p.storeId, name: p.storeName, color: storeColor(p.storeId) });
    return [...seen.values()].sort((a, b) => a.id - b.id);
  });

  // ---- Linha do tempo ----
  protected readonly bars = computed(() => {
    const buckets = this.period().buckets.map((b) => ({ ...b, purchases: within(this.current(), b.start, b.end) }));
    const max = Math.max(1, ...buckets.map((b) => sumSpent(b.purchases)));
    return buckets.map((b) => {
      const total = sumSpent(b.purchases);
      return {
        label: b.label,
        totalLabel: total > 0 ? wholeCurrency.format(total) : '',
        aria: `${b.title}: ${b.purchases.length} nota(s), ${money(total)}`,
        segments: b.purchases.map((p) => ({
          id: p.receiptId,
          height: Math.max(3, Math.round((p.spent / max) * STACK_HEIGHT)),
          color: storeColor(p.storeId),
          title: `${p.storeName} · ${money(p.spent)}`,
        })),
      };
    });
  });
  protected readonly groups = computed(() =>
    this.period()
      .buckets.map((b) => ({ ...b, purchases: within(this.current(), b.start, b.end) }))
      .filter((b) => b.purchases.length > 0)
      .reverse()
      .map((b) => {
        const total = sumSpent(b.purchases);
        return {
          title: b.title,
          countLabel: `${b.purchases.length} ${b.purchases.length === 1 ? 'nota' : 'notas'}`,
          total: money(total),
          purchases: [...b.purchases].reverse().map((p) => ({
            ...this.toRow(p),
            when: this.currentScale() === 'day' ? time.format(p.date) : `${shortDate.format(p.date).replace('.', '')}, ${time.format(p.date)}`,
            share: Math.round((p.spent / total) * 100),
          })),
        };
      }),
  );

  // ---- Calendário ----
  protected readonly selected = computed(() => {
    const purchases = this.current();
    return purchases.find((p) => p.receiptId === this.pickedId()) ?? purchases[purchases.length - 1] ?? null;
  });
  protected readonly monthCells = computed(() => {
    const purchases = this.current();
    const cells = monthGrid(this.period().start).map((day) => {
      const list = day ? within(purchases, day, addDays(day, 1)) : [];
      return { day, list, total: sumSpent(list) };
    });
    const max = Math.max(1, ...cells.map((c) => c.total));
    return cells.map((c) => {
      const level = heatLevel(c.total, max);
      return {
        day: c.day,
        number: c.day?.getDate() ?? 0,
        background: c.day ? HEAT_RAMP[level] : 'transparent',
        dark: level >= 3,
        total: c.total > 0 ? wholeCurrency.format(c.total) : '',
        aria: c.day ? `${capitalize(longDate.format(c.day))}: ${c.list.length ? `${c.list.length} nota(s), ${money(c.total)}` : 'sem compras'}. Abrir o dia` : '',
        chips: c.list.map((p) => ({ ...this.toRow(p), short: wholeCurrency.format(p.spent) })),
      };
    });
  });
  protected readonly weekColumns = computed(() => {
    const start = this.period().start;
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => {
      const list = within(this.current(), day, addDays(day, 1));
      return { day, list, total: sumSpent(list) };
    });
    const max = Math.max(1, ...days.map((d) => d.total));
    const largest = Math.max(1, ...this.current().map((p) => p.spent));
    return days.map((d) => {
      const level = heatLevel(d.total, max);
      return {
        day: d.day,
        weekday: d.day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
        number: d.day.getDate(),
        background: HEAT_RAMP[level],
        dark: level >= 3,
        total: d.total > 0 ? money(d.total) : '',
        aria: `Abrir ${longDate.format(d.day)}`,
        // A altura do bloco acompanha o valor da nota.
        purchases: d.list.map((p) => ({ ...this.toRow(p), time: time.format(p.date), height: Math.round(76 + (p.spent / largest) * 200) })),
      };
    });
  });
  protected readonly hours = computed(() => {
    const purchases = this.current();
    return dayHours(purchases).map((hour) => ({
      label: `${String(hour).padStart(2, '0')}:00`,
      purchases: purchases.filter((p) => p.date.getHours() === hour).map((p) => ({ ...this.toRow(p), time: time.format(p.date) })),
    }));
  });

  // ---- Detalhe da nota (expandida na linha do tempo ou escolhida no calendário) ----
  private readonly detailId = computed(() => (this.currentView() === 'timeline' ? this.openId() : (this.selected()?.receiptId ?? null)));
  protected readonly detail = rxResource({
    params: () => this.detailId() ?? undefined,
    stream: ({ params }) => (params ? this.receipts.get(params) : of(null)),
  });
  protected readonly detailItems = computed(() => {
    const receipt = this.detail.hasValue() ? this.detail.value() : null;
    if (!receipt || receipt.id !== this.detailId()) return null;
    const items = [...receipt.items].sort((a, b) => b.total - a.total);
    return {
      top: items.slice(0, 5).map((i) => ({ name: i.productName ?? i.description, total: money(i.total) })),
      more: Math.max(0, items.length - 5),
    };
  });
  protected readonly selectedInfo = computed(() => {
    const p = this.selected();
    if (!p) return null;
    const total = sumSpent(this.current());
    return {
      ...this.toRow(p),
      when: `${capitalize(longDate.format(p.date))} às ${time.format(p.date)}`,
      share: total > 0 ? `${Math.round((p.spent / total) * 100)}% do período` : '',
    };
  });

  ngOnInit(): void {
    const view = VIEWS.find((v) => v.value === this.view())?.value;
    const scale = SCALES.find((s) => s.value === this.scale())?.value;
    const date = this.date() && /^\d{4}-\d{2}-\d{2}$/.test(this.date()!) ? fromIsoDate(this.date()!) : null;
    if (view) this.currentView.set(view);
    if (scale) this.currentScale.set(scale);
    if (date && !Number.isNaN(date.getTime())) this.anchor.set(date > this.today ? this.today : date);
  }

  setView(view: SpendingView): void {
    this.currentView.set(view);
    this.resetSelection();
  }

  setScale(scale: SpendingScale): void {
    this.currentScale.set(scale);
    this.resetSelection();
  }

  move(direction: 1 | -1): void {
    this.anchor.set(shiftAnchor(this.currentView(), this.currentScale(), this.anchor(), direction, this.today));
    this.resetSelection();
  }

  goToday(): void {
    this.anchor.set(this.today);
    this.resetSelection();
  }

  /** Abre a visão do dia no calendário. */
  openDay(day: Date): void {
    this.currentView.set('calendar');
    this.currentScale.set('day');
    this.anchor.set(day);
    this.resetSelection();
  }

  toggle(receiptId: number): void {
    this.openId.set(this.openId() === receiptId ? null : receiptId);
  }

  pick(receiptId: number): void {
    this.pickedId.set(receiptId);
  }

  private resetSelection(): void {
    this.openId.set(null);
    this.pickedId.set(null);
    void this.router.navigate([], {
      queryParams: { view: this.currentView(), scale: this.currentScale(), date: toIsoDate(this.anchor()) },
      replaceUrl: true,
    });
  }

  private toRow(p: Purchase) {
    return {
      id: p.receiptId,
      store: p.storeName,
      color: storeColor(p.storeId),
      number: p.number,
      payment: p.paymentMethod,
      items: `${p.itemCount} ${p.itemCount === 1 ? 'item' : 'itens'}`,
      total: money(p.spent),
      partial: p.spent !== p.receiptTotal,
      receiptTotal: money(p.receiptTotal),
      open: this.openId() === p.receiptId,
      selected: this.selected()?.receiptId === p.receiptId,
    };
  }
}
