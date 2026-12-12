// Builds reliability.json — how often "top form vs bottom form" best bets have won,
// per league and calendar month, over each league's last 5 completed seasons.
// Re-creates the app's Best Bets logic for every finished match as it would have
// looked the day before kick-off, then tallies wins (the qualifying team winning).
//
// Required environment variable:  AF_KEY   — API-Football API key
// Optional:                       ONLY     — one league code (e.g. AF_GER_BL) to rebuild just that
//                                 SEASONS  — how many completed seasons to use (default 5)

import fs from 'node:fs';

const AF_BASE = 'https://v3.football.api-sports.io';
const AF_KEY  = process.env.AF_KEY;
const ONLY    = (process.env.ONLY || '').trim();
const SEASONS_WANTED = parseInt(process.env.SEASONS || '5', 10);
const OUT_PATH = new URL('../reliability.json', import.meta.url);
const FORM_WINDOWS = [8, 6, 4];   // the app's Form dropdown options — one rating set is built for each

if (!AF_KEY) { console.error('Missing required environment variable: AF_KEY'); process.exit(1); }

const LEAGUES = [
  { code: 'AF_ENG_PL',  label: 'Premier League',    afName: 'Premier League',    afCountry: 'England', isoCode: null },
  { code: 'AF_ENG_CH',  label: 'Championship',      afName: 'Championship',      afCountry: 'England', isoCode: null },
  { code: 'AF_ENG_L1',  label: 'League One',        afName: 'League One',        afCountry: 'England', isoCode: null },
  { code: 'AF_ENG_L2',  label: 'League Two',        afName: 'League Two',        afCountry: 'England', isoCode: null },
  { code: 'AF_ENG_NL',  label: 'National League',   afName: 'National League',   afCountry: 'England', isoCode: null },
  { code: 'AF_ESP_LL',  label: 'La Liga',           afName: 'La Liga',           afCountry: 'Spain', isoCode: 'es' },
  { code: 'AF_ESP_SD',  label: 'Segunda División',  afName: 'Segunda Division',  afAlt: ['Segunda División', 'La Liga 2', 'LaLiga 2', 'LaLiga Hypermotion', 'LaLiga SmartBank'], afCountry: 'Spain', isoCode: 'es' },
  { code: 'AF_GER_BL',  label: 'Bundesliga',        afName: 'Bundesliga',    afCountry: 'Germany', isoCode: 'de' },
  { code: 'AF_GER_2BL', label: '2. Bundesliga',     afName: '2. Bundesliga', afCountry: 'Germany', isoCode: 'de' },
  { code: 'AF_GER_3L',  label: '3. Liga',           afName: '3. Liga',       afCountry: 'Germany', isoCode: 'de' },
  { code: 'AF_ITA_SA',  label: 'Serie A',           afName: 'Serie A', afCountry: 'Italy', isoCode: 'it' },
  { code: 'AF_ITA_SB',  label: 'Serie B',           afName: 'Serie B', afCountry: 'Italy', isoCode: 'it' },
  { code: 'AF_ITA_SC',  label: 'Serie C',           afName: 'Serie C', afCountry: 'Italy', isoCode: 'it' },
  { code: 'AF_BRA_SA',  label: 'Brasileirão',       afName: 'Serie A',    afCountry: 'Brazil', isoCode: 'br' },
  { code: 'AF_BRA_SB',  label: 'Serie B',           afName: 'Serie B',    afCountry: 'Brazil', isoCode: 'br' },
  { code: 'AF_FRA_L1',  label: 'Ligue 1',           afName: 'Ligue 1',    afCountry: 'France', isoCode: 'fr' },
  { code: 'AF_FRA_L2',  label: 'Ligue 2',           afName: 'Ligue 2',    afCountry: 'France', isoCode: 'fr' },
  { code: 'AF_NED_ED',  label: 'Eredivisie',        afName: 'Eredivisie',     afCountry: 'Netherlands', isoCode: 'nl' },
  { code: 'AF_NED_ED2', label: 'Eerste Divisie',    afName: 'Eerste Divisie', afCountry: 'Netherlands', isoCode: 'nl' },
  { code: 'AF_POR_PL',  label: 'Primeira Liga',     afName: 'Primeira Liga', afCountry: 'Portugal', isoCode: 'pt' },
  { code: 'AF_POR_L2',  label: 'Liga Portugal 2',   afName: 'Liga Portugal 2', afCountry: 'Portugal', isoCode: 'pt' },
  { code: 'AF_ARG_LP',  label: 'Liga Profesional',  afName: 'Liga Profesional Argentina', afCountry: 'Argentina', isoCode: 'ar' },
  { code: 'AF_ARG_PN',  label: 'Primera Nacional',  afName: 'Primera Nacional', afCountry: 'Argentina', isoCode: 'ar' },
  { code: 'AF_AUT_BL',  label: 'Bundesliga (AUT)',  afName: 'Bundesliga',      afCountry: 'Austria', isoCode: 'at' },
  { code: 'AF_BEL_PL',  label: 'Pro League',        afName: 'Jupiler Pro League', afCountry: 'Belgium', isoCode: 'be' },
  { code: 'AF_CRO_HNL', label: 'HNL',               afName: 'HNL',             afCountry: 'Croatia', isoCode: 'hr' },
  { code: 'AF_MEX_LM',  label: 'Liga MX',           afName: 'Liga MX',         afCountry: 'Mexico', isoCode: 'mx' },
  { code: 'AF_MEX_EX',  label: 'Liga de Expansión', afName: 'Liga de Expansion MX', afCountry: 'Mexico', isoCode: 'mx' },
  { code: 'AF_SCO_PR',  label: 'Premiership',       afName: 'Premiership',   afCountry: 'Scotland', isoCode: null },
  { code: 'AF_SCO_CH',  label: 'Championship (SCO)',afName: 'Championship',  afCountry: 'Scotland', isoCode: null },
  { code: 'AF_SWE_AS',  label: 'Allsvenskan',       afName: 'Allsvenskan',     afCountry: 'Sweden', isoCode: 'se' },
  { code: 'AF_TUR_SL',  label: 'Süper Lig',         afName: 'Super Lig',       afCountry: 'Turkey', isoCode: 'tr' },
  { code: 'AF_USA_MLS', label: 'MLS',               afName: 'Major League Soccer', afCountry: 'USA', isoCode: 'us' },
  { code: 'AF_SUI_SL',  label: 'Super League',      afName: 'Super League',    afCountry: 'Switzerland', isoCode: 'ch' },
  { code: 'AF_CHI_PD',  label: 'Primera División',  afName: 'Primera Division', afCountry: 'Chile', isoCode: 'cl' },
  { code: 'AF_CHN_SL',  label: 'Super League',      afName: 'Super League',    afCountry: 'China', isoCode: 'cn' },
  { code: 'AF_COL_PA',  label: 'Primera A',         afName: 'Primera A',       afCountry: 'Colombia', isoCode: 'co' },
  { code: 'AF_DEN_SL',  label: 'Superliga',         afName: 'Superliga',       afCountry: 'Denmark', isoCode: 'dk' },
  { code: 'AF_ECU_LP',  label: 'Liga Pro',          afName: 'Liga Pro',        afCountry: 'Ecuador', isoCode: 'ec' },
  { code: 'AF_FIN_VL',  label: 'Veikkausliiga',     afName: 'Veikkausliiga',   afCountry: 'Finland', isoCode: 'fi' },
  { code: 'AF_GRE_SL',  label: 'Super League 1',    afName: 'Super League 1',  afCountry: 'Greece', isoCode: 'gr' },
  { code: 'AF_JPN_J1',  label: 'J1 League',         afName: 'J1 League',       afCountry: 'Japan', isoCode: 'jp' },
  { code: 'AF_KOR_K1',  label: 'K League 1',        afName: 'K League 1',      afCountry: 'South Korea', isoCode: 'kr' },
  { code: 'AF_PER_L1',  label: 'Liga 1',            afName: 'Liga 1',          afCountry: 'Peru', isoCode: 'pe' },
  { code: 'AF_POL_EK',  label: 'Ekstraklasa',       afName: 'Ekstraklasa',     afCountry: 'Poland', isoCode: 'pl' },
  { code: 'AF_UKR_PL',  label: 'Premier League',    afName: 'Premier League',  afCountry: 'Ukraine', isoCode: 'ua' },
  { code: 'AF_URU_PD',  label: 'Primera División',  afName: 'Primera Division', afCountry: 'Uruguay', isoCode: 'uy' },
  { code: 'AF_SAU_PL',  label: 'Pro League',  afName: 'Pro League',  afCountry: 'Saudi Arabia',   isoCode: 'sa' },
  { code: 'AF_NOR_EL',  label: 'Eliteserien', afName: 'Eliteserien', afCountry: 'Norway',         isoCode: 'no' },
  { code: 'AF_CZE_FL',  label: 'Czech Liga',  afName: 'Czech Liga',  afCountry: 'Czech Republic', isoCode: 'cz' },
];

