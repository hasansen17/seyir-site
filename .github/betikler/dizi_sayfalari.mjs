// Her dizi için /dizi/<id>/index.html (24 Kasım): uygulamanın index.html'i, başlık ve paylaşım önizlemesi (og:*) o diziye göre.
// Paylaşılan bağlantıda dizinin adı ve afişi görünür; Google dizileri adıyla bulur. Ayrıca sitemap.xml ve robots.txt.
// Katalog yayın sırasında Supabase'ten okunur; üretilen sayfalar git'e yazılmaz (TMDB verisi depoda tutulmaz), yalnızca yayınlanır.
// Kullanım: node .github/betikler/dizi_sayfalari.mjs _site
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';

const SITE = process.argv[2] || '_site';
const KOK = 'https://seyirdizi.app';
const KATALOG = 'https://mgyhwzncabjulrzdwqft.supabase.co/storage/v1/object/public/katalog/liste.json';
const kacir = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const sablon = readFileSync(`${SITE}/index.html`, 'utf8');
const r = await fetch(KATALOG);
if (!r.ok) {
  console.log(`Katalog okunamadı (${r.status}); dizi sayfaları atlandı`);
  process.exit(0);
}
const liste = await r.json();
const taban = liste.afisTaban || 'https://image.tmdb.org/t/p/';
const diziler = (liste.diziler || []).filter((d) => d && d.id && d.ad);
// İngilizce ad ve özetler (25 Kasım, çok dilli): katalog/en.json { id: [ad, ozet] }; yoksa Türkçe ad
let en = {};
try {
  const e = await fetch(KATALOG.replace('liste.json', 'en.json'));
  if (e.ok) en = (await e.json()).diziler || {};
} catch {}
const GUN_EN = { Pazartesi: 'Monday', Salı: 'Tuesday', Çarşamba: 'Wednesday', Perşembe: 'Thursday', Cuma: 'Friday', Cumartesi: 'Saturday', Pazar: 'Sunday' };
const enSablon = sablon.replace('<html lang="tr"', '<html lang="en"');
const JS = `${SITE}/_expo/static/js/web`;
const anahtar = readdirSync(JS).map((f) => readFileSync(`${JS}/${f}`, 'utf8').match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0]).find(Boolean);
let saatler = new Map();
let istisnalar = new Map();
let takvimDisi = new Set();
try {
  const t = await fetch(`${new URL(KATALOG).origin}/rest/v1/rpc/takvim_bilgisi`, { method: 'POST', headers: { apikey: anahtar, 'Content-Type': 'application/json' }, body: '{}' });
  if (t.ok) {
    const v = await t.json();
    saatler = new Map((v.saatler || []).map((x) => [Number(x.diziId), String(x.saat).slice(0, 5)]));
    istisnalar = new Map((v.istisnalar || []).map((x) => [`${Number(x.diziId)}|${x.tarih}`, { tur: x.tur, saat: x.saat ? String(x.saat).slice(0, 5) : null }]));
    takvimDisi = new Set((v.takvimDisi || []).map(Number));
  }
} catch {}
const ayrintilar = new Map();
const kuyruk = [...diziler];
await Promise.all(Array.from({ length: 24 }, async () => {
  for (let d = kuyruk.shift(); d; d = kuyruk.shift()) {
    try {
      const a = await fetch(KATALOG.replace('liste.json', `ayrinti/${d.id}.json`));
      if (a.ok) ayrintilar.set(d.id, await a.json());
    } catch {}
  }
}));
const diziBul = new Map(diziler.map((d) => [d.id, d]));
const oyuncular = new Map();
for (const d of diziler) {
  for (const [sira, o] of (ayrintilar.get(d.id)?.kadro || []).entries()) {
    if (!o?.id || !o.ad) continue;
    const k = oyuncular.get(o.id) || { id: o.id, ad: o.ad, foto: o.foto, roller: [], onde: false };
    k.foto ||= o.foto;
    k.roller.push({ d, rol: o.rol });
    if (sira < 10 && d.durum === 'devam') k.onde = true;
    oyuncular.set(o.id, k);
  }
}
const sayfaliOyuncu = new Map([...oyuncular].filter(([, o]) => o.roller.length >= 2 || o.onde));
const oyuncuKuyruk = [...sayfaliOyuncu.values()];
await Promise.all(Array.from({ length: 24 }, async () => {
  for (let o = oyuncuKuyruk.shift(); o; o = oyuncuKuyruk.shift()) {
    try {
      const a = await fetch(KATALOG.replace('liste.json', `oyuncu/${o.id}.json`));
      if (a.ok) o.ayrinti = await a.json();
    } catch {}
  }
}));
const ETIKET = {
  tr: { diziler: 'Oynadığı diziler', dogum: 'Doğum', olum: 'Ölüm', yas: '{0} yaşında', kaynaklar: 'Kaynaklar', ilgili: 'İlgili', kanal: 'Kanal', platform: 'Platform', gun: 'Yayın günü ve saati', durum: 'Durum', yayinda: 'Yayında', final: 'Final yaptı', tur: 'Tür', ilk: 'İlk yayın', bolum: 'Bölüm sayısı', yonetmen: 'Yönetmen', senarist: 'Senarist', oyuncular: 'Oyuncular', konu: 'Konusu', takip: "Seyir'de takip et" },
  en: { diziler: 'TV shows', dogum: 'Born', olum: 'Died', yas: 'age {0}', kaynaklar: 'Sources', ilgili: 'Related', kanal: 'Channel', platform: 'Streaming', gun: 'Airs', durum: 'Status', yayinda: 'On air', final: 'Ended', tur: 'Genre', ilk: 'First aired', bolum: 'Episodes', yonetmen: 'Director', senarist: 'Writer', oyuncular: 'Cast', konu: 'Plot', takip: 'Follow it on Seyir' },
};
const GIZLE = '    <style>.seyir-on{visibility:hidden}</style><noscript><style>.seyir-on{visibility:visible}</style></noscript>\n';
const GOVDE = 'max-width:720px;margin:0 auto;padding:24px;color:#F5F0EE;font:16px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;overflow:auto';
function sayfa(sablonHtml, { baslik, aciklama, ogBaslik, ogTur, adres, trAdres, enAdres, gorsel, en: ing, ekKafa = '', govde }) {
  let h = sablonHtml.replace(/<title>[^<]*<\/title>/, `<title>${kacir(baslik)}</title>`);
  h = meta(h, 'description', aciklama);
  h = meta(h, 'og:type', ogTur, true);
  h = meta(h, 'og:title', ogBaslik, true);
  h = meta(h, 'og:description', aciklama, true);
  h = meta(h, 'og:url', adres, true);
  if (ing) h = meta(h, 'og:locale', 'en_US', true);
  if (gorsel) h = meta(h, 'og:image', gorsel, true);
  h = meta(h, 'twitter:card', gorsel ? 'summary_large_image' : 'summary');
  const diller = trAdres && enAdres ? `    <link rel="alternate" hreflang="tr" href="${trAdres}" />\n    <link rel="alternate" hreflang="en" href="${enAdres}" />\n    <link rel="alternate" hreflang="x-default" href="${trAdres}" />\n` : '';
  h = h.replace('</head>', `    <link rel="canonical" href="${adres}" />\n${diller}${GIZLE}${ekKafa}  </head>`);
  return h.replace('<div id="root"></div>', `<div id="root"><main class="seyir-on" style="${GOVDE}">${govde}</main></div>`);
}
function yaz(yol, html) {
  mkdirSync(`${SITE}${yol}`, { recursive: true });
  writeFileSync(`${SITE}${yol}index.html`, html);
}
const json = (v) => `    <script type="application/ld+json">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>\n`;
function yapisal(dil, d, a, adres, ad, ozet) {
  const kisi = (x) => ({ '@type': 'Person', name: x });
  const veri = {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: ad,
    ...(ad !== d.ad ? { alternateName: d.ad } : {}),
    url: adres,
    inLanguage: 'tr',
    countryOfOrigin: { '@type': 'Country', name: 'TR' },
    ...(d.afis ? { image: `${taban}w780${d.afis}` } : {}),
    ...(ozet ? { description: ozet } : {}),
    ...(dil === 'tr' && d.turler?.length ? { genre: d.turler.slice(0, 3) } : {}),
    ...(d.ilkYayin ? { startDate: d.ilkYayin } : {}),
    ...(d.durum !== 'devam' && d.sonYayin ? { endDate: d.sonYayin } : {}),
    ...(a?.bolumSayisi ? { numberOfEpisodes: a.bolumSayisi } : {}),
    ...(a?.kadro?.length ? { actor: a.kadro.slice(0, 15).map((o) => kisi(o.ad)) } : {}),
    ...(a?.yonetmen ? { director: a.yonetmen.split(', ').map(kisi) } : {}),
    ...(a?.senarist ? { creator: a.senarist.split(', ').map(kisi) } : {}),
    ...(a?.yapim ? { productionCompany: String(a.yapim).split(', ').map((x) => ({ '@type': 'Organization', name: x })) } : {}),
  };
  return json(veri);
}
const onEk = (dil) => (dil === 'en' ? '/en' : '');
const LINK = 'color:#F5F0EE';
const diziAdi = (dil, d) => (dil === 'en' ? en[d.id]?.[0] || d.ad : d.ad);
const oyuncuAdi = (dil, id, ad) => (sayfaliOyuncu.has(id) ? `<a href="${onEk(dil)}/oyuncu/${id}/" style="${LINK}">${kacir(ad)}</a>` : kacir(ad));
function icerik(dil, d, a, baslik, ozet) {
  const E = ETIKET[dil];
  const saat = saatler.get(d.id);
  const gun = d.yayinGunu ? (dil === 'en' ? GUN_EN[d.yayinGunu] || d.yayinGunu : d.yayinGunu) : '';
  const satirlar = [
    [E.kanal, (d.kanallar || []).join(', ')],
    [E.platform, (d.platformlar || []).join(', ')],
    [E.gun, d.durum === 'devam' && gun ? `${gun}${saat ? ` ${saat}${dil === 'en' ? ' (UTC+3)' : ''}` : ''}` : ''],
    [E.durum, d.durum === 'devam' ? E.yayinda : E.final],
    [E.tur, dil === 'tr' ? (d.turler || []).slice(0, 3).join(', ') : ''],
    [E.ilk, (d.ilkYayin || '').slice(0, 4)],
    [E.bolum, a?.bolumSayisi ? String(a.bolumSayisi) : ''],
    [E.yonetmen, a?.yonetmen || ''],
    [E.senarist, a?.senarist || ''],
  ].filter(([, v]) => v);
  const kadro = (a?.kadro || []).slice(0, 15);
  return `<h1>${kacir(baslik)}</h1>${ozet ? `<h2>${E.konu}</h2><p>${kacir(ozet)}</p>` : ''}<dl>${satirlar.map(([k, v]) => `<dt>${k}</dt><dd>${kacir(v)}</dd>`).join('')}</dl>${kadro.length ? `<h2>${E.oyuncular}</h2><ul>${kadro.map((o) => `<li>${oyuncuAdi(dil, o.id, o.ad)}${o.rol ? ` — ${kacir(o.rol)}` : ''}</li>`).join('')}</ul>` : ''}<p><a href="https://apps.apple.com/app/id6826818432" style="color:#C8424C">${E.takip}</a></p>`;
}

