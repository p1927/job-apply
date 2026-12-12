// Harvest LinkedIn job cards through the public guest search endpoint (works when the new LinkedIn layout hides job ids).
// Use as the `code` of one BrowserOS neo `run` call. Needs any open linkedin.com tab (replace PAGE_ID with its page id).
// Set QUERY and PARAMS below. Output: TSV lines id<TAB>company<TAB>title<TAB>location, ready for
//   python3 tools/coverage.py - --add --source linkedin --category <cat>
// The endpoint returns 10 cards per page; this reads up to PAGES pages (start=0,10,20...). At HTTP 429 it stops and says so.
// PARAMS examples: location=Pune&f_TPR=r2592000 (past month) | geoId=102713980 (India) | f_WT=2 (remote filter).
// Tested 2026-12-12: needs credentials:'include' (without cookies LinkedIn returns a JavaScript challenge page), and DOMParser
// returns nothing for the bare <li> fragments, so the HTML is split and read with regular expressions.
// A 60 s `run` limit allows about 5 pages with the 2.5 s pause; for more pages make several calls with a different start.
const p = browser.page(PAGE_ID);                       // replace PAGE_ID
const QUERY = 'AI Engineer';                           // keywords
const PARAMS = 'location=Bengaluru&f_TPR=r2592000';    // extra query string
const FIRST = 0;                                       // first start offset (0, 50, 100 ...)
const PAGES = 5;
const acc = {};
let note = '';
for (let i = 0; i < PAGES; i++) {
  const url = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=' +
    encodeURIComponent(QUERY) + '&' + PARAMS + '&start=' + (FIRST + i * 10);
  const r = await p.evaluateInPage(async (u) => {
    const res = await fetch(u, { credentials: 'include' });
    const html = res.ok ? await res.text() : '';
    const clean = s => (s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
    const cards = html.split(/<li[\s>]/).slice(1).map(c => {
      const g = re => clean((c.match(re) || [])[1]);
      return { id: (c.match(/jobPosting:(\d+)/) || [])[1],
               title: g(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/),
               company: g(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/),
               location: g(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/) };
    }).filter(c => c.id && c.title);
    return { status: res.status, cards };
  }, url);
  const v = r.value ?? r;
  if (v.status === 429) { note = 'RATE LIMITED (429) at page ' + i; break; }
  if (!v.cards.length) { note = 'no more cards at page ' + i + ' (status ' + v.status + ')'; break; }
  v.cards.forEach(c => { acc[c.id] = c; });
  await sleep(2500);                                    // pace requests 2 to 3 seconds apart
}
const rows = Object.values(acc).map(c => [c.id, c.company, c.title, c.location].join('\t'));
return (note ? '# ' + note + '\n' : '') + (rows.length ? rows.join('\n') : '# HARVEST EMPTY');
