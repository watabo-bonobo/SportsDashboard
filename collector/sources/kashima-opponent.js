// 鹿島の次の試合の相手の情報（過去の対戦成績・相手の直近5試合・相手の得点上位・順位）
//   対戦成績と直近5試合: Ｊリーグ公式の試合ページ「スタッツ」（/match/…/stats/。試合が始まると内容が変わる）
//   得点上位: Ｊリーグ公式の選手スタッツ（クラブで絞り込んだ得点ランキング）
//   海外クラブ（ACL）: 上の2つには載らないので、ACL の日程・結果と順位表から直近の試合と順位を読む
import * as cheerio from 'cheerio';
import { resolveStreamedHtml } from './jleague.js';
import { seasonYear, teamKey } from './jleague-data.js';

const JLEAGUE = 'https://www.jleague.jp';
/** 得点上位として載せる人数 */
const SCORER_COUNT = 5;
const OUTCOME = { W: 'win', D: 'draw', L: 'loss' };

const clean = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();
const jstDate = (d) => new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
const isKashima = (s) => s.startsWith('鹿島');
const outcomeOf = (mine, theirs) => (mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw');

/**
 * 試合ページは1つのまとまりの途中も分割して届く（本来の位置が <template id="P:n">、中身が <div hidden id="S:n">）。
 * それを戻してから、共通の処理（B:n）に渡す
 */
export function resolveSegments($) {
  for (let round = 0; round < 30; round++) {
    let replaced = 0;
    $('div[hidden][id^="S:"]').each((_, el) => {
      const tpl = $(`template[id="P:${$(el).attr('id').slice(2)}"]`);
      if (!tpl.length) return;
      tpl.replaceWith($(el).html() ?? '');
      $(el).remove();
      replaced++;
    });
    if (!replaced) break;
  }
  return resolveStreamedHtml($);
}

/** 次の鹿島の試合（結果がまだ無い、今日以降でいちばん早いもの） */
export function nextKashimaMatch(events, now) {
  const today = jstDate(now);
  return events
    .filter((e) => e.sport === 'soccer' && e.home && e.away && !e.result && (isKashima(e.home) || isKashima(e.away)))
    .filter((e) => e.start.slice(0, 10) >= today)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))[0];
}

