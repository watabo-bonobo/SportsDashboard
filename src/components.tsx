import { Fragment } from 'react';
import type { Absence, Broadcast, FormResult, Goal, NextOpponent, OpponentGame, Sport, SportEvent, Squad, StandingRow, Standings } from './types';
import type { Side } from './schedule';
import {
  ABSENCE_LABEL,
  eventTitle,
  formatAbsencePeriod,
  groupGoals,
  formatDate,
  formatPeriod,
  formatChinaTime,
  formatTime,
  googleCalendarUrl,
  JAPAN,
  sideOutcome,
  relativeDay,
  SPORT_LABEL,
  startDateKey,
} from './schedule';
import type { Outcome, Summary } from './schedule';

const KIND_LABEL: Record<Broadcast['kind'], string> = { tv: '地上波', bs: 'BS/CS', net: '配信' };
const OUTCOME_LABEL: Record<Outcome, string> = { win: '勝', draw: '分', loss: '敗' };

export function SportTag({ sport }: { sport: Sport }) {
  return <span className={`tag sport-${sport}`}>{SPORT_LABEL[sport]}</span>;
}

function Broadcasts({ items }: { items?: Broadcast[] }) {
  if (!items?.length) return <p className="bc-none">放送・配信：未定</p>;
  return (
    <ul className="bcs" aria-label="放送・配信">
      {items.map((b) => (
        <li key={b.name} className={`bc bc-${b.kind}`} title={b.note}>
          <span className="bc-kind">{KIND_LABEL[b.kind]}</span>
          {b.url ? (
            <a href={b.url} target="_blank" rel="noreferrer">
              {b.name}
            </a>
          ) : (
            b.name
          )}
        </li>
      ))}
    </ul>
  );
}

function Links({ event }: { event: SportEvent }) {
  return (
    <div className="links">
      <a href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
        カレンダーに追加
      </a>
      {event.source && (
        <a href={event.source} target="_blank" rel="noreferrer">
          出典
        </a>
      )}
    </div>
  );
}

export function SummaryBar({ summary, side = JAPAN }: { summary: Summary; side?: Side }) {
  const { win, draw, loss } = summary.record;
  const items = [
    { label: '今日の試合・大会', short: '今日', value: summary.today, unit: '件' },
    { label: '今後7日間', short: '7日間', value: summary.week, unit: '件' },
    { label: 'うち地上波で見られる', short: 'うち地上波', value: summary.freeTv, unit: '件' },
  ];
  return (
    <section className="summary" aria-label="概要">
      {items.map((it) => (
        <div className="stat" key={it.label}>
          <p className="stat-label">
            <span className="wide-only">{it.label}</span>
            <span className="phone-only">{it.short}</span>
          </p>
          <p className="stat-value">
            {it.value}
            <span className="stat-unit">{it.unit}</span>
          </p>
        </div>
      ))}
      <div className="stat">
        <p className="stat-label">
          {side === JAPAN ? '日本代表' : side.label} 直近30日<span className="wide-only">の成績</span>
        </p>
        <p className="stat-value">
          {win}
          <span className="stat-unit">勝</span>
          {draw}
          <span className="stat-unit">分</span>
          {loss}
          <span className="stat-unit">敗</span>
        </p>
      </div>
    </section>
  );
}

/** 開始時刻を日本時間と中国時間で並べる（時刻未定なら「時間未定」だけ） */
function StartTimes({ event, inline = false }: { event: SportEvent; inline?: boolean }) {
  const cn = formatChinaTime(event);
  if (!cn) return <>{formatTime(event)}</>;
  return (
    <span className={`times${inline ? ' is-inline' : ''}`}>
      <span className="time-jp">
        <span className="tz">日本</span>
        {formatTime(event)}
      </span>
      <span className="time-cn">
        <span className="tz">中国</span>
        {cn}
      </span>
    </span>
  );
}

export function EventRow({ event }: { event: SportEvent }) {
  return (
    <article className={`row${event.featured ? ' is-featured' : ''}`}>
      <div className="when">
        {event.end ? formatPeriod(event) : <StartTimes event={event} />}
      </div>
      <div className="body">
        <p className="meta">
          <SportTag sport={event.sport} />
          <span>
            {event.competition}
            {event.round && ` ${event.round}`}
          </span>
        </p>
        <h4 className="match">{eventTitle(event)}</h4>
        {event.venue && <p className="venue">{event.venue}</p>}
        {event.note && <p className="note">{event.note}</p>}
      </div>
      <div className="side">
        <Broadcasts items={event.broadcasts} />
        <Links event={event} />
      </div>
    </article>
  );
}

