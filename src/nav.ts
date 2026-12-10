import type { Role } from './auth';
import { tr } from './i18n';

/** Sidebar structure from the approved prototype. ready=false pages are planned and show a placeholder. */
export type NavItem = { id: string; title: string; icon: string; ready: boolean; roles: Role[] | '*' };

const M: Role = 'MODERATOR', A: Role = 'ANALYST', K: Role = 'MARKETER', S: Role = 'SUPPORT', F: Role = 'FINANCE';

export const NAV: [string, NavItem[]][] = [
  ['Обзор', [
    { id: 'dash', title: tr('Дашборд'), icon: 'dash', ready: true, roles: '*' },
    { id: 'analytics', title: tr('Аналитика'), icon: 'rep', ready: true, roles: [A, K, F] },
    { id: 'reports', title: tr('Отчёты'), icon: 'file', ready: true, roles: [A, K, F] },
  ]],
  ['Каталог', [
    { id: 'listings', title: tr('Объявления'), icon: 'home', ready: true, roles: [M, S] },
    { id: 'moderation', title: tr('Модерация'), icon: 'flag', ready: true, roles: [M] },
    { id: 'dups', title: tr('Повторы'), icon: 'copy', ready: true, roles: [M] },
    { id: 'complexes', title: tr('Новостройки и ЖК'), icon: 'building', ready: true, roles: [M, A] },
  ]],
  ['Данные', [
    { id: 'sources', title: tr('Источники'), icon: 'rss', ready: true, roles: [A] },
    { id: 'parsers', title: tr('Парсеры'), icon: 'globe', ready: true, roles: [A] },
    { id: 'pipeline', title: tr('Конвейер'), icon: 'layers', ready: true, roles: [A] },
    { id: 'ai', title: tr('ИИ: разбор и расходы'), icon: 'cpu', ready: true, roles: [A] },
    { id: 'dicts', title: tr('Справочники'), icon: 'book', ready: true, roles: [A, M] },
  ]],
  ['Люди', [
    { id: 'clients', title: tr('Клиенты'), icon: 'users', ready: true, roles: [S, K, M] },
    { id: 'agents', title: tr('Наши риелторы'), icon: 'user', ready: true, roles: [M, S] },
    { id: 'realtors', title: tr('Риелторы и агентства'), icon: 'brief', ready: true, roles: [S, M] },
    { id: 'requests', title: tr('Заявки · подбор'), icon: 'target', ready: true, roles: [M, S, K] },
    { id: 'radar', title: tr('Радар'), icon: 'radar', ready: true, roles: [K, S, A] },
  ]],
  ['Рост', [
    { id: 'marketing', title: tr('Маркетинг'), icon: 'trend', ready: true, roles: [K] },
    { id: 'campaigns', title: tr('Рассылки'), icon: 'mega', ready: true, roles: [K] },
    { id: 'promo', title: tr('Промокоды и рефералы'), icon: 'gift', ready: true, roles: [K] },
    { id: 'collections', title: tr('Подборки и баннеры'), icon: 'image', ready: true, roles: [K] },
    { id: 'abtests', title: tr('A/B-тесты'), icon: 'flask', ready: true, roles: [K, A] },
  ]],
  ['Деньги', [
    { id: 'money', title: tr('Монетизация'), icon: 'wallet', ready: true, roles: [F] },
    { id: 'plans', title: tr('Тарифы'), icon: 'tag', ready: true, roles: [F, K] },
    { id: 'payments', title: tr('Платежи'), icon: 'coins', ready: true, roles: [F] },
  ]],
  ['Сервис', [
    { id: 'support', title: tr('Поддержка'), icon: 'chat', ready: true, roles: [S] },
    { id: 'content', title: tr('Контент и переводы'), icon: 'globe', ready: true, roles: [K, S] },
  ]],
  ['Система', [
    { id: 'staff', title: tr('Сотрудники и роли'), icon: 'shield', ready: true, roles: [] },
    { id: 'audit', title: tr('Аудит'), icon: 'audit', ready: true, roles: [] },
    { id: 'monitor', title: tr('Мониторинг'), icon: 'act', ready: true, roles: [A] },
    { id: 'settings', title: tr('Настройки'), icon: 'set', ready: true, roles: '*' },
    { id: 'appearance', title: tr('Внешний вид'), icon: 'palette', ready: true, roles: '*' },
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
