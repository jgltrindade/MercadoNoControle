export interface NavigationItem {
  label: string;
  icon: string;
  path: string;
  /** Destaca o item somente quando a URL for exatamente `path`. */
  exact?: boolean;
  /** Linha de apoio no menu "Cadastros". */
  hint?: string;
}

export interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

/** Barra superior: as telas de consulta do dia a dia. */
export const PRIMARY_NAVIGATION: readonly NavigationItem[] = [
  { label: 'Dashboard', icon: 'dashboard', path: '/dashboard' },
  { label: 'Gastos por nota', icon: 'stacked_bar_chart', path: '/spending' },
  { label: 'Notas fiscais', icon: 'receipt_long', path: '/receipts', exact: true },
  { label: 'Histórico de preços', icon: 'monitoring', path: '/price-history' },
];

/** Menu "Cadastros": as demais telas, agrupadas. */
export const CADASTROS_GROUPS: readonly NavigationGroup[] = [
  { label: 'Registrar', items: [{ label: 'Nova compra', icon: 'add_shopping_cart', path: '/receipts/new', hint: 'Foto ou cadastro manual' }] },
  {
    label: 'Cadastros',
    items: [
      { label: 'Produtos', icon: 'inventory_2', path: '/products', hint: 'Nomes, marcas e embalagens' },
      { label: 'Supermercados', icon: 'storefront', path: '/supermarkets', hint: 'Lojas e CNPJ' },
      { label: 'Categorias', icon: 'category', path: '/categories', hint: 'Organização dos produtos' },
    ],
  },
  {
    label: 'Mais',
    items: [
      { label: 'Relatórios', icon: 'analytics', path: '/reports', hint: 'CSV, Excel e PDF' },
      { label: 'Configurações', icon: 'settings', path: '/settings', hint: 'Conta, IA e backup' },
    ],
  },
];

/** Todas as telas (especificação 9.2), na ordem do menu do celular. */
export const NAVIGATION_ITEMS: readonly NavigationItem[] = [...PRIMARY_NAVIGATION, ...CADASTROS_GROUPS.flatMap((g) => g.items)];
