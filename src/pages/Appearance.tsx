import { useState, type ReactNode } from 'react';
import { NAV, orderedNav } from '../nav';
import { CardHead, Icon, PageHead, Pill, Seg, Switch, useApp } from '../ui/kit';
import { ACCENTS, resetUi, resolvedMode, setUi, useUi, type MenuPos, type Mode, type Ui } from '../theme';
import { getLang, LANGS, plural, setLang, tr, type Lang } from '../i18n';

/** «Внешний вид»: theme, accent, menu and density. Saved in this browser only. */
export function Appearance() {
  const ui = useUi();
  const { toast } = useApp();
  const dark = resolvedMode(ui) === 'dark';
  return (
    <>
      <PageHead title={tr('Внешний вид')} sub={tr('Настройки сохраняются в этом браузере и не влияют на других сотрудников')}>
        <button className="btn" onClick={() => { resetUi(); toast(tr('Вернули стандартный вид')); }}><Icon n="reset" s={15} />{tr('Сбросить')}</button>
      </PageHead>
      <div className="g31 ap">
        <div className="col" style={{ gap: 14 }}>
          <div className="card">
            <CardHead title={tr('Тема')} sub={ui.mode === 'system' ? tr('Как в системе: сейчас {0}', { '0': dark ? tr('тёмная') : tr('светлая') }) : undefined} />
            <div className="g3">
              {([['light', tr('Светлая')], ['dark', tr('Тёмная')], ['system', tr('Как в системе')]] as [Mode, string][]).map(([m, title]) => (
                <Opt key={m} on={ui.mode === m} title={title} onClick={() => setUi({ mode: m })}>
                  {m === 'system'
                    ? <div className="pv split"><Mini tone="light" /><Mini tone="dark" /></div>
                    : <div className="pv"><Mini tone={m} /></div>}
                </Opt>
              ))}
            </div>

            <Row title={tr('Акцентный цвет')} sub={tr('Кнопки, активные фильтры, графики. Ночью цвет становится светлее, по умолчанию молочный')}>
              <div className="row" style={{ gap: 8 }} role="radiogroup" aria-label={tr('Акцентный цвет')}>
                {ACCENTS.map(a => (
                  <button key={a.id} role="radio" aria-checked={ui.accent === a.id} title={a.title} aria-label={a.title}
                    className={'swatch' + (ui.accent === a.id ? ' on' : '')} onClick={() => setUi({ accent: a.id })}
                    style={{ background: `linear-gradient(135deg, ${a.light} 50%, ${a.dark} 50%)` }} />
                ))}
              </div>
            </Row>
          </div>

          <div className="card">
            <CardHead title={tr('Меню')} />
            <div className="g3">
              {([['left', tr('Слева')], ['right', tr('Справа')], ['top', tr('Сверху')]] as [MenuPos, string][]).map(([m, title]) => (
                <Opt key={m} on={ui.menu === m} title={title} onClick={() => setUi({ menu: m })}>
                  <div className={'pv lay l-' + m}><i className="lm" /><span className="lc"><b /><b /><b /></span></div>
                </Opt>
              ))}
            </div>
            <Row title={tr('Цвет меню')} sub={ui.menu === 'top' ? tr('Для верхнего меню тоже') : tr('Контрастное — тёмная полоса, мягкое — в цвет карточек')}>
              <Seg value={ui.menuTone} options={[['dark', tr('Контрастное')], ['light', tr('Мягкое')]]} onChange={v => setUi({ menuTone: v })} />
            </Row>
          </div>

          <div className="card">
            <CardHead title={tr('Плотность и форма')} />
            <Row title={tr('Компактный режим')} sub={tr('Меньше отступов: в таблицах помещается больше строк')}>
              <Switch on={ui.compact} onChange={v => setUi({ compact: v })} label={tr('Компактный режим')} />
            </Row>
            <Row title={tr('Скругление углов')} sub="8 / 12 / 16 px">
              <Seg value={ui.radius} options={[['sm', tr('Меньше')], ['md', tr('Среднее')], ['lg', tr('Больше')]]} onChange={v => setUi({ radius: v })} />
            </Row>
            <Row title={tr('Язык панели')} sub={tr('Русский, узбекский или английский. Страница перезагрузится')}>
              <select className="inp s" style={{ width: 160 }} value={getLang()} onChange={e => setLang(e.target.value as Lang)} aria-label={tr('Язык панели')}>
                {LANGS.map(([l, title]) => <option key={l} value={l}>{title}</option>)}
              </select>
            </Row>
          </div>

          <MenuOrder ui={ui} />
        </div>

        <div className="col" style={{ gap: 14, position: 'sticky', top: 0, alignSelf: 'flex-start' }}>
          <Preview />
        </div>
      </div>
    </>
  );
}

