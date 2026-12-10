/** Russian names of audit actions (codes from the services' audit() calls). Unknown codes are shown as they are. */
const ACTION: Record<string, string> = {
  'listing.edit': 'Изменил объявление', 'listing.moderate': 'Проверил объявление', 'listing.hide': 'Скрыл объявление', 'listing.unhide': 'Вернул объявление',
  'listing.own_create': 'Разместил объявление', 'listing.own_edit': 'Изменил своё объявление', 'listing.own_delete': 'Удалил своё объявление', 'listing.own_rented': 'Отметил «сдана»',
  'report.accept': 'Принял жалобу', 'report.reject': 'Отклонил жалобу',
  'duplicate.merge': 'Склеил повторы', 'duplicate.distinct': 'Отметил как разные',
  'district.create': 'Добавил район', 'district.edit': 'Изменил район',
  'complex.create': 'Добавил ЖК', 'complex.edit': 'Изменил ЖК', 'complex.import': 'Импортировал ЖК', 'complex.relink': 'Перепривязал объявления к ЖК',
  'agent.create': 'Добавил риелтора', 'agent.edit': 'Изменил риелтора', 'agent.delete': 'Удалил риелтора', 'agent.assign': 'Назначил риелтора',
  'selection.run': 'Запустил отбор', 'selection.publish': 'Опубликовал из отбора', 'selection.settings': 'Изменил настройки отбора',
  'collection.create': 'Создал подборку', 'collection.update': 'Изменил подборку',
  'banner.create': 'Создал баннер', 'banner.update': 'Изменил баннер',
  'client.block': 'Заблокировал клиента', 'client.unblock': 'Разблокировал клиента',
  'realtor.verified': 'Подтвердил риелтора', 'realtor.rejected': 'Отклонил риелтора',
  'agency.create': 'Создал агентство', 'agency.rename': 'Переименовал агентство', 'agency.delete': 'Удалил агентство', 'agency.invite': 'Пригласил в агентство',
  'agency.join': 'Вступил в агентство', 'agency.leave': 'Вышел из агентства', 'agency.remove': 'Исключил из агентства',
  'staff.create': 'Пригласил сотрудника', 'staff.roles': 'Изменил роли сотрудника', 'staff.enable': 'Включил доступ сотруднику', 'staff.disable': 'Отключил доступ сотруднику',
  'plan.create': 'Создал тариф', 'plan.update': 'Изменил тариф',
  'subscription.create': 'Оформил подписку', 'subscription.cancel': 'Отменил подписку',
  'payment.create': 'Внёс платёж', 'payment.refund': 'Отметил возврат',
  'promo.create': 'Создал промокод', 'promo.update': 'Изменил промокод',
  'link.create': 'Создал ссылку с меткой', 'link.update': 'Изменил ссылку с меткой',
  'campaign.create': 'Создал рассылку', 'campaign.update': 'Изменил рассылку', 'campaign.launch': 'Запустил рассылку', 'campaign.schedule': 'Запланировал рассылку', 'campaign.cancel': 'Отменил рассылку',
  'experiment.create': 'Создал A/B-тест', 'experiment.update': 'Изменил A/B-тест', 'experiment.start': 'Запустил A/B-тест', 'experiment.stop': 'Завершил A/B-тест',
  'source.add': 'Добавил источник', 'source.edit': 'Изменил источник',
  'parser.edit': 'Изменил парсер', 'parser.run': 'Запустил парсер', 'parser.stop': 'Остановил парсер',
  'setting.update': 'Изменил настройки', 'content.update': 'Изменил тексты',
  'ticket.reply': 'Ответил в поддержке', 'ticket.status': 'Изменил статус обращения',
  'request.status': 'Изменил статус заявки',
};

export const actionLabel = (code: string): string => ACTION[code] ?? code;

/** Who did it: staff name, a client's name looked up separately, or the raw id. */
export function actorLabel(row: { actor_id: string; actor_name: string | null }, clients: Record<string, string | undefined> = {}): { name: string; client: boolean } {
  if (row.actor_name) return { name: row.actor_name, client: false };
  if (row.actor_id === 'system') return { name: 'Система', client: false };
  const c = clients[row.actor_id];
  if (c) return { name: c, client: true };
  return { name: row.actor_id.slice(0, 8), client: false };
}