function meta(html, ad, deger, ozellik = false) {
  const anahtar = ozellik ? 'property' : 'name';
  const re = new RegExp(`<meta ${anahtar}="${ad}" content="[^"]*" ?/?>`);
  const etiket = `<meta ${anahtar}="${ad}" content="${kacir(deger)}" />`;
  return re.test(html) ? html.replace(re, etiket) : html.replace('</head>', `    ${etiket}\n  </head>`);
}

let n = 0;
for (const d of diziler) {
  const nerede = [...(d.kanallar || []), ...(d.platformlar || [])].slice(0, 2).join(', ');
  const yil = (d.ilkYayin || '').slice(0, 4);
  const yillar = d.durum === 'devam' ? yil : [yil, (d.sonYayin || '').slice(0, 4)].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join('–');
  const a = ayrintilar.get(d.id);
  const saat = saatler.get(d.id);
  const yayinda = d.durum === 'devam' && d.yayinGunu;
  const oyuncular = (a?.kadro || []).slice(0, 3).map((o) => o.ad).join(', ');
  const baslik = `${d.ad} ${yayinda ? 'oyuncuları, konusu ve fragmanı' : 'oyuncuları ve konusu'} · ${yayinda ? [nerede, d.yayinGunu].filter(Boolean).join(', ') : [nerede, yillar].filter(Boolean).join(', ')} · Seyir`.replace(' ·  · ', ' · ');
  const aciklama = [
    yayinda ? `${d.ad} hangi gün, hangi kanalda: ${d.yayinGunu}${saat ? ` ${saat}` : ''}${nerede ? `, ${nerede}` : ''}.` : `${d.ad}${nerede ? ` (${nerede}${yillar ? `, ${yillar}` : ''})` : ''}.`,
    oyuncular ? `Oyuncuları: ${oyuncular}.` : '',
    yayinda ? 'Konusu, bölümleri ve yeni bölüm fragmanı Seyir\'de.' : 'Konusu ve bölümleri Seyir\'de.',
  ].filter(Boolean).join(' ');
  const adres = `${KOK}/dizi/${d.id}/`;
  const enAdres = `${KOK}/en/dizi/${d.id}/`;
  const gorsel = d.afis ? `${taban}w780${d.afis}` : null;
  yaz(`/dizi/${d.id}/`, sayfa(sablon, { baslik, aciklama, ogBaslik: `${d.ad} · Seyir`, ogTur: 'video.tv_show', adres, trAdres: adres, enAdres, gorsel, ekKafa: yapisal('tr', d, a, adres, d.ad, a?.ozet), govde: icerik('tr', d, a, d.ad, a?.ozet) }));
  n++;
  const [adEn, ozetEn] = en[d.id] || [];
  const ad = adEn || d.ad;
  const adTam = adEn && adEn !== d.ad ? `${adEn} (${d.ad})` : d.ad;
  const baslikEn = `${adTam} Turkish drama: ${yayinda ? 'cast, plot and trailer' : 'cast and plot'} · Seyir`;
  const aciklamaEn = [
    yayinda ? `${ad} airs ${GUN_EN[d.yayinGunu] || d.yayinGunu}s${saat ? ` at ${saat} (UTC+3)` : ''}${nerede ? ` on ${nerede}` : ''}.` : `${ad}${nerede ? ` (${nerede}${yillar ? `, ${yillar}` : ''})` : ''}.`,
    oyuncular ? `Cast: ${oyuncular}.` : '',
    yayinda ? 'Plot, episodes and trailers on Seyir.' : 'Plot and episodes on Seyir.',
  ].filter(Boolean).join(' ');
  yaz(`/en/dizi/${d.id}/`, sayfa(enSablon, { baslik: baslikEn, aciklama: aciklamaEn, ogBaslik: `${ad} · Seyir`, ogTur: 'video.tv_show', adres: enAdres, trAdres: adres, enAdres, gorsel, en: true, ekKafa: yapisal('en', d, a, enAdres, ad, ozetEn), govde: icerik('en', d, a, adTam, ozetEn) }));
}

