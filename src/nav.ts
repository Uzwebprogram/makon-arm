import type { Role } from './auth';

/** Sidebar structure from the approved prototype. ready=false pages are planned and show a placeholder. */
export type NavItem = { id: string; title: string; icon: string; ready: boolean; roles: Role[] | '*' };

const M: Role = 'MODERATOR', A: Role = 'ANALYST', K: Role = 'MARKETER', S: Role = 'SUPPORT', F: Role = 'FINANCE';

export const NAV: [string, NavItem[]][] = [
  ['Обзор', [
    { id: 'dash', title: 'Дашборд', icon: 'dash', ready: true, roles: '*' },
    { id: 'analytics', title: 'Аналитика', icon: 'rep', ready: true, roles: [A, K, F] },
    { id: 'reports', title: 'Отчёты', icon: 'file', ready: true, roles: [A, K, F] },
  ]],
  ['Каталог', [
    { id: 'listings', title: 'Объявления', icon: 'home', ready: true, roles: [M, S] },
    { id: 'moderation', title: 'Модерация', icon: 'flag', ready: true, roles: [M] },
    { id: 'dups', title: 'Повторы', icon: 'copy', ready: true, roles: [M] },
    { id: 'complexes', title: 'Новостройки и ЖК', icon: 'building', ready: true, roles: [M, A] },
  ]],
  ['Данные', [
    { id: 'sources', title: 'Источники', icon: 'rss', ready: true, roles: [A] },
    { id: 'parsers', title: 'Парсеры', icon: 'globe', ready: true, roles: [A] },
    { id: 'pipeline', title: 'Конвейер', icon: 'layers', ready: true, roles: [A] },
    { id: 'ai', title: 'ИИ-разбор', icon: 'cpu', ready: true, roles: [A] },
    { id: 'dicts', title: 'Справочники', icon: 'book', ready: true, roles: [A, M] },
  ]],
  ['Люди', [
    { id: 'clients', title: 'Клиенты', icon: 'users', ready: true, roles: [S, K, M] },
    { id: 'agents', title: 'Наши риелторы', icon: 'user', ready: true, roles: [M, S] },
    { id: 'realtors', title: 'Риелторы и агентства', icon: 'brief', ready: true, roles: [S, M] },
    { id: 'requests', title: 'Заявки · подбор', icon: 'target', ready: true, roles: [M, S, K] },
    { id: 'radar', title: 'Радар', icon: 'radar', ready: true, roles: [K, S, A] },
  ]],
  ['Рост', [
    { id: 'marketing', title: 'Маркетинг', icon: 'trend', ready: true, roles: [K] },
    { id: 'campaigns', title: 'Рассылки', icon: 'mega', ready: true, roles: [K] },
    { id: 'promo', title: 'Промокоды и рефералы', icon: 'gift', ready: true, roles: [K] },
    { id: 'collections', title: 'Подборки и баннеры', icon: 'image', ready: true, roles: [K] },
    { id: 'abtests', title: 'A/B-тесты', icon: 'flask', ready: true, roles: [K, A] },
  ]],
  ['Деньги', [
    { id: 'money', title: 'Монетизация', icon: 'wallet', ready: true, roles: [F] },
    { id: 'plans', title: 'Тарифы', icon: 'tag', ready: true, roles: [F, K] },
    { id: 'payments', title: 'Платежи', icon: 'coins', ready: true, roles: [F] },
  ]],
  ['Сервис', [
    { id: 'support', title: 'Поддержка', icon: 'chat', ready: true, roles: [S] },
    { id: 'content', title: 'Контент и переводы', icon: 'globe', ready: true, roles: [K, S] },
  ]],
  ['Система', [
    { id: 'staff', title: 'Сотрудники и роли', icon: 'shield', ready: true, roles: [] },
    { id: 'audit', title: 'Аудит', icon: 'audit', ready: true, roles: [] },
    { id: 'monitor', title: 'Мониторинг', icon: 'act', ready: true, roles: [A] },
    { id: 'settings', title: 'Настройки', icon: 'set', ready: true, roles: '*' },
    { id: 'appearance', title: 'Внешний вид', icon: 'palette', ready: true, roles: '*' },
  ]],
];

export const NAV_BY_ID: Record<string, NavItem> = Object.fromEntries(NAV.flatMap(([, items]) => items.map(i => [i.id, i])));

/** URL path of a section. */
export const pathOf = (id: string) => (id === 'dash' ? '/' : '/' + id);

export function canSee(roles: Role[], id: string): boolean {
  if (roles.includes('ADMIN')) return true;
  const n = NAV_BY_ID[id];
  if (!n) return true;
  return n.roles === '*' || n.roles.some(r => roles.includes(r));
}

/** Menu groups in the order the user chose on «Внешний вид»; new groups keep their place at the end. */
export function orderedNav(order: string[]): [string, NavItem[]][] {
  if (!order.length) return NAV;
  const rank = (g: string) => { const i = order.indexOf(g); return i < 0 ? order.length + NAV.findIndex(([n]) => n === g) : i; };
  return [...NAV].sort((a, b) => rank(a[0]) - rank(b[0]));
}