// ── Paced fetch with retry-with-backoff on rate-limit errors ──
let _lastAfCall = 0;
async function afFetch(path) {
  const wait = Math.max(0, _lastAfCall + 300 - Date.now());
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  _lastAfCall = Date.now();

  let attempt = 0;
  const maxAttempts = 5;
  while (true) {
    const res = await fetch(AF_BASE + path, { headers: { 'x-apisports-key': AF_KEY } });
    const json = await res.json();
    if (json.errors && Object.keys(json.errors).length > 0) {
      const msg = Object.values(json.errors).join('; ');
      const isRateLimit = msg.toLowerCase().includes('too many requests') || msg.toLowerCase().includes('rate');
      if (isRateLimit && attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(1000 * Math.pow(2, attempt - 1), 15000);
        console.log(`  [retry ${attempt}/${maxAttempts}] ${path} — waiting ${backoff}ms`);
        await new Promise(r => setTimeout(r, backoff));
        _lastAfCall = Date.now();
        continue;
      }
      throw new Error(msg);
    }
    return json;
  }
}


function bestBetCutoff(teamCount) {
  return teamCount <= 16 ? 2 : 3;
}

const _countryNameCache = {};
async function resolveCountryName(afCountry, isoCode) {
  const cacheKey = isoCode || afCountry;
  if (_countryNameCache[cacheKey]) return _countryNameCache[cacheKey];

  if (isoCode && /^[a-z]{2}$/i.test(isoCode)) {
    try {
      const data = await afFetch(`/countries?code=${encodeURIComponent(isoCode.toUpperCase())}`);
      const match = (data.response || [])[0];
      if (match) {
        _countryNameCache[cacheKey] = match.name;
        return match.name;
      }
    } catch { /* fall through to name search */ }
  }

  try {
    const data = await afFetch(`/countries?search=${encodeURIComponent(afCountry)}`);
    const match = (data.response || [])[0];
    const canonical = match ? match.name : afCountry;
    _countryNameCache[cacheKey] = canonical;
    return canonical;
  } catch {
    return afCountry;
  }
}