/** 「スタッツ」ページから、鹿島から見た通算成績・過去の対戦（新しい順）・相手の直近5試合（新しい順）を読む */
export function parseMatchStats(html) {
  const $ = resolveSegments(cheerio.load(html));
  const text = (el) => clean($(el).text());
  const out = {};

  const clubs = $('.o-page-header__club')
    .map((_, a) => ($(a).attr('href') ?? '').match(/^\/club\/([a-z0-9]+)\//)?.[1])
    .get();
  out.club = clubs.find((c) => c !== 'kashima');

  // 累積: 左のクラブの勝利数・右のクラブの勝利数・引き分け・試合数
  const total = $('.o-team-comparison--win-loss').first();
  if (total.length) {
    const played = Number(text(total.find('.o-team-comparison__total-matches-value')));
    const draw = Number(text(total.find('.o-team-comparison__total-matches-draw')).match(/(\d+)$/)?.[1]);
    const wins = total
      .find('.o-team-comparison__win-total.o-team-comparison__win-info')
      .map((_, el) => Number(text(el)))
      .get();
    const names = total
      .find('.o-team-comparison__club-name')
      .map((_, el) => text(el))
      .get();
    const mine = names.findIndex(isKashima);
    // 数が合わないとき（並びが変わったとき）は、誤った成績を出さない
    if (played > 0 && wins.length === 2 && names.length === 2 && mine >= 0 && wins[0] + wins[1] + draw === played) {
      out.total = { played, win: wins[mine], draw, loss: wins[1 - mine] };
    }
  }

  const meetings = [];
  $('.m-matchup-history__link').each((_, a) => {
    const date = text($(a).find('.m-matchup-history__date')).match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    const names = $(a)
      .find('.m-matchup-history__team-name[data-media="pc"]')
      .map((__, el) => text(el))
      .get();
    const scores = $(a)
      .find('.m-matchup-history__score')
      .map((__, el) => text(el))
      .get();
    if (!date || names.length !== 2 || scores.length !== 2 || !scores.every((s) => /^\d+$/.test(s))) return;
    const home = isKashima(names[0]);
    if (!home && !isKashima(names[1])) return;
    const [h, w] = scores.map(Number);
    const [mine, theirs] = home ? [h, w] : [w, h];
    meetings.push({
      date: `${date[1]}-${date[2].padStart(2, '0')}-${date[3].padStart(2, '0')}`,
      home,
      score: `${mine}-${theirs}`,
      outcome: outcomeOf(mine, theirs),
      competition: text($(a).find('.m-matchup-history__season')).replace(/^明治安田(生命)?/, ''),
    });
  });
  if (meetings.length) out.meetings = meetings.sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 5);

  $('.o-team-comparison--past-games .o-team-comparison__wrapper').each((_, box) => {
    const href = $(box).find('.o-team-comparison__club-icon').attr('href') ?? '';
    if (!href || href.includes('/club/kashima/')) return;
    const heads = $(box).find('.o-team-comparison__stats-title-horizontal-line');
    const results = $(box).find('.o-team-comparison__match-result');
    const comps = $(box).find('.o-team-comparison__match-tournament[data-media="pc"]');
    if (heads.length !== results.length) return;
    const form = [];
    heads.each((i, el) => {
      const head = text(el).match(/^vs (.+) \((H|A)\)$/);
      const result = text(results[i]).match(/^([WDL])\s*(\d+)\s*-\s*(\d+)/);
      if (!head || !result) return;
      const competition = comps.length === heads.length ? text(comps[i]).replace(/^明治安田/, '') : undefined;
      form.push({
        opponent: head[1],
        home: head[2] === 'H',
        score: `${result[2]}-${result[3]}`,
        outcome: OUTCOME[result[1]],
        competition,
      });
    });
    if (form.length) out.form = form.slice(0, 5);
  });
  return out;
}

/** クラブで絞り込んだ得点ランキング: 上位の選手と、最後の人と同じ得点で載せきれなかった人数 */
export function parseScorers(html, count = SCORER_COUNT) {
  const $ = resolveSegments(cheerio.load(html));
  const all = [];
  $('.m-ranking-player-list-item[name][score]').each((_, el) => {
    const pos = clean($(el).find('.m-ranking-player-list-item__player-position').text()).match(/^(GK|DF|MF|FW)\s*(\d+)?/);
    const goals = Number($(el).attr('score'));
    if (!(goals > 0)) return;
    all.push({
      player: clean($(el).attr('name')),
      position: pos?.[1],
      number: pos?.[2] ? Number(pos[2]) : undefined,
      goals,
    });
  });
  const scorers = all.sort((a, b) => b.goals - a.goals).slice(0, count);
  const last = scorers.at(-1)?.goals;
  return { scorers, tied: all.slice(count).filter((p) => p.goals === last).length };
}

/** ACL の日程・結果ページから、海外クラブどうしの試合も含めて、そのチームの終わった試合を新しい順に読む */
export function parseAclForm(html, team, count = 5) {
  const $ = resolveStreamedHtml(cheerio.load(html));
  const key = teamKey(team);
  const games = [];
  $('.m-schedule--game-over[id]').each((_, el) => {
    const id = $(el).attr('id').match(/^(\d{4})(\d{2})(\d{2})\d{2}$/);
    const name = (side, media) =>
      clean($(el).find(`.m-schedule__team-${side} .m-schedule__team-name[data-media="${media}"]`).first().text());
    const scores = $(el)
      .find('.m-schedule__match-info .m-schedule__score')
      .map((__, s) => $(s).text().trim())
      .get()
      .filter((s) => /^\d+$/.test(s));
    if (!id || scores.length < 2) return;
    const home = teamKey(name('home', 'pc')) === key;
    if (!home && teamKey(name('away', 'pc')) !== key) return;
    const [h, a] = scores.map(Number);
    const [mine, theirs] = home ? [h, a] : [a, h];
    games.push({
      date: `${id[1]}-${id[2]}-${id[3]}`,
      opponent: name(home ? 'away' : 'home', 'sp') || name(home ? 'away' : 'home', 'pc'),
      home,
      score: `${mine}-${theirs}`,
      outcome: outcomeOf(mine, theirs),
    });
  });
  return games.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, count);
}