function Opt({ on, title, onClick, children }: { on: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={'opt' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on}>
      {children}
      <span className="row between"><b>{title}</b>{on && <span className="ok"><Icon n="check" s={12} w={3} /></span>}</span>
    </button>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="aprow">
      <div className="grow"><b className="sb6">{title}</b>{sub && <div className="xs f3" style={{ marginTop: 2 }}>{sub}</div>}</div>
      {children}
    </div>
  );
}

/** Small picture of the panel in one theme. Colours are fixed so it reads the same in both themes. */
function Mini({ tone }: { tone: 'light' | 'dark' }) {
  return (
    <div className={'mini ' + tone}>
      <i className="ms" />
      <span className="mc"><b /><b className="s" /><em /></span>
    </div>
  );
}

/** Order of menu groups: arrows or drag. */
function MenuOrder({ ui }: { ui: Ui }) {
  const groups = orderedNav(ui.groups).map(([g, items]) => ({ g, icon: items[0].icon, n: items.length }));
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= groups.length || from === to) return;
    const next = groups.map(x => x.g);
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setUi({ groups: next });
  };
  const custom = ui.groups.length > 0 && ui.groups.join() !== NAV.map(([g]) => g).join();
  return (
    <div className="card">
      <CardHead title={tr('Порядок разделов меню')} sub={tr('Перетащите строку или нажмите стрелки')}>
        {custom && <button className="btn s" onClick={() => setUi({ groups: [] })}>{tr('По умолчанию')}</button>}
      </CardHead>
      <div className="col" style={{ gap: 6 }}>
        {groups.map((x, i) => (
          <div key={x.g} className={'ord' + (drag === i ? ' drag' : '')} draggable
            onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; }}
            onDragOver={e => { e.preventDefault(); if (drag !== null && drag !== i) { move(drag, i); setDrag(i); } }}
            onDragEnd={() => setDrag(null)}>
            <span className="f3" style={{ cursor: 'grab', display: 'flex' }}><Icon n="drag" s={16} /></span>
            <span className="ki"><Icon n={x.icon} s={15} /></span>
            <b className="sb6 grow">{tr(x.g)}</b>
            <span className="xs f3">{x.n} {plural(x.n, tr('раздел'), tr('раздела'), tr('разделов'))}</span>
            <button className="ic sm" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={tr('Поднять «{g}»', { g: tr(x.g) })}><Icon n="up" s={15} /></button>
            <button className="ic sm" disabled={i === groups.length - 1} onClick={() => move(i, i + 1)} aria-label={tr('Опустить «{g}»', { g: tr(x.g) })}><Icon n="down" s={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Live sample of common elements with the current settings. */
function Preview() {
  const [on, setOn] = useState(true);
  return (
    <div className="card">
      <CardHead title={tr('Предпросмотр')} sub={tr('Так выглядят элементы панели')} />
      <div className="col" style={{ gap: 12 }}>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn bp">{tr('Опубликовать')}</button>
          <button className="btn">{tr('Отклонить')}</button>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="chip on">{tr('Активные')}</span><span className="chip">{tr('Все')}</span>
          <Pill kind="dk" dot>{tr('Активно')}</Pill><Pill kind="bg">{tr('На проверке')}</Pill>
        </div>
        <div className="row between"><span className="sm">{tr('Уведомления')}</span><Switch on={on} onChange={setOn} label={tr('Уведомления')} /></div>
        <div className="card p0" style={{ boxShadow: 'none', border: '1px solid var(--line)' }}>
          <div className="tr" style={{ gridTemplateColumns: '1fr auto' }}><span><b className="sb6">{tr('#245 · 2-комн., 50 м²')}</b><div className="xs f3">{tr('Мирабад')}</div></span><b>$650</b></div>
          <div className="tr" style={{ gridTemplateColumns: '1fr auto' }}><span><b className="sb6">{tr('#246 · 3-комн., 72 м²')}</b><div className="xs f3">{tr('Юнусабад')}</div></span><b>$800</b></div>
        </div>
        <div className="row" style={{ gap: 8 }}><span className="prog"><i style={{ width: '64%' }} /></span><span className="xs f3">64%</span></div>
      </div>
    </div>
  );
}