// Fetch a country's full league list ONCE and cache it — every league belonging
// to that country shares this single result, cutting total API calls dramatically.
const _countryLeaguesCache = {};
async function fetchCountryLeagues(afCountry, isoCode) {
  const canonicalCountry = await resolveCountryName(afCountry, isoCode);
  if (_countryLeaguesCache[canonicalCountry]) return _countryLeaguesCache[canonicalCountry];
  const data = await afFetch(`/leagues?country=${encodeURIComponent(canonicalCountry)}`);
  const all = data.response || [];
  _countryLeaguesCache[canonicalCountry] = all;
  return all;
}

// Lower-case and strip accents so "Segunda División" matches "Segunda Division"
const normLeagueName = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

async function resolveLeagueInfo(afName, afCountry, isoCode, afAlt, isTopTier) {
  const all = await fetchCountryLeagues(afCountry, isoCode);
  const nameLow = normLeagueName(afName);
  const names = [nameLow, ...(afAlt || []).map(normLeagueName)];

  let match = null;
  for (const n of names) {
    match = all.find(r => normLeagueName(r.league?.name) === n) || null;
    if (match) break;
  }
  if (!match) {
    match = all.find(r => {
      const rn = normLeagueName(r.league?.name);
      return rn && (rn.includes(nameLow) || nameLow.includes(rn));
    }) || null;
  }
  // Only a top-flight league may fall back to the country's first league — a lower
  // division doing this would silently report the top league's data instead
  if (!match && isTopTier) {
    match = all.find(r => r.league?.type === 'League') || all[0] || null;
  }

  if (!match) throw new Error(`Could not resolve ${afName} (${afCountry})`);
  return { id: match.league.id, seasons: match.seasons || [] };
}


