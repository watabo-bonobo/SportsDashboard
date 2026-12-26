import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { EventData, Sport } from './types';
import {
  activeAbsences,
  buildBoard,
  buildSummary,
  formatClock,
  formatDate,
  isKashimaEvent,
  jstDateKey,
  JAPAN,
  KASHIMA,
  relativeDay,
  SPORT_LABEL,
} from './schedule';
import { validateEventData } from './validate';
import { AbsenceCard, AbsenceList, EventRow, FeaturedCard, OpponentCard, ResultRow, SquadTable, StandingsTable, SummaryBar, TeamFormCard } from './components';

// 絞り込みボタンの並び（鹿島はサッカーの中のチーム絞り込み）
const FILTER_ORDER: SportFilter[] = ['all', 'baseball', 'soccer', 'kashima', 'handball', 'basketball', 'volleyball', 'tabletennis'];
const PREFS_KEY = 'sports-dashboard:prefs';

type SportFilter = Sport | 'all' | 'kashima';

type RightTab = 'results' | 'standings' | 'squad';
/** スマホで1つずつ切り替えて出す内容。form と squad は鹿島で絞り込んだときだけ */
type MobileView = 'next' | 'form' | 'upcoming' | RightTab;

const MOBILE_VIEWS: [MobileView, string][] = [
  ['next', '注目'],
  ['upcoming', '予定'],
  ['results', '結果'],
  ['standings', '順位表'],
];
const KASHIMA_VIEWS: [MobileView, string][] = [
  ['next', '次の試合'],
  ['form', '調子・不在'],
  ['upcoming', '予定'],
  ['results', '結果'],
  ['standings', '順位'],
  ['squad', 'メンバー'],
];

interface Prefs {
  sport: SportFilter;
  featuredOnly: boolean;
}

const DEFAULT_PREFS: Prefs = { sport: 'all', featuredOnly: false };

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Prefs>;
      const sport = saved.sport && FILTER_ORDER.includes(saved.sport) ? saved.sport : 'all';
      return { sport, featuredOnly: Boolean(saved.featuredOnly) };
    }
  } catch {
    // localStorage が使えない環境でも既定値で動く
  }
  return DEFAULT_PREFS;
}

