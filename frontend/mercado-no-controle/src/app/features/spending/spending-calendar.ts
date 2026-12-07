import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { HEAT_RAMP, SpendingScale } from './spending-periods';

/** Nota como exibida no calendário. */
export interface CalendarPurchase {
  id: number;
  store: string;
  color: string;
  number: string | null;
  payment: string | null;
  items: string;
  total: string;
  partial: boolean;
  receiptTotal: string;
  selected: boolean;
}

export interface MonthCell {
  day: Date | null;
  number: number;
  background: string;
  dark: boolean;
  total: string;
  aria: string;
  chips: (CalendarPurchase & { short: string })[];
}

export interface WeekColumn {
  day: Date;
  weekday: string;
  number: number;
  background: string;
  dark: boolean;
  total: string;
  aria: string;
  purchases: (CalendarPurchase & { time: string; height: number })[];
}

export interface HourRow {
  label: string;
  purchases: (CalendarPurchase & { time: string })[];
}

export interface SelectedPurchase extends CalendarPurchase {
  when: string;
  share: string;
}

export interface PurchaseDetail {
  top: { name: string; total: string }[];
  more: number;
}

/**
 * Calendário de notas: mês (grade com as notas de cada dia), semana (colunas com blocos do tamanho
 * do valor) ou dia (por hora), com o painel da nota escolhida.
 */
@Component({
  selector: 'app-spending-calendar',
  imports: [RouterLink, MatButtonModule, MatProgressBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './spending-calendar.html',
  styleUrl: './spending-calendar.scss',
})
export class SpendingCalendar {
  readonly scale = input.required<SpendingScale>();
  readonly monthCells = input<MonthCell[]>([]);
  readonly weekColumns = input<WeekColumn[]>([]);
  readonly hours = input<HourRow[]>([]);
  readonly empty = input(false);
  readonly selected = input<SelectedPurchase | null>(null);
  readonly detail = input<PurchaseDetail | null>(null);

  /** Nota escolhida (bloco ou etiqueta). */
  readonly picked = output<number>();
  /** Dia a abrir na visão por hora. */
  readonly dayOpened = output<Date>();

  protected readonly heatRamp = HEAT_RAMP;
  protected readonly weekdays = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
}