// ── Back-test one league-season ──
// Returns { byMonth: { 1..12: { w, n } } } for finished matches that would have been flagged.
function backtestSeason(standingsGroup, matches, formWindow) {
  const finished = matches
    .filter(m => m.status === 'FINISHED' && m.hg !== null && m.hg !== undefined && m.ag !== null && m.ag !== undefined)
    .sort((a, b) => a.t - b.t);

  const teams = standingsGroup.map(row => ({
    id: row.team.id, pts: 0, gd: 0, results: [], formPts: 0,
  }));
  const teamMap = Object.fromEntries(teams.map(t => [t.id, t]));
  const byMonth = {};
  let ptr = 0;   // finished[0..ptr) have been applied to the table

  const apply = m => {
    const h = teamMap[m.home], a = teamMap[m.away];
    if (!h || !a) return;
    h.gd += m.hg - m.ag; a.gd += m.ag - m.hg;
    if (m.hg > m.ag)      { h.pts += 3; }
    else if (m.hg < m.ag) { a.pts += 3; }
    else                  { h.pts += 1; a.pts += 1; }
    h.results.unshift(m.hg > m.ag ? 3 : m.hg < m.ag ? 0 : 1);
    a.results.unshift(m.ag > m.hg ? 3 : m.ag < m.hg ? 0 : 1);
    if (h.results.length > formWindow) h.results.pop();
    if (a.results.length > formWindow) a.results.pop();
  };

  for (const m of finished) {
    // State as of the end of the day before this match (same as the app's range lookup)
    const dayBefore = new Date(m.t - 24 * 3600 * 1000);
    dayBefore.setUTCHours(23, 59, 59, 999);
    while (ptr < finished.length && finished[ptr].t <= dayBefore.getTime()) { apply(finished[ptr]); ptr++; }

    const home = teamMap[m.home], away = teamMap[m.away];
    if (!home || !away) continue;
    for (const t of teams) t.formPts = t.results.reduce((s, p) => s + p, 0);

    const allZeroForm = teams.every(t => t.formPts === 0);
    if (allZeroForm) continue;       // nothing played yet — no form to rank on
    // Ties broken by season points, then goal difference so far, then id (neutral — the live app
    // uses today's table order here, which would leak the final standings into a back-test)
    const sorted = [...teams].sort((a, b) =>
      b.formPts - a.formPts || b.pts - a.pts || b.gd - a.gd || a.id - b.id
    );
    const n = sorted.length;
    if (n < 6) continue;
    const cutoff = bestBetCutoff(n);
    const top = new Set(sorted.slice(0, cutoff).map(t => t.id));
    const bottom = new Set(sorted.slice(n - cutoff).map(t => t.id));

    const mo = new Date(m.t).getUTCMonth() + 1;
    const record = won => {
      if (!byMonth[mo]) byMonth[mo] = { w: 0, n: 0 };
      byMonth[mo].n++; if (won) byMonth[mo].w++;
    };
    if (top.has(m.home) && bottom.has(m.away)) record(m.hg > m.ag);
    if (top.has(m.away) && bottom.has(m.home)) record(m.ag > m.hg);
  }
  return byMonth;
}

