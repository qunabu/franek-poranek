/* Service worker gry „Poranek Franka".

   Zasada: gra ma zawsze chodzić z najnowszej wersji, ale też działać bez
   internetu.

   • index.html, manifest i sam sw.js  -> NAJPIERW SIEĆ (cache to tylko zapas
     na offline), więc po wejściu zawsze widać świeżą wersję gry;
   • obrazki (png)                    -> NAJPIERW CACHE, a w tle po cichu
     pobiera się nowsza wersja pliku, żeby start był natychmiastowy;
   • dźwięki (mp3)                    -> TYLKO CACHE (patrz komentarz przy
     funkcji `dzwiek` – Safari i odświeżanie w tle zacinały grę);
   • nowy worker nie czeka w kolejce (skipWaiting + clients.claim), a strona
     sama się przeładuje, kiedy przejmie ją nowa wersja.                     */

const WERSJA = '2026-12-01-bez-zgadywania';
const CACHE  = 'franek-' + WERSJA;

/* to, co musi być dostępne offline od pierwszego uruchomienia */
const SZKIELET = [
  './',
  './index.html',
  './manifest.webmanifest',
  './ikona-192.png',
  './ikona-512.png',
  './ikona-maskowalna-512.png',
  './apple-touch-icon.png',
  './glowa_franek.png', './glowa_tata.png', './glowa_pola.png', './glowa_ola.png',
  './glowa_magda.png', './glowa_adam.png',
  './portret_franek.png', './portret_tata.png', './portret_pola.png', './portret_ola.png',
  './portret_magda.png', './portret_adam.png',
  // grafika z PNG (brakujący plik jest pomijany po cichu)
  ...['sypialnia','kuchnia','lazienka','przedpokoj','sypialniaP','salon','szatnia','sala','ulica','ogrod','podworko']
      .map(k => './grafika/tlo_' + k + '.png'),
  ...['franek','pola','tata','magda','ola','adam','zosia','antek','igor','hania','kuba','pani']
      .map(k => './grafika/postac_' + k + '.png'),
  ...['franek','pola'].flatMap(k => ['pizama','recznik','ubrany','kurtka','spodnie','koszulka'].map(v => './grafika/postac_' + k + '_' + v + '.png')),
  './grafika/auto_duze.png', './grafika/auto_male.png', './grafika/taxi_male.png', './grafika/autobus.png',
  ...['baba_jaga','lozko','owca','kotek','mis','rower','sztaluga','zjezdzalnia','dystrybutor'].map(k => './grafika/' + k + '.png'),
  ...['an_owca','an_rybka','an_kotek_szary','an_kotek_rudy','an_krolik','pr_toaleta','pr_papier'].map(k => './grafika/' + k + '.png'),
  // meble i rekwizyty (pr_*)
  ...['pr_akwarium','pr_autko_czerwone','pr_autko_niebieskie','pr_auto_niebieskie','pr_blok_lodu','pr_chmura','pr_drzewo','pr_drzwi_otwarte','pr_drzwi','pr_dworzec','pr_fotel_bus','pr_furtka','pr_gabka','pr_glosnik','pr_gwiazda','pr_jablko','pr_koldra','pr_komoda','pr_krzak','pr_krzeslo_przod','pr_krzeslo','pr_ksiazka','pr_kubek','pr_lampka','pr_lawa_kanapa','pr_lawa_pufa','pr_lawa_stolik','pr_lawa_taboret','pr_lawka','pr_listek','pr_lodowka','pr_lokomotywa','pr_lozko_duze','pr_materac','pr_piaskownica','pr_plot','pr_polka_buty','pr_polka','pr_przedszkole','pr_przystanek','pr_pudelko','pr_pufa','pr_recznik','pr_skrzynka','pr_sloiki','pr_slonce','pr_sniezka','pr_stol_jadalny','pr_stol','pr_stozek','pr_szafa','pr_szafka','pr_umywalka','pr_wanna','pr_widelec','pr_zestaw_deszcz','pr_banka','pr_blat','pr_dziura','pr_klocek_czerwony','pr_klocek_niebieski','pr_klocek_zielony','pr_klocek_zolty','pr_mop','pr_pilka','pr_prysznic','pr_talerz','pr_zestaw_slonce','pr_zestaw_zima','pr_zjezdzalnia_stroma'].map(k => './grafika/' + k + '.png'),
  ...['pr_schodki','pr_but','pr_but2','pr_cegly','pr_celownik','pr_cialo','pr_dlon','pr_dymek','pr_dywan_okragly','pr_dziurka','pr_flaga_en','pr_flaga_pl','pr_gniazdko','pr_iskra','pr_kaluza','pr_kaluza_zolta','pr_karta_awers','pr_karta_rewers','pr_kasownik','pr_kier','pr_kleks','pr_kokardka','pr_kontakt_on','pr_kropla','pr_kropla_zolta','pr_ksiazka_auta','pr_ksiazka_bajki','pr_ksiazka_piraci','pr_ksiazka_zwierzeta','pr_lampa_off','pr_lampa_on','pr_lawa_dywan','pr_obrazek','pr_okno_deszcz','pr_okno_noc','pr_okno_slonce','pr_okno_snieg','pr_okruch','pr_pad_szary','pr_pad_zolty','pr_papier_zmiety','pr_para','pr_piana','pr_pik','pr_platek','pr_polka_ksiazki','pr_stacja','pr_strzalka','pr_sznurek','pr_talerz_gleboki','pr_trojkat','pr_zab','pr_zupa','pr_bakteria','pr_tablet_rama','pr_celownik_cz','pr_brud','pr_pasek','pr_przycisk','pr_tor_prosty','pr_tor_luk','pr_tor_pole','pr_kwadrat','pr_mata','pr_kokardka_sama','pr_konfetti','pr_dlon_otwarta','pr_dlon_palec','pr_przedramie'].map(k => './grafika/' + k + '.png'),
  ...['benzyna','bilet','bluza','buty','frytki','kapcie','kapsulka','karma','kolacja','kot','krolik','legginsy','lego','lyzka','majtki','marchewka','mis','miska','mleko','pasta','pizama','platki','przytulas','ryba','rybka','skarpetki','sniadanie','spodnie','zeby','czapka','grzebien','szczoteczka','koszulka','kurtka','rebusy'].map(k => './grafika/ik_' + k + '.png'),   // ikony 16x16 z PNG (brakujące czapka/grzebien/... – jeszcze bez pliku)
  ...['autobus','dywan','filc','garderoba','intro','jadalnia','klasa_lila','klasa_roz','klasa_ziel','koniec','laka','lazienka_pusta','noc_laka','noc_snieg','ogrodek','plac','pokoj_lila','sala_roz','salon','stacja','stol_blat','swiatlo','tablica_niebo','wanna','wybor','pas_ulica','pas_ogrody','zeby','tablet','gierka','sznurowki','pas_korytarz','pogoda','stacja_pusta','pas_droga','pas_kafle','pas_lawa','pas_podloga','pas_ziemia','buzia','tor_puste','pas_chodnik','pas_bus','pas_wanna'].map(k => './grafika/mg_' + k + '.png')
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // pojedynczy brakujący plik nie może wywrócić instalacji
    await Promise.all(SZKIELET.map(u => c.add(new Request(u, {cache:'reload'})).catch(()=>{})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const nazwy = await caches.keys();
    await Promise.all(nazwy.filter(n => n !== CACHE).map(n => caches.delete(n)));
    if(self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

// ręczne „sprawdź aktualizacje" ze strony
self.addEventListener('message', e => { if(e.data === 'sprawdz-wersje') self.skipWaiting(); });

/* do cache trafiają tylko pełne odpowiedzi 200 – kawałki plików (206, tak
   przeglądarka pobiera mp3) w Cache API nie wolno zapisywać */
function schowaj(c, zad, odp){
  if(odp && odp.status === 200 && odp.type !== 'opaque') c.put(zad, odp.clone()).catch(()=>{});
}
function najpierwSiec(zad, wstepne){
  return (async () => {
    const c = await caches.open(CACHE);
    try{
      const odp = await (wstepne || fetch(zad, {cache:'no-store'}));
      schowaj(c, zad, odp);
      return odp;
    }catch(err){
      const zapas = await c.match(zad) || await c.match('./index.html');
      if(zapas) return zapas;
      throw err;
    }
  })();
}

function najpierwCache(zad){
  return (async () => {
    const c = await caches.open(CACHE);
    const z = await c.match(zad);
    const swiezy = fetch(zad).then(odp => {
      schowaj(c, zad, odp);                            // po cichu odświeża zapas
      return odp;
    }).catch(() => null);
    return z || (await swiezy) || Response.error();
  })();
}

/* Dźwięki (mp3) mają własną ścieżkę i to z dwóch powodów:

   1. Safari pobiera media kawałkami (nagłówek Range), więc dostawaliśmy 206,
      a 206 do Cache API wrzucić nie wolno – w efekcie na iPhonie mp3 NIGDY nie
      trafiały do cache i każde odtworzenie szło do sieci. Dlatego przy chybieniu
      pobieramy plik osobnym, pełnym żądaniem (bez Range) i to jego zapisujemy.
   2. Nie ma tu odświeżania w tle: przy stukaniu ◀ ▶ gra prosiła o ten sam
      dźwięk kilka razy na sekundę, a każde żądanie ciągnęło za sobą strzał do
      sieci i zapis na dysk. O świeżość plików dba WERSJA cache'u – przy
      aktywacji nowego workera stary cache i tak leci do kosza. */
function dzwiek(zad){
  return (async () => {
    const c = await caches.open(CACHE);
    const z = await c.match(zad, {ignoreVary:true});
    if(z) return z;
    // pełne żądanie: bez Range, więc odpowiedź ma 200 i wolno ją schować
    const pelne = new Request(zad.url, {cache:'no-store'});
    try{
      const odp = await fetch(pelne);
      if(odp && odp.status === 200 && odp.type !== 'opaque')
        c.put(pelne, odp.clone()).catch(()=>{});
      return odp;                    // <audio> radzi sobie z 200 zamiast 206
    }catch(err){
      return Response.error();
    }
  })();
}

self.addEventListener('fetch', e => {
  const zad = e.request;
  if(zad.method !== 'GET') return;
  const url = new URL(zad.url);
  if(url.origin !== location.origin) return;

  if(zad.mode === 'navigate'){
    e.respondWith(najpierwSiec(zad, e.preloadResponse ? e.preloadResponse.then(r => r || fetch(zad, {cache:'no-store'})) : null));
    return;
  }
  if(/\.(html|webmanifest|json)$/.test(url.pathname)){
    e.respondWith(najpierwSiec(zad));
    return;
  }
  if(/\.mp3$/.test(url.pathname)){
    e.respondWith(dzwiek(zad));
    return;
  }
  e.respondWith(najpierwCache(zad));
});