/** 順位表のページから、正式名が team の行だけを読む（海外クラブはクラブページへのリンクが無いので名前で照合する） */
export function parseStanding(html, team, table) {
  const $ = resolveStreamedHtml(cheerio.load(html));
  const key = teamKey(team);
  const tr = $('tr.o-table__row')
    .toArray()
    .find((el) => teamKey($(el).find('.o-table__club span[data-media="pc"]').first().text()) === key);
  if (!tr) return undefined;
  const num = (cell) => Number(clean($(tr).find(`.o-table__cell--${cell}`).first().text()));
  const row = { table, rank: num('ranking'), points: num('point'), win: num('win'), draw: num('draw'), loss: num('loss') };
  // 読めない欄があれば（表の形が変わったとき）出さない
  return row.rank > 0 && Object.values(row).slice(1).every(Number.isInteger) ? row : undefined;
}

/**
 * 次の相手の情報を集める。取れなかった項目は、同じ試合の前回分があればそれを残す
 * @returns {{ next: object | undefined, report: string[] }}
 */
export async function collectNextOpponent(events, now, fetchText, previous) {
  const match = nextKashimaMatch(events, now);
  if (!match) return { next: undefined, report: ['✓ 鹿島の次の相手: 予定なし'] };
  const opponent = isKashima(match.home) ? match.away : match.home;
  const prev = previous?.eventId === match.id ? previous : undefined;
  const next = { eventId: match.id, opponent };
  const problems = [];
  const attempt = async (label, fn) => {
    try {
      await fn();
    } catch (e) {
      problems.push(`${label}: ${e.message}`);
    }
  };

  let club;
  if (/^https:\/\/www\.jleague\.jp\/match\//.test(match.source ?? '')) {
    const url = `${match.source.replace(/[?#].*$/, '').replace(/\/$/, '')}/stats/`;
    await attempt('対戦成績', async () => {
      const got = parseMatchStats(await fetchText(url));
      club = got.club;
      if (got.total) next.total = got.total;
      if (got.meetings) next.meetings = got.meetings;
      if (got.form) next.form = got.form;
      if (got.total || got.meetings || got.form) next.source = url;
    });
  }

  if (club) {
    // 相手の所属リーグは、直近のリーグ戦の大会名（"J2リーグ"）で決める
    const league = next.form?.map((f) => f.competition?.match(/^J([123])リーグ/)?.[1]).find(Boolean) ?? prev?.league?.slice(1);
    if (league) {
      next.league = `J${league}`;
      const y = seasonYear(now);
      const url = `${JLEAGUE}/j${league}/stats/player/${y}-${String(y + 1).slice(2)}/score/search-list/?club=${club}`;
      await attempt('得点上位', async () => {
        const { scorers, tied } = parseScorers(await fetchText(url));
        if (!scorers.length) return;
        next.scorers = scorers;
        next.scorersTied = tied;
        next.scorersSource = url;
      });
      await attempt('順位', async () => {
        next.standing = parseStanding(await fetchText(`${JLEAGUE}/j${league}/standings/`), opponent, `J${league}`);
      });
    }
  } else if (/ACL/.test(match.competition)) {
    const base = `${JLEAGUE}/${match.competition === 'ACL Two' ? 'acl2' : 'acle'}`;
    await attempt('ACL の結果・順位', async () => {
      const html = await fetchText(`${base}/match/`);
      const form = parseAclForm(html, opponent);
      if (form.length) {
        next.form = form.map((f) => ({ ...f, competition: match.competition }));
        next.source ??= `${base}/match/`;
      }
      // ACL Two はグループごとに順位表が分かれるので、全体で1つの ACL エリートだけ順位を出す
      if (match.competition === 'ACLエリート') {
        next.standing = parseStanding(await fetchText(`${base}/standings/`), opponent, 'ACL');
      }
    });
  }

  const merged = { ...prev, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) };
  const has = [merged.total && '対戦成績', merged.form && '直近の試合', merged.scorers && '得点上位', merged.standing && '順位'].filter(Boolean);
  return {
    next: merged,
    report: [
      `${problems.length ? '✗' : '✓'} 鹿島の次の相手: ${opponent}（${has.join('・') || '情報なし'}）${problems.length ? ` ${problems.join(' / ')}` : ''}`,
    ],
  };
}