const AY = { tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const trBugun = new Date(Date.now() + 3 * 3600000);
const gunYaz = (dil, iso) => {
  const [y, a, g] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !a || !g) return '';
  return dil === 'en' ? `${AY.en[a - 1]} ${g}, ${y}` : `${g} ${AY.tr[a - 1]} ${y}`;
};
const bugunTr = trBugun.toISOString().slice(0, 10);
const yasBul = (dogum) => {
  const [y, a, g] = String(dogum).split('-').map(Number);
  const [by, ba, bg] = bugunTr.split('-').map(Number);
  return y ? by - y - (ba < a || (ba === a && bg < g) ? 1 : 0) : null;
};

let oyuncuSayisi = 0;
for (const o of sayfaliOyuncu.values()) {
  const y = o.ayrinti || {};
  const yas = y.dogumTarihi && !y.olumTarihi ? yasBul(y.dogumTarihi) : null;
  const roller = [...o.roller].sort((p, q) => String(q.d.ilkYayin || '').localeCompare(String(p.d.ilkYayin || '')));
  const foto = o.foto ? o.foto.replace('/w185/', '/h632/') : null;
  const trAdres = `${KOK}/oyuncu/${o.id}/`;
  const enAdres = `${KOK}/en/oyuncu/${o.id}/`;
  for (const dil of ['tr', 'en']) {
    const E = ETIKET[dil];
    const adres = dil === 'en' ? enAdres : trAdres;
    const bio = dil === 'en' ? y.biyografiEn : y.biyografi;
    const dogum = y.dogumTarihi ? `${gunYaz(dil, y.dogumTarihi)}${y.dogumYeri ? `, ${y.dogumYeri}` : ''}${yas !== null ? ` (${E.yas.replace('{0}', yas)})` : ''}` : '';
    const olum = y.olumTarihi ? gunYaz(dil, y.olumTarihi) : '';
    const rolYazi = roller.slice(0, 6).map((r) => `${diziAdi(dil, r.d)}${r.rol ? ` (${r.rol})` : ''}`).join(', ');
    const baslik =
      dil === 'en'
        ? `${o.ad}: TV shows${yas !== null ? ', age' : ''} and biography · Seyir`
        : `${o.ad} ${['kimdir', yas !== null ? 'kaç yaşında' : null, y.dogumYeri ? 'nereli' : null].filter(Boolean).join(', ')}? Oynadığı diziler · Seyir`;
    const aciklama = [dogum ? `${E.dogum}: ${dogum}.` : '', rolYazi ? `${E.diziler}: ${rolYazi}.` : ''].filter(Boolean).join(' ');
    const kisi = {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: o.ad,
      url: adres,
      jobTitle: dil === 'en' ? 'Actor' : 'Oyuncu',
      ...(foto ? { image: foto } : {}),
      ...(y.dogumTarihi ? { birthDate: y.dogumTarihi } : {}),
      ...(y.dogumYeri ? { birthPlace: { '@type': 'Place', name: y.dogumYeri } } : {}),
      ...(y.olumTarihi ? { deathDate: y.olumTarihi } : {}),
      ...(bio ? { description: bio.slice(0, 500) } : {}),
      sameAs: [`https://www.themoviedb.org/person/${o.id}`],
    };
    const govde = `<h1>${kacir(o.ad)}</h1><dl>${dogum ? `<dt>${E.dogum}</dt><dd>${kacir(dogum)}</dd>` : ''}${olum ? `<dt>${E.olum}</dt><dd>${kacir(olum)}</dd>` : ''}</dl>${bio ? bio.split(/\n+/).map((p) => `<p>${kacir(p)}</p>`).join('') : ''}<h2>${E.diziler}</h2><ul>${roller.map((r) => `<li><a href="${onEk(dil)}/dizi/${r.d.id}/" style="${LINK}">${kacir(diziAdi(dil, r.d))}</a>${r.d.ilkYayin ? ` (${String(r.d.ilkYayin).slice(0, 4)})` : ''}${r.rol ? ` — ${kacir(r.rol)}` : ''}</li>`).join('')}</ul>`;
    yaz(`${onEk(dil)}/oyuncu/${o.id}/`, sayfa(dil === 'en' ? enSablon : sablon, { baslik, aciklama: aciklama || baslik, ogBaslik: `${o.ad} · Seyir`, ogTur: 'profile', adres, trAdres, enAdres, gorsel: foto, en: dil === 'en', ekKafa: json(kisi), govde }));
  }
  oyuncuSayisi++;
}

