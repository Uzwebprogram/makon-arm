/** Russian text for a field-level validation failure from the API (details.field / details.reason). */
const REASON: Record<string, string> = {
  required: 'Обязательное поле',
  too_short: 'Слишком коротко',
  too_long: 'Слишком длинно',
  out_of_range: 'Значение вне допустимого диапазона',
  https: 'Нужна ссылка, начинающаяся с https://',
  unknown_field: 'Неизвестное поле',
  duplicate_key: 'Ключи вариантов повторяются',
  weights_sum_100: 'Сумма долей должна быть 100%',
  hours_0_23: 'Часы: целые числа от 0 до 23',
  duplicate: 'Значения повторяются',
  experiment_and_variant_together: 'Выберите вариант теста',
  free_plan_required: 'Бесплатный тариф нельзя отключить',
  invalid: 'Неверное значение',
};

export function reasonText(reason: unknown): string {
  return (typeof reason === 'string' && REASON[reason]) || REASON.invalid;
}

/** The field an API error points at, if it is a validation error naming one. */
export function errorField(e: { code?: string; details?: Record<string, unknown> } | null | undefined): { field: string; text: string } | null {
  if (!e || !e.details || typeof e.details.field !== 'string') return null;
  if (e.code && e.code !== 'VALIDATION_ERROR' && e.code !== 'ALREADY_EXISTS') return null;
  return { field: e.details.field, text: e.code === 'ALREADY_EXISTS' ? 'Такое значение уже занято' : reasonText(e.details.reason) };
}
