import { toIsoDate } from '../../core/i18n/date-adapter';
import { CATEGORICAL_PALETTE, OTHER_COLOR } from '../../shared/charts/chart-theme';
import { PurchaseListItem } from '../dashboard/analytics.service';

/** Linha do tempo (colunas empilhadas + lista agrupada) ou calendário. */
export type SpendingView = 'timeline' | 'calendar';
/**
 * Escala. No calendário é o tamanho do período (um dia, uma semana, um mês); na linha do tempo é
 * o agrupamento (dias de uma semana, semanas de um mês, meses de um semestre).
 */
export type SpendingScale = 'day' | 'week' | 'month';

export interface Bucket {
  start: Date;
  /** Exclusivo. */
  end: Date;
  label: string;
  title: string;
}

export interface SpendingPeriod {
  start: Date;
  /** Exclusivo. */
  end: Date;
  label: string;
  /** Intervalos da linha do tempo (vazio no calendário). */
  buckets: Bucket[];
}

/** Nota com a data já convertida (horário local da nota). */
export interface Purchase extends PurchaseListItem {
  date: Date;
}

const dateFmt = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('pt-BR', options).replace('.', '');
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Segunda-feira da semana da data. */
export function startOfWeek(date: Date): Date {
  return addDays(startOfDay(date), -((date.getDay() + 6) % 7));
}

function addMonths(date: Date, months: number): Date {
  // Mantém o dia dentro do mês de destino (31/03 − 1 mês = 28/02 ou 29/02).
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), lastDay));
}

function dayBuckets(start: Date, count: number): Bucket[] {
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(start, i);
    return {
      start: day,
      end: addDays(day, 1),
      label: `${dateFmt(day, { weekday: 'short' })} ${day.getDate()}`,
      title: capitalize(dateFmt(day, { weekday: 'long', day: 'numeric', month: 'long' })),
    };
  });
}

/** Período exibido para a visualização, a escala e a data de referência. */
export function resolvePeriod(view: SpendingView, scale: SpendingScale, anchor: Date): SpendingPeriod {
  const day = startOfDay(anchor);
  if (view === 'calendar') {
    if (scale === 'day') {
      return { start: day, end: addDays(day, 1), label: capitalize(dateFmt(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), buckets: [] };
    }
    if (scale === 'week') {
      const start = startOfWeek(day);
      return { start, end: addDays(start, 7), label: weekLabel(start), buckets: [] };
    }
    const start = new Date(day.getFullYear(), day.getMonth(), 1);
    return { start, end: new Date(day.getFullYear(), day.getMonth() + 1, 1), label: capitalize(dateFmt(start, { month: 'long', year: 'numeric' })), buckets: [] };
  }

  if (scale === 'day') {
    const start = startOfWeek(day);
    return { start, end: addDays(start, 7), label: weekLabel(start), buckets: dayBuckets(start, 7) };
  }
  if (scale === 'week') {
    const start = new Date(day.getFullYear(), day.getMonth(), 1);
    const end = new Date(day.getFullYear(), day.getMonth() + 1, 1);
    const buckets: Bucket[] = [];
    for (let weekStart = startOfWeek(start); weekStart < end; weekStart = addDays(weekStart, 7)) {
      const last = addDays(weekStart, 6);
      buckets.push({
        start: weekStart,
        end: addDays(weekStart, 7),
        label: `${weekStart.getDate()}–${last.getDate()}/${last.getMonth() + 1}`,
        title: `Semana de ${dateFmt(weekStart, { day: 'numeric', month: 'short' })} a ${dateFmt(last, { day: 'numeric', month: 'short' })}`,
      });
    }
    return { start, end, label: capitalize(dateFmt(start, { month: 'long', year: 'numeric' })), buckets };
  }
  // Mês: os seis meses terminados no mês da data de referência.
  const end = new Date(day.getFullYear(), day.getMonth() + 1, 1);
  const start = new Date(end.getFullYear(), end.getMonth() - 6, 1);
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const month = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return {
      start: month,
      end: new Date(month.getFullYear(), month.getMonth() + 1, 1),
      label: dateFmt(month, { month: 'short' }),
      title: capitalize(dateFmt(month, { month: 'long', year: 'numeric' })),
    };
  });
  return {
    start,
    end,
    label: `${capitalize(dateFmt(start, { month: 'short' }))} – ${dateFmt(addDays(end, -1), { month: 'short', year: 'numeric' })}`,
    buckets,
  };
}

