import { tr } from '../i18n';
/** Russian text for a field-level validation failure from the API (details.field / details.reason). */
const REASON: Record<string, string> = {
  required: tr('Обязательное поле'),
  too_short: tr('Слишком коротко'),
  too_long: tr('Слишком длинно'),
  out_of_range: tr('Значение вне допустимого диапазона'),
  https: tr('Нужна ссылка, начинающаяся с https://'),
  unknown_field: tr('Неизвестное поле'),
  duplicate_key: tr('Ключи вариантов повторяются'),
  weights_sum_100: tr('Сумма долей должна быть 100%'),
  hours_0_23: tr('Часы: целые числа от 0 до 23'),
  duplicate: tr('Значения повторяются'),
  experiment_and_variant_together: tr('Выберите вариант теста'),
  free_plan_required: tr('Бесплатный тариф нельзя отключить'),
  invalid: tr('Неверное значение'),
};

export function reasonText(reason: unknown): string {
  return (typeof reason === 'string' && REASON[reason]) || REASON.invalid;
}

/** The field an API error points at, if it is a validation error naming one. */
export function errorField(e: { code?: string; details?: Record<string, unknown> } | null | undefined): { field: string; text: string } | null {
  if (!e || !e.details || typeof e.details.field !== 'string') return null;
  if (e.code && e.code !== 'VALIDATION_ERROR' && e.code !== 'ALREADY_EXISTS') return null;
  return { field: e.details.field, text: e.code === 'ALREADY_EXISTS' ? tr('Такое значение уже занято') : reasonText(e.details.reason) };
}