function Scorers({ goals }: { goals: Goal[] }) {
  const column = (side: Goal['side']) => (
    <ul className={`scorers-${side}`}>
      {groupGoals(goals, side).map((r) => (
        <li key={r.player}>
          {r.player} <span className="minutes">{r.minutes.join(' ')}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="scorers" aria-label="得点者">
      {column('home')}
      <span className="scorers-mark">得点</span>
      {column('away')}
    </div>
  );
}

export function ResultRow({ event, now, side = JAPAN }: { event: SportEvent; now: Date; side?: Side }) {
  const r = event.result;
  const outcome = sideOutcome(event, side);
  const endKey = event.end ?? startDateKey(event);
  return (
    <article className={`result${event.featured ? ' is-featured' : ''}`}>
      <p className="meta">
        <SportTag sport={event.sport} />
        <span>
          {formatDate(endKey)}（{relativeDay(endKey, now)}）
        </span>
        <span className="muted">
          {event.competition}
          {event.round && ` ${event.round}`}
        </span>
      </p>
      {event.home && event.away ? (
        <div className="score">
          <span className="team home">{event.home}</span>
          <span className="pts">{r ? `${r.home} - ${r.away}` : '―'}</span>
          <span className="team away">{event.away}</span>
        </div>
      ) : (
        <h4 className="match">{eventTitle(event)}</h4>
      )}
      {event.goals && event.goals.length > 0 && <Scorers goals={event.goals} />}
      {event.note && <p className="note">{event.note}</p>}
      <div className="result-foot">
        {outcome && <span className={`outcome outcome-${outcome}`}>{side.label} {OUTCOME_LABEL[outcome]}</span>}
        {r?.note && <span>{r.note}</span>}
        {!r && <span className="muted">{event.home ? '結果は未反映です' : '大会終了'}</span>}
        {event.source && (
          <a className="push-right" href={event.source} target="_blank" rel="noreferrer">
            出典
          </a>
        )}
      </div>
    </article>
  );
}

export function FeaturedCard({ event, now }: { event: SportEvent; now: Date }) {
  const date = startDateKey(event);
  return (
    <article className={`card sport-${event.sport}`}>
      <p className="meta">
        <SportTag sport={event.sport} />
        <span className="countdown">{relativeDay(date, now)}</span>
      </p>
      <h3 className="card-match">{eventTitle(event)}</h3>
      <p className="card-when">
        {event.end ? (
          formatPeriod(event)
        ) : (
          <>
            {formatDate(date)} <StartTimes event={event} inline />
          </>
        )}
      </p>
      <div className="card-subs">
        <p className="card-sub" title={event.competition}>
          {event.competition}
          {event.round && ` ${event.round}`}
        </p>
        {event.venue && (
          <p className="card-sub" title={event.venue}>
            {event.venue}
          </p>
        )}
      </div>
      {event.note && (
        <p className="card-sub note" title={event.note}>
          {event.note}
        </p>
      )}
      <Broadcasts items={event.broadcasts} />
    </article>
  );
}

export function StandingsTable({ table, side }: { table: Standings; side?: Side }) {
  const soccer = table.rows.some((r) => r.points !== undefined);
  const withForm = table.rows.some((r) => r.form?.length);
  return (
    <section className="standings" aria-label={`${table.title} 順位表`}>
      <h3 className="standings-title">
        <SportTag sport={table.sport} />
        <span>{table.title}</span>
        {table.source && (
          <a className="push-right" href={table.source} target="_blank" rel="noreferrer">
            出典
          </a>
        )}
      </h3>
      <table>
        <thead>
          <tr>
            <th scope="col">順位</th>
            <th scope="col" className="team-col">
              チーム
            </th>
            <th scope="col">試合</th>
            <th scope="col">勝</th>
            {soccer && <th scope="col">分</th>}
            <th scope="col">敗</th>
            {soccer ? (
              <>
                <th scope="col">差</th>
                <th scope="col">勝点</th>
              </>
            ) : (
              <th scope="col">差</th>
            )}
            {withForm && (
              <th scope="col" className="form-col">
                直近5試合
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.team} className={r.note || side?.is(r.team) ? 'is-featured' : undefined}>
              <td>{r.rank}</td>
              <th scope="row" className="team-col">
                {r.team}
                {r.note && <span className="row-note">{r.note}</span>}
              </th>
              <td>{r.played ?? '―'}</td>
              <td>{r.win}</td>
              {soccer && <td>{r.draw ?? 0}</td>}
              <td>{r.loss}</td>
              {soccer ? (
                <>
                  <td>{r.diff !== undefined && r.diff > 0 ? `+${r.diff}` : (r.diff ?? '―')}</td>
                  <td className="pts-col">{r.points}</td>
                </>
              ) : (
                <td>{r.gb ?? '―'}</td>
              )}
              {withForm && (
                <td className="form-col">
                  <FormBadges form={r.form} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {withForm && <p className="standings-note">直近5試合は左が古く、右が最新です。</p>}
    </section>
  );
}

/** "10/9 G大阪(H) 2-0 勝" */
function formText(f: FormResult): string {
  return `${formatDate(f.date)} ${f.opponent}(${f.home ? 'H' : 'A'}) ${f.score} ${OUTCOME_LABEL[f.outcome]}`;
}

/** 直近の勝敗。色だけに頼らず「勝・分・敗」の文字で示す（古い順に左から） */
export function FormBadges({ form }: { form?: FormResult[] }) {
  if (!form?.length) return <span className="form-none">―</span>;
  return (
    <span className="form" role="list" aria-label="直近の試合（古い順）">
      {form.map((f) => (
        <span key={f.date + f.opponent} role="listitem" className={`form-badge form-${f.outcome}`} title={formText(f)} aria-label={formText(f)}>
          {OUTCOME_LABEL[f.outcome]}
        </span>
      ))}
    </span>
  );
}

/** 鹿島など、応援クラブの調子（順位・直近5試合・順位の推移） */
export function TeamFormCard({ row, label }: { row: StandingRow; label: string }) {
  const ranks = row.ranks ?? [];
  const last = [...ranks].reverse().find((r) => r !== null) ?? row.rank;
  const prevIdx = ranks.length - 2;
  const prev = prevIdx >= 0 ? ranks[prevIdx] : null;
  const move = prev !== null && prev !== undefined ? prev - last : 0;
  return (
    <article className="card team-form sport-soccer">
      <p className="meta">
        <SportTag sport="soccer" />
        <span>{label}の調子（J1）</span>
      </p>
      <p className="team-form-rank">
        <span className="big">{row.rank}</span>位
        <span className="team-form-sub">
          勝点{row.points}・{row.win}勝{row.draw ?? 0}分{row.loss}敗
          {move !== 0 && <span className={move > 0 ? 'up' : 'down'}>{move > 0 ? `前節から${move}つ上昇` : `前節から${-move}つ下降`}</span>}
        </span>
      </p>
      {row.form?.length ? (
        <>
          <h4 className="team-form-head">直近5試合（新しい順）</h4>
          <ul className="team-form-list">
            {[...row.form].reverse().map((f) => (
              <li key={f.date + f.opponent}>
                <span className={`form-badge form-${f.outcome}`} aria-hidden="true">
                  {OUTCOME_LABEL[f.outcome]}
                </span>
                <span className="when">{formatDate(f.date)}</span>
                <span>
                  {f.opponent}
                  <span className="ha">{f.home ? 'ホーム' : 'アウェー'}</span>
                </span>
                <span className="team-form-score">{f.score}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {ranks.filter((r) => r !== null).length >= 2 && (
        <>
          <h4 className="team-form-head">順位の推移（節ごと）</h4>
          <RankChart ranks={ranks} teams={20} />
        </>
      )}
    </article>
  );
}

/** "2025-11-08" → "25/11/8" */
const shortDate = (d: string) => `${d.slice(2, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

function OpponentGames({ games }: { games: OpponentGame[] }) {
  return (
    <ul className="opp-games">
      {games.map((g, i) => (
        <li key={i} title={[g.date, g.competition].filter(Boolean).join(' ')}>
          <span className={`form-badge form-${g.outcome}`}>{OUTCOME_LABEL[g.outcome]}</span>
          <span className="opp-game-name">{g.opponent ?? (g.date && shortDate(g.date))}</span>
          <span className="ha">
            <span className="wide-only">{g.home ? 'ホーム' : 'アウェー'}</span>
            <span className="phone-only" title={g.home ? 'ホーム' : 'アウェー'}>
              {g.home ? '(H)' : '(A)'}
            </span>
          </span>
          <span className="opp-game-score">{g.score}</span>
        </li>
      ))}
    </ul>
  );
}

/** 次の相手の情報（過去の対戦成績・相手の直近5試合・相手の得点上位） */
export function OpponentCard({ next }: { next: NextOpponent }) {
  const { total, meetings, form, scorers, standing } = next;
  const missing = [!total && !meetings && '過去の対戦成績', !form && '直近の試合', !scorers && '得点上位の選手'].filter(Boolean);
  // 直近の試合がすべて同じ大会なら、見出しに大会名を出す
  const comp = form && new Set(form.map((f) => f.competition)).size === 1 ? form[0].competition : undefined;
  return (
    <article className="card opponent sport-soccer">
      <p className="meta">
        <span className="opp-name">相手：{next.opponent}</span>
        {standing && (
          <span>
            {standing.table} <b>{standing.rank}位</b> {standing.win}勝{standing.draw}分{standing.loss}敗
          </span>
        )}
      </p>
      {total && (
        <div className="opp-total">
          <p>
            <span className="opp-head">通算{total.played}試合（鹿島から見て）</span>
            <b>
              {total.win}勝{total.draw}分{total.loss}敗
            </b>
          </p>
          <div className="opp-bar" aria-hidden="true">
            {(['win', 'draw', 'loss'] as const).map(
              (k) => total[k] > 0 && <span key={k} className={`opp-bar-${k}`} style={{ flexGrow: total[k] }} />,
            )}
          </div>
        </div>
      )}
      <div className="opp-cols">
        {meetings && (
          <section>
            <h4 className="opp-head">鹿島との過去{meetings.length}試合</h4>
            <OpponentGames games={meetings} />
          </section>
        )}
        {form && (
          <section>
            <h4 className="opp-head">
              相手の直近{form.length}試合{comp && `（${comp}）`}
            </h4>
            <OpponentGames games={form} />
          </section>
        )}
      </div>
      {scorers && (
        <section>
          <h4 className="opp-head">相手の得点上位（今季{next.league}）</h4>
          <ul className="opp-scorers">
            {scorers.map((p) => (
              <li key={p.player}>
                <span className="opp-pos">
                  {p.position}
                  {p.number}
                </span>
                <span className="opp-game-name">{p.player}</span>
                <b>{p.goals}点</b>
              </li>
            ))}
            {next.scorersTied ? <li className="muted">ほか{next.scorersTied}人が{scorers[scorers.length - 1].goals}点</li> : null}
          </ul>
        </section>
      )}
      {missing.length > 0 && <p className="opp-missing">{missing.join('・')}は、Ｊリーグ公式から取得できていません。</p>}
      {(next.source || next.scorersSource) && (
        <p className="links opp-links">
          {next.source && (
            <a href={next.source} target="_blank" rel="noreferrer">
              出典（対戦・直近）
            </a>
          )}
          {next.scorersSource && (
            <a href={next.scorersSource} target="_blank" rel="noreferrer">
              出典（得点）
            </a>
          )}
        </p>
      )}
    </article>
  );
}

/** 節ごとの順位の折れ線。上が1位。値は点の横に出さず、最新だけ数字で示す */
export function RankChart({ ranks, teams }: { ranks: (number | null)[]; teams: number }) {
  // カードの幅（約240px）に合わせた座標。文字が小さくなりすぎないよう、表示幅に近い大きさで描く
  const W = 240;
  const H = 110;
  const pad = { l: 30, r: 30, t: 8, b: 20 };
  const n = ranks.length;
  const x = (i: number) => pad.l + (n === 1 ? 0 : (i * (W - pad.l - pad.r)) / (n - 1));
  const y = (rank: number) => pad.t + ((rank - 1) * (H - pad.t - pad.b)) / (teams - 1);
  const pts = ranks.map((r, i) => (r === null ? null : { i, r, x: x(i), y: y(r) })).filter((p) => p !== null);
  const path = pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const lastPt = pts[pts.length - 1];
  const desc = pts.map((p) => `第${p.i + 1}節 ${p.r}位`).join('、');
  return (
    <figure className="rank-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`順位の推移: ${desc}`}>
        {[1, 10, teams].map((r) => (
          <g key={r}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(r)} y2={y(r)} />
            <text className="axis" x={pad.l - 6} y={y(r)} dy="0.35em" textAnchor="end">
              {r}位
            </text>
          </g>
        ))}
        {[0, n - 1].map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 4} textAnchor="middle">
            第{i + 1}節
          </text>
        ))}
        <path className="line" d={path} />
        {pts.map((p) => (
          <circle key={p.i} className="dot" cx={p.x} cy={p.y} r={p === lastPt ? 4.5 : 3}>
            <title>{`第${p.i + 1}節 ${p.r}位`}</title>
          </circle>
        ))}
        {lastPt && (
          <text className="last" x={lastPt.x + 7} y={lastPt.y} dy="0.35em">
            {lastPt.r}位
          </text>
        )}
      </svg>
    </figure>
  );
}

/** 不在の種類のバッジ。色だけに頼らず文字を入れる */
function AbsenceBadge({ kind }: { kind: Absence['kind'] }) {
  return <span className={`absence-badge absence-${kind}`}>{ABSENCE_LABEL[kind]}</span>;
}

/** 出られない選手の一覧（代表招集・負傷・出場停止） */
export function AbsenceList({ absences, players }: { absences: Absence[]; players?: Squad['players'] }) {
  if (!absences.length) return <p className="empty">発表されている不在はありません</p>;
  const byId = new Map((players ?? []).map((p) => [p.id, p]));
  return (
    <ul className="absence-list">
      {absences.map((a) => {
        const p = a.playerId ? byId.get(a.playerId) : undefined;
        return (
          <li key={`${a.kind}-${a.player}-${a.source ?? ''}`}>
            <AbsenceBadge kind={a.kind} />
            <div className="absence-body">
              <p className="absence-who">
                {a.player}
                {p && (
                  <span className="absence-pos">
                    {p.position}
                    {p.number !== undefined && ` ${p.number}`}
                  </span>
                )}
              </p>
              <p className="absence-detail">{a.detail}</p>
              <p className="absence-when">
                {formatAbsencePeriod(a)}
                {a.source && (
                  <a href={a.source} target="_blank" rel="noreferrer">
                    発表
                  </a>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** 「次の試合と調子」に出す、出られない選手のカード */
export function AbsenceCard({ absences, players, label }: { absences: Absence[]; players: Squad['players']; label: string }) {
  return (
    <article className="card absences-card sport-soccer">
      <p className="meta">
        <SportTag sport="soccer" />
        <span>{label}の不在（代表・負傷・出場停止）</span>
      </p>
      <AbsenceList absences={absences} players={players} />
    </article>
  );
}

const POSITION_LABEL = { GK: 'GK（ゴールキーパー）', DF: 'DF（ディフェンダー）', MF: 'MF（ミッドフィルダー）', FW: 'FW（フォワード）' } as const;

/** 鹿島のメンバー表（今季 J1 の出場・得点・アシスト・警告・退場） */
export function SquadTable({ squad, absences }: { squad: Squad; absences: Absence[] }) {
  const absentKinds = new Map<string, Absence['kind'][]>();
  for (const a of absences) {
    if (!a.playerId) continue;
    absentKinds.set(a.playerId, [...(absentKinds.get(a.playerId) ?? []), a.kind]);
  }
  return (
    <section className="standings squad" aria-label="鹿島アントラーズのメンバー">
      <h3 className="standings-title">
        <SportTag sport="soccer" />
        <span>メンバーと今季J1の成績</span>
        {squad.source && (
          <a className="push-right" href={squad.source} target="_blank" rel="noreferrer">
            出典
          </a>
        )}
      </h3>
      <table>
        <thead>
          <tr>
            <th scope="col">番号</th>
            <th scope="col" className="team-col">
              選手
            </th>
            <th scope="col">出場</th>
            <th scope="col">得点</th>
            <th scope="col">
              {/* ほかの列（出場・得点・警告・退場）と同じ漢字2文字にそろえる。意味はポインタを当てると出る */}
              <abbr title="アシスト">助攻</abbr>
            </th>
            <th scope="col">警告</th>
            <th scope="col">退場</th>
          </tr>
        </thead>
        <tbody>
          {squad.players.map((p, i) => {
            const kinds = absentKinds.get(p.id) ?? [];
            const newPos = i === 0 || squad.players[i - 1].position !== p.position;
            return (
              <Fragment key={p.id}>
                {newPos && (
                  <tr className="squad-group">
                    <th scope="rowgroup" colSpan={7}>
                      {POSITION_LABEL[p.position]}
                    </th>
                  </tr>
                )}
                <tr>
                  <td>{p.number ?? '―'}</td>
                  <th scope="row" className="team-col">
                    <a href={p.url} target="_blank" rel="noreferrer" className="squad-name">
                      {p.name}
                    </a>
                    {kinds.map((k) => (
                      <AbsenceBadge key={k} kind={k} />
                    ))}
                  </th>
                  <td>{p.apps}</td>
                  <td className={p.goals ? 'pts-col' : 'zero'}>{p.goals}</td>
                  <td className={p.assists ? 'pts-col' : 'zero'}>{p.assists}</td>
                  <td className={p.yellow ? 'card-yellow' : 'zero'}>{p.yellow}</td>
                  <td className={p.red ? 'card-red' : 'zero'}>{p.red}</td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="standings-note">
        成績は今季の明治安田Ｊ１リーグ。Ｊリーグ公式の選手ページから集め、試合の翌日〜2日後に反映されます。負傷は鹿島公式の発表をもとに、その後に試合に出ると外れます。
      </p>
    </section>
  );
}