let yakinda = [];
try {
  const y = await fetch(KATALOG.replace('liste.json', 'yakinda.json'));
  if (y.ok) yakinda = ((await y.json()).diziler || []).filter((d) => d?.id && d.ad && d.ilk && !diziBul.has(d.id) && d.ilk >= bugunTr);
} catch {}
for (const y of yakinda) {
  const trAdres = `${KOK}/dizi/${y.id}/`;
  const enAdres = `${KOK}/en/dizi/${y.id}/`;
  const yer = y.kanal || y.platform || '';
  const gun = GUNLER[new Date(`${y.ilk}T00:00:00Z`).getUTCDay()];
  const gorsel = y.afis ? `${taban}w780${y.afis}` : null;
  for (const dil of ['tr', 'en']) {
    const en_ = dil === 'en';
    const adres = en_ ? enAdres : trAdres;
    const [g, a] = [Number(y.ilk.slice(8, 10)), Number(y.ilk.slice(5, 7))];
    const tarih = en_ ? `${GUN_EN[gun]}, ${AY.en[a - 1]} ${g}` : `${g} ${AY.tr[a - 1]} ${gun}`;
    const sezon = y.tur === 'sezon' && y.sezon ? y.sezon : null;
    const baslik = en_
      ? `${y.ad}${sezon ? ` season ${sezon}` : ''}: Turkish drama release date and channel · Seyir`
      : `${y.ad} ${sezon ? `${sezon}. sezon` : 'dizisi'} ne zaman başlıyor, hangi kanalda? · Seyir`;
    const E = en_ ? { bas: 'Premieres', yer: y.platform && !y.kanal ? 'Streaming' : 'Channel', tur: 'Type', yeni: 'New series', sez: `Season ${sezon}`, konu: 'Plot' } : { bas: 'Başlangıç', yer: y.platform && !y.kanal ? 'Platform' : 'Kanal', tur: 'Tür', yeni: 'Yeni dizi', sez: `${sezon}. sezon`, konu: 'Konusu' };
    const ozet = en_ ? '' : y.ozet || '';
    const aciklama = en_ ? `${y.ad} premieres ${tarih}${yer ? ` on ${yer}` : ''}.` : [`${E.bas}: ${tarih}${y.saat ? ` ${y.saat}` : ''}${yer ? ` · ${yer}` : ''}.`, ozet ? `${E.konu}: ${ozet}` : ''].filter(Boolean).join(' ');
    const veri = { '@context': 'https://schema.org', '@type': 'TVSeries', name: y.ad, url: adres, inLanguage: 'tr', countryOfOrigin: { '@type': 'Country', name: 'TR' }, startDate: y.ilk, ...(gorsel ? { image: gorsel } : {}), ...(ozet ? { description: ozet } : {}) };
    const govde = `<h1>${kacir(y.ad)}</h1><dl><dt>${E.bas}</dt><dd>${kacir(`${tarih}${y.saat ? ` ${y.saat}` : ''}`)}</dd>${yer ? `<dt>${E.yer}</dt><dd>${kacir(yer)}</dd>` : ''}<dt>${E.tur}</dt><dd>${sezon ? E.sez : E.yeni}</dd></dl>${ozet ? `<h2>${E.konu}</h2><p>${kacir(ozet)}</p>` : ''}`;
    yaz(`${onEk(dil)}/dizi/${y.id}/`, sayfa(en_ ? enSablon : sablon, { baslik, aciklama: aciklama.slice(0, 300), ogBaslik: `${y.ad} · Seyir`, ogTur: 'video.tv_show', adres, trAdres, enAdres, gorsel, en: en_, ekKafa: json(veri), govde }));
  }
}

