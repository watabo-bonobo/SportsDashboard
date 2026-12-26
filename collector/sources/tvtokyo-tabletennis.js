// 卓球: テレ東卓球NEWS の大会日程（WTT・ITTF の主な大会）と放送・配信予定
import * as cheerio from 'cheerio';

export const name = 'テレ東卓球';

export function urls() {
  return ['https://www.tv-tokyo.co.jp/tabletennis/tournament/'];
}

/**
 * "1/19(火) – 1/24(日)" → { start, end }
 * 日付に年は書かれていないので、ページの年の見出し（data-schedule-year）を year で渡す
 */
export function parseRange(text, year) {
  const m = text
    .normalize('NFKC')
    .replace(/\(.*?\)|\s/g, '')
    .match(/^(\d{1,2})\/(\d{1,2})(?:[-–—~〜](?:(\d{1,2})\/)?(\d{1,2}))?$/);
  if (!m || !Number.isInteger(year)) return null;
  const sm = Number(m[1]);
  const sd = Number(m[2]);
  const em = m[3] ? Number(m[3]) : sm;
  const ed = m[4] ? Number(m[4]) : sd;
  const d = (yy, mm, dd) => `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return { start: d(year, sm, sd), end: d(em < sm ? year + 1 : year, em, ed) };
}

export function slugId(title) {
  return `tt-${title.replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '').toLowerCase()}`;
}

export function parse(html, url) {
  const $ = cheerio.load(html);
  const events = [];
  $('.p-schedule__event').each((_, el) => {
    const card = $(el);
    const title = card.find('.p-schedule__event-heading h4').text().trim();
    const year = Number(card.closest('[data-schedule-year]').attr('data-schedule-year'));
    const range = parseRange(card.find('.p-schedule__event-date').text(), year);
    if (!title || !range) return;
    const href = card.attr('href');
    events.push({
      id: slugId(title),
      sport: 'tabletennis',
      competition: /ITTF/.test(title) ? 'ITTF' : 'WTT',
      title,
      start: range.start,
      end: range.end,
      featured: /W杯|ファイナルズ|チャンピオンズ|スマッシュ|世界/.test(title),
      source: href ? new URL(href, url).toString() : url,
    });
  });
  // 年間日程のページなので0件はありえない。ページの作りが変わったことに気づけるよう失敗として報告する
  if (events.length === 0) throw new Error('大会を読み取れませんでした（ページの作りが変わった可能性）');
  return events;
}