async function loadSeason(leagueId, year) {
  const standRes = await afFetch(`/standings?league=${leagueId}&season=${year}`);
  const group = standRes.response?.[0]?.league?.standings?.[0] || [];
  if (group.length === 0) return null;
  const fixRes = await afFetch(`/fixtures?league=${leagueId}&season=${year}`);
  const matches = (fixRes.response || []).map(f => ({
    status: ['FT', 'AET', 'PEN'].includes(f.fixture.status.short) ? 'FINISHED' : 'SCHEDULED',
    t: new Date(f.fixture.date).getTime(),
    home: f.teams.home.id, away: f.teams.away.id,
    hg: f.goals.home, ag: f.goals.away,
  }));
  // Same fixtures, back-tested once per form window — no extra API calls
  const out = {};
  for (const w of FORM_WINDOWS) out[w] = backtestSeason(group, matches, w);
  return out;
}

async function main() {
  let existing = { leagues: {} };
  try { existing = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')); } catch { /* first run */ }
  if (!existing.leagues) existing.leagues = {};

  const today = new Date().toISOString().slice(0, 10);
  const todo = LEAGUES.filter(l => !ONLY || l.code === ONLY);
  if (todo.length === 0) { console.error(`No league with code ${ONLY}`); process.exit(1); }
  console.log(`Building reliability data for ${todo.length} league(s), last ${SEASONS_WANTED} completed seasons`);

  const failures = {};
  for (const leagueDef of todo) {
    process.stdout.write(`${leagueDef.afCountry} ${leagueDef.label}: `);
    try {
      const isTopTier = LEAGUES.find(l => l.afCountry === leagueDef.afCountry)?.code === leagueDef.code;
      const info = await resolveLeagueInfo(leagueDef.afName, leagueDef.afCountry, leagueDef.isoCode, leagueDef.afAlt, isTopTier);

      // Completed seasons only (end date already passed), newest first
      const seasons = info.seasons
        .filter(s => s.end && s.end < today && s.coverage?.standings !== false)
        .sort((a, b) => b.year - a.year)
        .slice(0, SEASONS_WANTED);

      const windows = Object.fromEntries(FORM_WINDOWS.map(w => [w, { months: {} }]));
      const used = [];
      for (const s of seasons) {
        try {
          const perWindow = await loadSeason(info.id, s.year);
          if (!perWindow) { process.stdout.write(`${s.year}:no data `); continue; }
          used.push(s.year);
          for (const w of FORM_WINDOWS) {
            for (const [mo, c] of Object.entries(perWindow[w])) {
              const months = windows[w].months;
              if (!months[mo]) months[mo] = { w: 0, n: 0 };
              months[mo].w += c.w; months[mo].n += c.n;
            }
          }
          process.stdout.write(`${s.year}:ok `);
        } catch (e) {
          process.stdout.write(`${s.year}:ERR(${e.message}) `);
        }
      }
      if (used.length === 0) throw new Error('no usable seasons');
      existing.leagues[leagueDef.code] = { seasons: used.sort((a, b) => b - a), windows };
      const tot = Object.values(windows[8].months).reduce((a, c) => ({ w: a.w + c.w, n: a.n + c.n }), { w: 0, n: 0 });
      console.log(`→ last-8: ${tot.w}/${tot.n} bets won`);
    } catch (e) {
      failures[leagueDef.code] = e.message;
      console.log(`FAILED: ${e.message}`);
    }
  }

  existing.generated = new Date().toISOString();
  existing.seasonsRequested = SEASONS_WANTED;
  fs.writeFileSync(OUT_PATH, JSON.stringify(existing));
  console.log(`\nWrote reliability.json — ${Object.keys(existing.leagues).length} leagues` +
    (Object.keys(failures).length ? `, ${Object.keys(failures).length} failed: ${Object.keys(failures).join(', ')}` : ''));
}

main().catch(err => { console.error('Job failed:', err); process.exit(1); });