const gunler = Array.from({ length: 7 }, (_, i) => {
  const t = new Date(trBugun.getTime() + i * 86400000);
  const tarih = t.toISOString().slice(0, 10);
  const gun = GUNLER[t.getUTCDay()];
  const liste = diziler
    .filter((d) => d.durum === 'devam' && (d.kanallar || []).length && (d.yayinGunleri || [d.yayinGunu]).includes(gun) && !takvimDisi.has(d.id))
    .map((d) => {
      const ist = istisnalar.get(`${d.id}|${tarih}`);
      return ist?.tur === 'yok' ? null : { d, saat: (ist?.tur === 'saat' && ist.saat) || saatler.get(d.id) || '' };
    })
    .filter(Boolean)
    .sort((x, y) => (x.saat || '99').localeCompare(y.saat || '99') || x.d.ad.localeCompare(y.d.ad, 'tr'));
  return { t, gun, liste };
});
const tarihYaz = (dil, g) => (dil === 'tr' ? `${g.t.getUTCDate()} ${AY.tr[g.t.getUTCMonth()]} ${g.gun}` : `${GUN_EN[g.gun]}, ${AY.en[g.t.getUTCMonth()]} ${g.t.getUTCDate()}`);
const gunListesi = (dil, g) => `<ul>${g.liste.map(({ d, saat }) => `<li>${saat ? `${saat} · ` : ''}<a href="${dil === 'en' ? '/en' : ''}/dizi/${d.id}/" style="color:#F5F0EE">${kacir(dil === 'en' ? en[d.id]?.[0] || d.ad : d.ad)}</a> · ${kacir(d.kanallar.join(', '))}</li>`).join('')}</ul>`;
const bu = gunler[0];
const ilkUc = bu.liste.slice(0, 3).map(({ d }) => d.ad).join(', ');
const ilkUcEn = bu.liste.slice(0, 3).map(({ d }) => en[d.id]?.[0] || d.ad).join(', ');
const takvimTr = `${KOK}/takvim/`;
const takvimEn = `${KOK}/en/takvim/`;
yaz('/takvim/', sayfa(readFileSync(`${SITE}/takvim/index.html`, 'utf8'), {
  baslik: `Bu akşam hangi diziler var? ${tarihYaz('tr', bu)} TV dizi yayın akışı · Seyir`,
  aciklama: `Bu akşam TV'de hangi diziler var: ${bu.liste.length} dizi${ilkUc ? `, ${ilkUc}` : ''}. Saatleri, kanalları ve haftanın dizi yayın akışı Seyir'de.`,
  ogBaslik: 'Bu akşam hangi diziler var? · Seyir', ogTur: 'website', adres: takvimTr, trAdres: takvimTr, enAdres: takvimEn,
  govde: `<h1>Bu akşam hangi diziler var? ${tarihYaz('tr', bu)}</h1>${gunListesi('tr', bu)}<h2>Haftanın dizi yayın akışı</h2>${gunler.slice(1).map((g) => `<h3>${tarihYaz('tr', g)}</h3>${gunListesi('tr', g)}`).join('')}<p>Saatler Türkiye saatidir.</p>`,
}));
yaz('/en/takvim/', sayfa(readFileSync(`${SITE}/en/takvim/index.html`, 'utf8'), {
  baslik: `Turkish TV series tonight: ${tarihYaz('en', bu)} schedule · Seyir`,
  aciklama: `Turkish dramas on TV tonight: ${bu.liste.length} series${ilkUcEn ? `, ${ilkUcEn}` : ''}. Times (UTC+3), channels and this week's schedule on Seyir.`,
  ogBaslik: 'Turkish TV series tonight · Seyir', ogTur: 'website', adres: takvimEn, trAdres: takvimTr, enAdres: takvimEn, en: true,
  govde: `<h1>Turkish TV series tonight: ${tarihYaz('en', bu)}</h1>${gunListesi('en', bu)}<h2>This week's schedule</h2>${gunler.slice(1).map((g) => `<h3>${tarihYaz('en', g)}</h3>${gunListesi('en', g)}`).join('')}<p>All times are Turkey time (UTC+3).</p>`,
}));