/** ?now=2026-10-07 で「今日」を差し替えられる（表示確認用） */
function currentTime(): Date {
  const param = new URLSearchParams(location.search).get('now');
  if (param) {
    const d = new Date(param.includes('T') ? param : `${param}T12:00:00+09:00`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function FeaturedToggle({ prefs, setPrefs, label }: { prefs: Prefs; setPrefs: Dispatch<SetStateAction<Prefs>>; label: string }) {
  return (
    <label className="toggle" title="日本代表の試合と注目の大会だけを表示">
      <input
        type="checkbox"
        checked={prefs.featuredOnly}
        disabled={prefs.sport === 'kashima'}
        onChange={(e) => setPrefs((p) => ({ ...p, featuredOnly: e.target.checked }))}
      />
      {label}
    </label>
  );
}

export default function App() {
  const [data, setData] = useState<EventData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [now, setNow] = useState(currentTime);

  const [rightTab, setRightTab] = useState<RightTab>('results');
  // スマホでは1画面に収めるため、内容を切り替えて1つずつ表示する
  const [mobileView, setMobileView] = useState<MobileView>('upcoming');
  const [loading, setLoading] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);

  // 最新の events.json を取り直す（更新ボタンからも呼ぶ）
  const load = useCallback(() => {
    setLoading(true);
    // キャッシュに古いファイルが残っていても確実に最新を取るため、クエリを付ける
    fetch(`${import.meta.env.BASE_URL}data/events.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<EventData>;
      })
      .then((d) => {
        const problems = validateEventData(d);
        if (problems.length) console.warn('events.json に問題があります:\n' + problems.join('\n'));
        setData(d);
        setError(null);
        setFetchedAt(new Date());
        setNow(currentTime());
      })
      .catch((e: unknown) => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  // 日付が変わったら表示を更新
  useEffect(() => {
    const t = setInterval(() => setNow(currentTime()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // 保存できなくても動作には影響しない
    }
  }, [prefs]);

  const visible = useMemo(() => {
    if (!data) return null;
    if (prefs.sport === 'kashima') {
      // 鹿島の試合だけを出す（「日本代表・注目のみ」の切り替えは関係させない）
      return data.events.filter(isKashimaEvent);
    }
    return data.events.filter(
      (e) => (prefs.sport === 'all' || e.sport === prefs.sport) && (!prefs.featuredOnly || e.featured),
    );
  }, [data, prefs]);
  const side = prefs.sport === 'kashima' ? KASHIMA : JAPAN;
  const standings = useMemo(
    () =>
      (data?.standings ?? []).filter((t) =>
        prefs.sport === 'kashima' ? t.rows.some((r) => KASHIMA.is(r.team)) : prefs.sport === 'all' || t.sport === prefs.sport,
      ),
    [data, prefs.sport],
  );
  const board = useMemo(() => {
    if (!visible) return null;
    const b = buildBoard(visible, now);
    // 鹿島で絞り込んだときは、次の鹿島の試合を「注目」に出す
    if (prefs.sport === 'kashima') {
      const next = b.ongoing[0] ?? b.upcoming[0]?.events[0];
      return { ...b, nextFeatured: next ? [next] : [] };
    }
    return b;
  }, [visible, now, prefs.sport]);
  // 鹿島で絞り込んだときは、J1 順位表の鹿島の行から調子（直近5試合・順位の推移）を出す
  const kashimaRow =
    prefs.sport === 'kashima'
      ? data?.standings?.find((t) => t.id === 'jleague-j1')?.rows.find((r) => KASHIMA.is(r.team))
      : undefined;
  // 鹿島で絞り込んだときは、メンバー表と出られない選手も出す
  const squad = prefs.sport === 'kashima' ? data?.kashima : undefined;
  const absences = useMemo(() => activeAbsences(squad, now), [squad, now]);
  // 鹿島以外に切り替えたらメンバーのタブは無いので結果に戻す
  const tab = rightTab === 'squad' && !squad ? 'results' : rightTab;
  const views = (prefs.sport === 'kashima' ? KASHIMA_VIEWS : MOBILE_VIEWS).filter(
    ([key]) => (key !== 'squad' || squad) && (key !== 'form' || squad || kashimaRow),
  );
  // 鹿島だけの表示を選んだまま他の競技に切り替えたら、近い内容に移す
  const view = views.some(([key]) => key === mobileView) ? mobileView : mobileView === 'form' ? 'next' : 'results';
  const area = view === 'standings' || view === 'squad' ? 'results' : view;
  const chooseView = (key: MobileView) => {
    setMobileView(key);
    if (key === 'results' || key === 'standings' || key === 'squad') setRightTab(key);
  };
  // PC の右パネルのタブ。画面の幅が変わっても同じ内容が出るよう、スマホ側の選択もそろえる
  const chooseTab = (key: RightTab) => {
    setRightTab(key);
    setMobileView((v) => (v === 'results' || v === 'standings' || v === 'squad' ? key : v));
  };
  const next = data?.kashimaNext;
  const opponent = next && board?.nextFeatured[0]?.id === next.eventId && prefs.sport === 'kashima' ? next : undefined;
  const summary = useMemo(() => (visible ? buildSummary(visible, now, side) : null), [visible, now, side]);

  const today = jstDateKey(now);
  const filters = FILTER_ORDER.map((key) => ({
    key,
    label: key === 'all' ? 'すべて' : key === 'kashima' ? KASHIMA.label : SPORT_LABEL[key],
  }));

  return (
    <div className="app">
      <header className="header">
        <div className="title">
          <h1>スポーツ観戦ダッシュボード</h1>
          <p className="lead">応援している競技の予定、放送・配信、結果、順位をまとめて確認できます。</p>
        </div>
        <div className="freshness">
          <p>
            <span className="label">今日</span>
            {formatDate(today)}
          </p>
          <p>
            <span className="label">データ更新</span>
            {data ? (
              <>
                <span className="wide-only">{data.updatedAt.slice(0, 5)}</span>
                {data.updatedAt.slice(5)}
              </>
            ) : (
              '―'
            )}
          </p>
          <button type="button" className="refresh" onClick={load} disabled={loading}>
            <span className={loading ? 'spin' : undefined} aria-hidden="true">
              ↻
            </span>
            {loading ? (
              '更新中…'
            ) : (
              <span>
                <span className="refresh-long">最新に</span>更新
              </span>
            )}
          </button>
          <p className="fetched" aria-live="polite">
            {fetchedAt && !loading ? `${formatClock(fetchedAt)} に読み込みました` : ''}
          </p>
        </div>
      </header>

      <nav className="filters" aria-label="絞り込み">
        <div className="segmented" role="group" aria-label="競技">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={prefs.sport === f.key}
              onClick={() => setPrefs((p) => ({ ...p, sport: f.key }))}
            >
              {f.label}
            </button>
          ))}
        </div>
        <FeaturedToggle prefs={prefs} setPrefs={setPrefs} label="日本代表・注目のみ表示" />
      </nav>

      {error && <p className="notice">データを読み込めませんでした（{error}）。時間をおいて「最新に更新」を押してください。</p>}
      {!board && !error && <p className="notice">読み込み中…</p>}

      {board && summary && (
        <>
          <SummaryBar summary={summary} side={side} />
          <nav className="views" aria-label="表示する内容">
            {views.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => chooseView(key)}>
                {label}
              </button>
            ))}
            {prefs.sport !== 'kashima' && <FeaturedToggle prefs={prefs} setPrefs={setPrefs} label="代表・注目" />}
          </nav>

          <main className={`grid show-${area}`}>
            <section className="panel area-next" aria-labelledby="h-next">
              <h2 id="h-next" className="panel-title">
                {prefs.sport === 'kashima' ? (
                  '次の試合と調子'
                ) : (
                  <>
                    次の注目試合・大会<span className="count">競技ごと</span>
                  </>
                )}
              </h2>
              <div className="panel-body featured" key={`${prefs.sport}-${view}`}>
                {board.nextFeatured.length === 0 && <p className="empty">予定されている注目試合はありません</p>}
                {board.nextFeatured.map((e) => (
                  <FeaturedCard key={e.id} event={e} now={now} />
                ))}
                {opponent && <OpponentCard next={opponent} />}
                {squad && <AbsenceCard absences={absences} players={squad.players} label={KASHIMA.label} />}
                {kashimaRow && <TeamFormCard row={kashimaRow} label={KASHIMA.label} />}
              </div>
            </section>

            <section className="panel area-upcoming" aria-labelledby="h-upcoming">
              <h2 id="h-upcoming" className="panel-title">
                これからの予定<span className="count">{board.upcoming.reduce((n, g) => n + g.events.length, board.ongoing.length)}件</span>
              </h2>
              <div className="panel-body" key={prefs.sport}>
                {board.ongoing.length > 0 && (
                  <div className="day">
                    <h3 className="day-head is-today">開催中・本日</h3>
                    {board.ongoing.map((e) => (
                      <EventRow key={e.id} event={e} />
                    ))}
                  </div>
                )}
                {board.upcoming.length === 0 && board.ongoing.length === 0 && <p className="empty">予定はありません</p>}
                {board.upcoming.map((g) => (
                  <div className="day" key={g.date}>
                    <h3 className={`day-head${g.date === today ? ' is-today' : ''}`}>
                      {formatDate(g.date)}
                      <span className="rel">{relativeDay(g.date, now)}</span>
                    </h3>
                    {g.events.map((e) => (
                      <EventRow key={e.id} event={e} />
                    ))}
                  </div>
                ))}
              </div>
            </section>

            <section className="panel area-results" aria-labelledby="h-results">
              <div className="panel-title tabs" role="tablist" aria-label="結果と順位表">
                <h2 id="h-results" className="visually-hidden">
                  最近の結果・順位表
                </h2>
                <button
                  type="button"
                  role="tab"
                  id="tab-results"
                  aria-selected={tab === 'results'}
                  aria-controls="tabpanel-right"
                  onClick={() => chooseTab('results')}
                >
                  {squad ? '結果' : '最近の結果'}
                  <span className="count">{board.results.length}件</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tab-standings"
                  aria-selected={tab === 'standings'}
                  aria-controls="tabpanel-right"
                  onClick={() => chooseTab('standings')}
                >
                  {squad ? '順位' : '順位表'}
                  <span className="count">{standings.length}表</span>
                </button>
                {squad && (
                  <button
                    type="button"
                    role="tab"
                    id="tab-squad"
                    aria-selected={tab === 'squad'}
                    aria-controls="tabpanel-right"
                    onClick={() => chooseTab('squad')}
                  >
                    メンバー<span className="count">{squad.players.length}人</span>
                  </button>
                )}
              </div>
              <div
                className="panel-body"
                // 切り替えたら、いちばん上から見せる
                key={`${prefs.sport}-${tab}`}
                id="tabpanel-right"
                role="tabpanel"
                aria-labelledby={`tab-${tab}`}
              >
                {tab === 'squad' && squad ? (
                  <>
                    <section className="standings squad-absences" aria-label="出られない選手">
                      <h3 className="standings-title">
                        <span>出られない選手</span>
                        <span className="count">代表・負傷・出場停止</span>
                      </h3>
                      <AbsenceList absences={absences} players={squad.players} />
                    </section>
                    <SquadTable squad={squad} absences={absences} />
                  </>
                ) : tab === 'results' ? (
                  <>
                    <p className="panel-note">直近30日</p>
                    {board.results.length === 0 && <p className="empty">直近30日の結果はありません</p>}
                    {board.results.map((e) => (
                      <ResultRow key={e.id} event={e} now={now} side={side} />
                    ))}
                  </>
                ) : (
                  <>
                    {standings.length === 0 && <p className="empty">この競技の順位表はありません</p>}
                    {standings.map((t) => (
                      <StandingsTable key={t.id} table={t} side={side === KASHIMA ? side : undefined} />
                    ))}
                  </>
                )}
              </div>
            </section>
          </main>
        </>
      )}

      <footer className="footer">
        <p className="phone-only">情報元：各リーグ・連盟の公式サイトほか（1時間ごとに収集）</p>
        <p className="wide-only">
          情報元：JFA、Ｊリーグ公式、鹿島アントラーズ公式、NPB、MLB、日本バレーボール協会、リーグＨ、テレ東卓球NEWS ほか報道・公式発表。1時間ごとに自動で集めています。
        </p>
        <p className="wide-only">放送・配信予定は変更されることがあります。最新の情報は各公式サイトでご確認ください。</p>
      </footer>
    </div>
  );
}
