import { tr } from '../i18n';
/** Russian names of audit actions (codes from the services' audit() calls). Unknown codes are shown as they are. */
const ACTION: Record<string, string> = {
  'listing.edit': tr('Изменил объявление'), 'listing.moderate': tr('Проверил объявление'), 'listing.hide': tr('Скрыл объявление'), 'listing.unhide': tr('Вернул объявление'),
  'listing.own_create': tr('Разместил объявление'), 'listing.own_edit': tr('Изменил своё объявление'), 'listing.own_delete': tr('Удалил своё объявление'), 'listing.own_rented': tr('Отметил «сдана»'),
  'report.accept': tr('Принял жалобу'), 'report.reject': tr('Отклонил жалобу'),
  'duplicate.merge': tr('Склеил повторы'), 'duplicate.distinct': tr('Отметил как разные'),
  'district.create': tr('Добавил район'), 'district.edit': tr('Изменил район'),
  'complex.create': tr('Добавил ЖК'), 'complex.edit': tr('Изменил ЖК'), 'complex.import': tr('Импортировал ЖК'), 'complex.relink': tr('Перепривязал объявления к ЖК'),
  'agent.create': tr('Добавил риелтора'), 'agent.edit': tr('Изменил риелтора'), 'agent.delete': tr('Удалил риелтора'), 'agent.assign': tr('Назначил риелтора'),
  'selection.run': tr('Запустил отбор'), 'selection.publish': tr('Опубликовал из отбора'), 'selection.settings': tr('Изменил настройки отбора'),
  'collection.create': tr('Создал подборку'), 'collection.update': tr('Изменил подборку'),
  'banner.create': tr('Создал баннер'), 'banner.update': tr('Изменил баннер'),
  'client.block': tr('Заблокировал клиента'), 'client.unblock': tr('Разблокировал клиента'),
  'realtor.verified': tr('Подтвердил риелтора'), 'realtor.rejected': tr('Отклонил риелтора'),
  'agency.create': tr('Создал агентство'), 'agency.rename': tr('Переименовал агентство'), 'agency.delete': tr('Удалил агентство'), 'agency.invite': tr('Пригласил в агентство'),
  'agency.join': tr('Вступил в агентство'), 'agency.leave': tr('Вышел из агентства'), 'agency.remove': tr('Исключил из агентства'),
  'staff.create': tr('Пригласил сотрудника'), 'staff.roles': tr('Изменил роли сотрудника'), 'staff.enable': tr('Включил доступ сотруднику'), 'staff.disable': tr('Отключил доступ сотруднику'),
  'plan.create': tr('Создал тариф'), 'plan.update': tr('Изменил тариф'),
  'subscription.create': tr('Оформил подписку'), 'subscription.cancel': tr('Отменил подписку'),
  'payment.create': tr('Внёс платёж'), 'payment.refund': tr('Отметил возврат'),
  'promo.create': tr('Создал промокод'), 'promo.update': tr('Изменил промокод'),
  'link.create': tr('Создал ссылку с меткой'), 'link.update': tr('Изменил ссылку с меткой'),
  'campaign.create': tr('Создал рассылку'), 'campaign.update': tr('Изменил рассылку'), 'campaign.launch': tr('Запустил рассылку'), 'campaign.schedule': tr('Запланировал рассылку'), 'campaign.cancel': tr('Отменил рассылку'),
  'experiment.create': tr('Создал A/B-тест'), 'experiment.update': tr('Изменил A/B-тест'), 'experiment.start': tr('Запустил A/B-тест'), 'experiment.stop': tr('Завершил A/B-тест'),
  'source.add': tr('Добавил источник'), 'source.edit': tr('Изменил источник'),
  'parser.edit': tr('Изменил парсер'), 'parser.run': tr('Запустил парсер'), 'parser.stop': tr('Остановил парсер'),
  'setting.update': tr('Изменил настройки'), 'content.update': tr('Изменил тексты'),
  'ticket.reply': tr('Ответил в поддержке'), 'ticket.status': tr('Изменил статус обращения'),
  'request.status': tr('Изменил статус заявки'),
};

export const actionLabel = (code: string): string => ACTION[code] ?? code;

/** Who did it: staff name, a client's name looked up separately, or the raw id. */
export function actorLabel(row: { actor_id: string; actor_name: string | null }, clients: Record<string, string | undefined> = {}): { name: string; client: boolean } {
  if (row.actor_name) return { name: row.actor_name, client: false };
  if (row.actor_id === 'system') return { name: tr('Система'), client: false };
  const c = clients[row.actor_id];
  if (c) return { name: c, client: true };
  return { name: row.actor_id.slice(0, 8), client: false };
}