const yil = bugunTr.slice(0, 4);
const kume = (dil) => (dil === 'en' ? enSablon : sablon);
const diziLink = (dil, d) => `<a href="${onEk(dil)}/dizi/${d.id}/" style="${LINK}">${kacir(diziAdi(dil, d))}</a>`;
const diziSatiri = (dil, d) => {
  const ek = [(d.ilkYayin || '').slice(0, 4), [...(d.kanallar || []), ...(d.platformlar || [])].slice(0, 2).join(', ')].filter(Boolean).join(' · ');
  return `<li>${diziLink(dil, d)}${ek ? ` (${kacir(ek)})` : ''}</li>`;
};
const siraliAd = (dil) => (p, q) => diziAdi(dil, p).localeCompare(diziAdi(dil, q), dil);
const yayindakiler = diziler.filter((d) => d.durum === 'devam');
const bitenler = diziler.filter((d) => d.durum !== 'devam');
const yakindaSatiri = (dil, y) => `<li><a href="${onEk(dil)}/dizi/${y.id}/" style="${LINK}">${kacir(y.ad)}</a> · ${gunYaz(dil, y.ilk)}${y.kanal || y.platform ? ` · ${kacir(y.kanal || y.platform)}` : ''}</li>`;
const MERKEZ = {
  tr: {
    ana: { baslik: 'Seyir — Türk dizileri: yayın takvimi, fragmanlar, puanlar', aciklama: 'Türk dizilerini takip et: bu akşam hangi dizi var, yeni fragmanlar, bölüm puanları ve quizler. Telefonda ve bilgisayarda aynı hesapla.', h1: 'Seyir — Türk dizileri', giris: 'Bu akşam hangi dizi var, yeni bölüm ne zaman, oyuncular kim: Türk dizilerini Seyir’de takip et.', aksam: 'Bu akşam', yayinda: 'Yayındaki diziler', yakinda: 'Yakında başlayacak diziler', tum: 'Türk dizileri listesi', takvim: 'Yayın takvimi' },
    diziler: { baslik: `Türk dizileri listesi ${yil}: yayındaki ve biten tüm diziler · Seyir`, aciklama: `${diziler.length} Türk dizisi: yayındaki ${yayindakiler.length} dizi ve biten diziler, kanal ve yıl bilgisiyle. Her dizinin oyuncuları, konusu ve yayın günü Seyir'de.`, h1: `Türk dizileri listesi ${yil}`, biten: 'Biten diziler' },
  },
  en: {
    ana: { baslik: 'Seyir — Turkish series: schedule, cast and trailers', aciklama: 'Follow Turkish dramas: what is on tonight, new trailers, episode ratings and quizzes. Same account on phone and computer.', h1: 'Seyir — Turkish series', giris: 'What is on tonight, when the next episode airs, who is in the cast: follow Turkish dramas on Seyir.', aksam: 'Tonight', yayinda: 'Turkish series on air', yakinda: 'Coming soon', tum: 'Turkish series list', takvim: 'TV schedule' },
    diziler: { baslik: `Turkish series list ${yil}: all Turkish dramas on air and ended · Seyir`, aciklama: `${diziler.length} Turkish series: ${yayindakiler.length} on air now and ended dramas, with channel and year. Cast, plot and air day for each on Seyir.`, h1: `Turkish series list ${yil}`, biten: 'Ended series' },
  },
};
for (const dil of ['tr', 'en']) {
  const M = MERKEZ[dil];
  const adresi = (yol) => `${KOK}${onEk(dil)}${yol}`;
  const ikili = (yol) => ({ adres: adresi(yol), trAdres: `${KOK}${yol}`, enAdres: `${KOK}/en${yol}`, en: dil === 'en', ogTur: 'website' });
  const menu = `<p><a href="${onEk(dil)}/diziler/" style="${LINK}">${M.ana.tum}</a> · <a href="${onEk(dil)}/takvim/" style="${LINK}">${M.ana.takvim}</a></p>`;
  const yakindaListe = yakinda.length ? `<h2>${M.ana.yakinda}</h2><ul>${[...yakinda].sort((p, q) => p.ilk.localeCompare(q.ilk)).map((y) => yakindaSatiri(dil, y)).join('')}</ul>` : '';
  yaz(`${onEk(dil)}/`, sayfa(kume(dil), {
    ...ikili('/'), baslik: M.ana.baslik, aciklama: M.ana.aciklama, ogBaslik: M.ana.baslik,
    govde: `<h1>${M.ana.h1}</h1><p>${M.ana.giris}</p>${menu}<h2>${M.ana.aksam}</h2>${gunListesi(dil, bu)}${yakindaListe}<h2>${M.ana.yayinda}</h2><ul>${[...yayindakiler].sort(siraliAd(dil)).map((d) => diziSatiri(dil, d)).join('')}</ul><p><a href="https://apps.apple.com/app/id6826818432" style="color:#C8424C">${ETIKET[dil].takip}</a></p>`,
  }));
  yaz(`${onEk(dil)}/diziler/`, sayfa(kume(dil), {
    ...ikili('/diziler/'), baslik: M.diziler.baslik, aciklama: M.diziler.aciklama, ogBaslik: M.diziler.baslik,
    govde: `<h1>${M.diziler.h1}</h1>${menu}<h2>${M.ana.yayinda}</h2><ul>${[...yayindakiler].sort(siraliAd(dil)).map((d) => diziSatiri(dil, d)).join('')}</ul>${yakindaListe}<h2>${M.diziler.biten}</h2><ul>${[...bitenler].sort(siraliAd(dil)).map((d) => diziSatiri(dil, d)).join('')}</ul>`,
  }));
}