function weekLabel(start: Date): string {
  const last = addDays(start, 6);
  return `${start.getDate()} – ${dateFmt(last, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** Próxima data de referência ao avançar (+1) ou voltar (−1) um período, sem passar de `max`. */
export function shiftAnchor(view: SpendingView, scale: SpendingScale, anchor: Date, direction: 1 | -1, max: Date): Date {
  let next: Date;
  if (view === 'calendar') {
    next = scale === 'day' ? addDays(anchor, direction) : scale === 'week' ? addDays(anchor, 7 * direction) : addMonths(anchor, direction);
  } else {
    next = scale === 'day' ? addDays(anchor, 7 * direction) : addMonths(anchor, (scale === 'week' ? 1 : 6) * direction);
  }
  return next > max ? startOfDay(max) : next;
}

/**
 * Período anterior equivalente (para a comparação): o dia, a semana, o mês ou o semestre de antes,
 * não apenas a mesma quantidade de dias (novembro compara com outubro inteiro).
 */
export function previousRange(view: SpendingView, scale: SpendingScale, anchor: Date): { start: Date; end: Date } {
  const previous = resolvePeriod(view, scale, shiftAnchor(view, scale, anchor, -1, anchor));
  return { start: previous.start, end: previous.end };
}

/** Filtros "aaaa-MM-dd" (inclusivos) da API para um intervalo com fim exclusivo. */
export function toQueryRange(start: Date, end: Date): { from: string; to: string } {
  return { from: toIsoDate(start), to: toIsoDate(addDays(end, -1)) };
}

/**
 * Cor do supermercado: atrelada à loja pelo identificador (não à posição no período), para que a
 * mesma loja tenha sempre a mesma cor em qualquer período e escala. Com mais de 8 lojas, lojas
 * diferentes podem repetir cor; o nome sempre acompanha a cor na legenda e nas notas.
 */
export function storeColor(storeId: number): string {
  return storeId > 0 ? CATEGORICAL_PALETTE[(storeId - 1) % CATEGORICAL_PALETTE.length] : OTHER_COLOR;
}

export function within(purchases: Purchase[], start: Date, end: Date): Purchase[] {
  return purchases.filter((p) => p.date >= start && p.date < end);
}

export function sumSpent(purchases: Purchase[]): number {
  return Math.round(purchases.reduce((total, p) => total + p.spent, 0) * 100) / 100;
}

/** Intensidade (0 = sem compras, 1–4) do fundo do calendário conforme o total do dia. */
export function heatLevel(total: number, max: number): number {
  return total > 0 && max > 0 ? Math.min(4, 1 + Math.floor((total / max) * 3.999)) : 0;
}

/** Dias da grade mensal (semanas de segunda a domingo); `null` fora do mês. */
export function monthGrid(monthStart: Date): (Date | null)[] {
  const lead = (monthStart.getDay() + 6) % 7;
  const days = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= days ? new Date(monthStart.getFullYear(), monthStart.getMonth(), day) : null;
  });
}

/** Horas exibidas na visão do dia: 7h às 21h, ampliadas se houver compra fora desse intervalo. */
export function dayHours(purchases: Purchase[]): number[] {
  const hours = purchases.map((p) => p.date.getHours());
  const first = Math.min(7, ...hours);
  const last = Math.max(21, ...hours);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** Fundo do calendário: sequencial em âmbar, do mais claro (sem compras) ao mais escuro (texto branco nos dois últimos). */
export const HEAT_RAMP = ['#fbf3e4', '#fde6b8', '#f6c15c', '#b45309', '#7c2d12'];