const sabit = ['/', '/diziler/', '/takvim/', '/quiz/', '/hakkinda/', '/gizlilik', '/kosullar'];
const satir = (y, oncelik) => `  <url><loc>${KOK}${y}</loc><priority>${oncelik}</priority></url>`;
writeFileSync(
  `${SITE}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    ...sabit.map((y) => satir(y, y === '/' ? '1.0' : '0.6')),
    ...diziler.map((d) => satir(`/dizi/${d.id}/`, d.durum === 'devam' ? '0.8' : '0.5')),
    ...['/en/', '/en/diziler/', '/en/takvim/', '/en/quiz/', '/en/hakkinda/', '/en/gizlilik', '/en/kosullar'].map((y) => satir(y, y === '/en/' ? '0.9' : '0.5')),
    ...diziler.map((d) => satir(`/en/dizi/${d.id}/`, d.durum === 'devam' ? '0.7' : '0.4')),
    ...yakinda.flatMap((y) => [satir(`/dizi/${y.id}/`, '0.7'), satir(`/en/dizi/${y.id}/`, '0.5')]),
    ...[...sayfaliOyuncu.keys()].flatMap((id) => [satir(`/oyuncu/${id}/`, '0.6'), satir(`/en/oyuncu/${id}/`, '0.5')]),
  ].join('\n')}\n</urlset>\n`,
);
writeFileSync(`${SITE}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${KOK}/sitemap.xml\n`);
console.log(`Dizi sayfaları: ${n} × 2; oyuncu sayfaları: ${oyuncuSayisi} × 2 (kadroda ${oyuncular.size} oyuncu); yakında: ${yakinda.length} × 2`);
