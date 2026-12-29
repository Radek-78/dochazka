/**
 * Automaticky generovaný soubor s informacemi o verzi a změnách.
 * Neprovádějte ruční změny, pokud nevíte, co děláte.
 */

const APP_VERSION = "2.26.0";

const APP_CHANGELOG = [
  {
    "version": "2.26.0",
    "date": "2026-12-29",
    "changes": [
      "Oprava: Velký pátek a Velikonoční pondělí se v kalendáři i plánovači zobrazují správně i v jiném než aktuálním roce",
      "Dovolená zapsaná na státní svátek se neodečítá z nároku (ani půlden); v kalendáři zůstává vidět",
      "Generovaná docházková tabulka: sloupec Dovolená (dny) nepočítá svátky"
    ]
  },
  {
    "version": "2.25.0",
    "date": "2026-12-02",
    "changes": [
      "Bezpečnost: první instalaci a průvodce může dokončit jen účet, pod kterým je aplikace nasazena; při existujícím superadminovi se průvodce nespustí",
      "Bezpečnost: log docházky, jeho filtr i export respektují oprávnění k zobrazení docházky ostatních",
      "Bezpečnost: texty z databáze se v kalendáři i administraci zobrazují ošetřené proti vložení kódu (XSS); názvy úseků, oddělení, týmů, lokalit, pozic, statusů, map a plannerů mají max. 100 znaků bez ostrých závorek a uvozovek",
      "Bezpečnost: export do tabulky ukládá texty začínající = + - @ jako prostý text, ne jako vzorec",
      "Nový tým musí patřit do existujícího oddělení",
      "Technické chyby se uživateli zobrazují jako obecná hláška, detail jde jen do logu"
    ]
  },
  {
    "version": "2.24.0",
    "date": "2026-11-05",
    "changes": [
      "Nově: sloučení statusů v administraci (jen SUPERADMIN) – analýza bez zápisu, převod uložené docházky na společný status, deaktivace starých statusů a možnost návratu do 30 dní",
      "Po sloučení se přegenerují události v Google Kalendářích od dneška dál a zruší se rezervace stolů u dnů, které už na stůl nemají nárok",
      "Otevřené taby se starou stránkou po sloučení ukládají automaticky na nový společný status",
      "Status, na který odkazují záznamy docházky, už nelze smazat; úprava a mazání statusů jsou chráněné proti souběhu"
    ]
  },
  {
    "version": "2.23.1",
    "date": "2026-10-16",
    "changes": [
      "Bezpečnost: aplikaci už nelze vložit do cizí webové stránky",
      "Úklid: odebrána nepoužívaná služba Google Drive v2, export logu docházky používá správnou časovou zónu, počet 0 se v záznamech ukládá jako číslo"
    ]
  },
  {
    "version": "2.23.0",
    "date": "2026-10-16",
    "changes": [
      "Rychlejší ukládání a mazání docházky: rezervace stolů se ruší jedním zápisem a zámek se drží kratší dobu – méně hlášek „Zápis právě probíhá“",
      "Schvalování dovolených, označování notifikací a úpravy záznamů zapisují dávkově místo po jednotlivých buňkách",
      "Plánovač: úpravy a mazání událostí, skupin a členů jsou chráněné proti souběhu",
      "Automatické zrušení rezervace stolu se v auditu zapisuje jedním souhrnným záznamem",
      "Retence: přečtené notifikace starší 90 dní a auditní záznamy starší 12 měsíců se po noční záloze mažou"
    ]
  },
  {
    "version": "2.22.3",
    "date": "2026-10-16",
    "changes": [
      "Administrace se otevírá rychleji: data se načítají jedním dotazem a při opětovném otevření do 5 minut se nestahují znovu",
      "Změny provedené v administraci se do kalendáře načtou jednou, při odchodu z administrace (úprava vlastního profilu hned)",
      "Plánovač: uložení a smazání události se projeví okamžitě bez načítání celé aplikace"
    ]
  },
  {
    "version": "2.22.2",
    "date": "2026-10-16",
    "changes": [
      "Méně zátěže serveru: čas poslední aktivity se drží v mezipaměti a do tabulky uživatelů se zapisuje nejvýš jednou za 30 minut (online stav i log aktivity zůstávají přesné)",
      "Jmeniny se při startu čtou ze sdílené mezipaměti; změna marketingových kampaní a smazání statusu se projeví hned",
      "Rezervace stolů otevírají jen sešit, ve kterém data opravdu jsou"
    ]
  },
  {
    "version": "2.22.1",
    "date": "2026-10-16",
    "changes": [
      "Opraveno: synchronizace s Google Kalendářem mohla při úpravě dne smazat událost následujícího dne",
      "Při zapnutí synchronizace kalendáře se chyby přenosu už nehlásí jako úspěch – profil ukáže upozornění s počtem nepřenesených záznamů",
      "Nový kalendář se naplní rychleji a bez duplicit; pokud se nepodaří uložit stav synchronizace, kalendář se nevytvoří napůl"
    ]
  },
  {
    "version": "2.22.0",
    "date": "2026-10-16",
    "changes": [
      "Opraveno GDPR mazání: analýza už nepadá při větším počtu záznamů (seznam se neukládá, vždy se přepočítá), mazání běží po zálohování pod zámkem a po blocích",
      "GDPR mazání už neposílá upozornění; čekající analýzu najde administrátor v sekci GDPR / Archivace, selhání plánovaného běhu je vidět v přehledu spuštění",
      "Zálohy ve dvou složkách (jedna s chybně zobrazeným názvem) se sloučí do jedné složky „Zálohy Docházky“",
      "Retence: denní zálohy 7 dní, zálohy před GDPR mazáním 30 dní, exporty logu docházky 30 dní",
      "Bezpečnostní snapshot docházky se už během zápisu nevyprázdní; chyby zálohy se zapisují do auditu"
    ]
  },
  {
    "version": "2.21.1",
    "date": "2026-10-15",
    "changes": [
      "Bezpečnost: GDPR mazání, statusy, nastavení dovolených a soukromí, triggery a přidávání lokalit může měnit jen administrátor; vedoucím se tyto záložky v administraci nezobrazují",
      "Vedoucí vidí v administraci jen uživatele ve svém rozsahu správy; administrátoři všechny",
      "Konfigurace zobrazení úseku a mapy kanceláře se řídí oprávněním a úsekem; přesnější kontrola rozsahu u správy uživatelů, oddělení a týmů",
      "Marketingové kampaně: text začínající znakem = se už neuloží jako vzorec"
    ]
  },
  {
    "version": "2.21.0",
    "date": "2026-10-15",
    "changes": [
      "Bezpečnost: úprava vlastního profilu, synchronizace kalendáře a rezervace stolů už nevyžadují přístup do administrace; v profilu lze měnit jen pole povolená v nastavení oprávnění",
      "Docházku kolegů lze upravovat podle oprávnění „Úprava docházky“ (zaměstnanec jen svou, vedoucí své oddělení, administrátor svůj úsek) nebo jako vedoucí podle pozice; dovolenou kolegovi zadá jen ten, kdo ji smí schválit",
      "Správa uživatelů (úprava, schválení a zamítnutí registrace, smazání) respektuje rozsah oprávnění a hierarchii rolí",
      "Rezervace stolů: jen vlastní nebo pro kolegy, jejichž docházku smíte upravovat; souběžná rezervace stejného stolu už nevznikne",
      "Lokality a pozice mohou měnit jen administrátoři; správce plánovací skupiny ji může upravit i bez oprávnění zakládat skupiny",
      "Opraveno: upozornění u mapy a rezervací stolů se nezobrazovala"
    ]
  },
  {
    "version": "2.20.2",
    "date": "2026-10-15",
    "changes": [
      "Méně dotazů na server: denní statistiky se počítají v prohlížeči a seznam online kolegů chodí spolu s pravidelnou synchronizací (odpadl samostatný dotaz při každém kliknutí, uložení i překreslení)",
      "Tab na pozadí už neposílá žádné dotazy; po návratu se hned synchronizuje. Kdo má aplikaci jen na pozadí, po 10 minutách se kolegům přestane zobrazovat jako online",
      "Měsíc se načítá jedním dotazem, rychlé přepínání měsíců neposílá dotaz za každý klik a přednačtené měsíce se nestahují dvakrát",
      "Hromadná rezervace stolů se ukládá jedním dotazem; zvýraznění řádku kliknutím na jméno už nepřekresluje celý kalendář",
      "Rychlejší ukládání a mazání docházky na serveru"
    ]
  },
  {
    "version": "2.20.1",
    "date": "2026-10-15",
    "changes": [
      "Bezpečnost: jména, e-maily, časy příchodu, sloty a barvy skupin se při zobrazení vždy převádějí na text, takže je nelze zneužít ke spuštění kódu v prohlížeči jiného uživatele",
      "Server nově kontroluje jméno a příjmení (max. 60 znaků, bez znaků < > \"), formát času příchodu, slot záznamu a barvu plánovací skupiny"
    ]
  },
  {
    "version": "2.20.0",
    "date": "2026-10-15",
    "changes": [
      "Bezpečnost: serverové funkce, které šly zavolat bez oprávnění (inicializace, zálohy, nastavení dovolených a jmenin, interní pomocné funkce), nově ověřují přihlášení a roli",
      "Čekající, zamítnutý nebo deaktivovaný účet už nemá přístup k datům aplikace (registrace a čekací obrazovka fungují beze změny)",
      "Plánovač: úprava události se řídí oprávněním ve skupině, do které událost patří; skupinu ani autora nelze změnit",
      "Notifikaci lze označit jako přečtenou jen u vlastních notifikací; úprava jmenin a nastavení dovolených se projeví okamžitě"
    ]
  },
  {
    "version": "2.19.2",
    "date": "2026-10-15",
    "changes": [
      "Oprava ztráty dat: celý den zadaný v hromadném režimu (a za určitých okolností i v okně dne) se hned po uložení na serveru znovu smazal - kolidující půldny/celý den teď maže jen uložení na serveru",
      "Při rychlém přepínání měsíců se už nevykreslí data předchozího měsíce, pokud jeho odpověď dorazí později"
    ]
  },
  {
    "version": "2.19.1",
    "date": "2026-09-17",
    "changes": [
      "Úklid kódu: funkce pro výpočet ISO týdne byla v aplikaci definovaná dvakrát, zůstala jedna",
      "Kontrolní nasazení - ověření, že se nová verze propisuje až k uživatelům (verze 2.18.0 se kvůli chybějícímu kroku v nasazení nikdy nedostala ven, její změny přicházejí až teď spolu s 2.19.x)"
    ]
  },
  {
    "version": "2.19.0",
    "date": "2026-09-17",
    "changes": [
      "Patička nově upozorní, že je k dispozici nová verze a stačí kliknout pro obnovení - prohlížeč si jinak drží jednou stažený kód klidně několik dní, takže uživatel mohl pracovat se starou verzí a nevědět o tom",
      "Načtení aplikace posílá 5 dotazů místo 8: docházka měsíce, rezervace stolů, konta dovolené a denní statistika přijdou jedním dotazem",
      "Číselníky (statusy, pozice, úseky, oddělení, týmy, práva) se drží ve sdílené mezipaměti, takže je nemusí číst každý dotaz každého uživatele znovu",
      "Kalendář se nově opravdu obnovuje na pozadí - každých 15 minut si stáhne čerstvá data, takže se objeví i změny zadané kolegy (dřív ukazoval data z okamžiku načtení stránky až do ručního obnovení)"
    ]
  },
  {
    "version": "2.18.0",
    "date": "2026-09-17",
    "changes": [
      "Výrazně nižší zátěž serveru: načtení aplikace posílá 8 dotazů místo zhruba 33 - okolní měsíce se stahují jedním dotazem na celý rozsah místo jednoho dotazu na každý měsíc",
      "Kalendář se dopředu načítá v rozsahu předchozí měsíc až tři měsíce dopředu (dřív celý rok); vzdálenější měsíc se dotáhne až při přepnutí na něj",
      "Administrace: uložení lokality, úseku, oddělení, týmu, pozice nebo statusu posílá jeden dotaz místo pěti",
      "Hromadná rezervace stolu na více dnů odešle jeden dotaz místo jednoho na každý den",
      "Sjednoceny tři nezávislé pětiminutové časovače na pozadí do jednoho - běžící aplikace posílá 2 dotazy za pět minut místo zhruba 16"
    ]
  },
  {
    "version": "2.17.1",
    "date": "2026-09-17",
    "changes": [
      "Snížena zátěž serveru: načítání kalendáře do zásoby posílalo dotaz na denní statistiku třináctkrát po sobě (pro každý přednačtený měsíc), přestože se ptal pořád na dnešek - nově odejde jediný dotaz"
    ]
  },
  {
    "version": "2.17.0",
    "date": "2026-09-17",
    "changes": [
      "Rychlejší ukládání docházky: zámek zápisu se uvolňuje ještě před synchronizací kalendáře, takže hláška \"Zápis právě probíhá\" by se měla objevovat výrazně méně často",
      "Oprava: interní mezipaměť dat se po zápisu opravdu vyprázdní - dřív mohla v rámci jednoho požadavku vrátit ještě stará data",
      "Úklid kódu: odstraněno přes 1 000 řádků nepoužívaných a ladicích funkcí; ladicí nástroj pro mazání databáze se už do produkce nenasazuje"
    ]
  },
  {
    "version": "2.16.1",
    "date": "2026-09-09",
    "changes": [
      "Snížena zátěž: snapshot docházky (bezpečnostní pojistka mezi denními zálohami) běží nově co 12 hodin místo každou hodinu - denní plná záloha chrání dostatečně"
    ]
  },
  {
    "version": "2.16.0",
    "date": "2026-09-01",
    "changes": [
      "Administrace: úsek má nově přepínač \"Zobrazovat řádek Bez oddělení\" - když má úsek zaměstnance bez přiřazeného oddělení, jde nadpisový řádek nad nimi v kalendáři vypnout (zaměstnanci se dál zobrazují, jen bez nadpisu)",
      "Administrace → Org. struktura: jednotlivé úseky uvnitř lokace jde nyní sbalit/rozbalit stejně jako lokace",
      "Administrace → Org. struktura: zrušeno automatické rozbalení první lokace při vstupu do sekce - všechny lokace se teď zobrazí sbalené"
    ]
  },
  {
    "version": "2.15.4",
    "date": "2026-09-01",
    "changes": [
      "Planner: jde nyní odškrtnout náhled úplně všech skupin (dřív musela zůstat zaškrtnutá vždy alespoň jedna) - týká se hlavně SUPERADMINa, který díky přístupu napříč úseky vidí i skupiny bez vlastního členství"
    ]
  },
  {
    "version": "2.15.3",
    "date": "2026-09-01",
    "changes": [
      "Nový kontrolní soubor 0_VERZE.gs, který se v Apps Script editoru i ve výpisu clasp push řadí vždy jako první - obsahuje číslo poslední nasazené verze, aby šlo snadno ověřit, že se nasazení opravdu propsalo (bez čekání na cache prohlížeče)"
    ]
  },
  {
    "version": "2.15.2",
    "date": "2026-09-01",
    "changes": [
      "Oprava: SUPERADMIN po přepnutí na cizí úsek (bez vlastního členství) nyní správně vidí \"Vedoucí úseku jako první\" - konfigurace zobrazení i hledání vedoucího se dřív vázaly na vlastní úsek přihlášeného uživatele místo na právě zobrazený úsek",
      "Administrace: uložení úpravy (uživatel, oddělení, status...) už neskáče se seznamem zpět nahoru - scroll pozice se po překreslení zachová"
    ]
  },
  {
    "version": "2.15.1",
    "date": "2026-09-01",
    "changes": [
      "Oprava: dlouhý název úseku v řádku dnů se nyní zalomí do více řádků místo aby přetékal přes dny (opravován byl v předchozí verzi omylem jiný, nesouvisející element)",
      "Oprava: přepínač \"Vedoucí úseku jako první v seznamu\" nyní funguje i u úseků bez nakonfigurovaného pořadí zobrazení (kontejnerů) - dřív fungoval jen pokud měl úsek kontejnery nastavené"
    ]
  },
  {
    "version": "2.15.0",
    "date": "2026-09-01",
    "changes": [
      "SUPERADMIN nyní po přepnutí úseku vidí i zaměstnance jiných úseků, ne jen ten svůj (přepínač úseku byl už dřív dostupný jen pro SUPERADMIN)",
      "Planner: SUPERADMIN vidí v postranním panelu i skupiny, jejichž není členem, označené jako cizí - zaškrtnutím checkboxu si zobrazí i jejich události; ostatním rolím se zobrazují jen jejich vlastní skupiny jako dosud",
      "Oprava: příliš dlouhý název úseku/oddělení se nyní zalomí do více řádků v rámci sloupce jmen místo aby přetékal přes dny v mřížce"
    ]
  },
  {
    "version": "2.14.0",
    "date": "2026-08-03",
    "changes": [
      "GDPR / Archivace: nový přepínač automatického měsíčního mazání - po analýze 1. den v měsíci lze nechat smazat záznamy mimo retenci rovnou, bez ručního schválení (záloha se vytváří vždy)",
      "GDPR / Archivace: zobrazení stavu měsíčního triggeru analýzy a tlačítko pro jeho jednorázové nastavení - dosud existující kód pro založení triggerů (denní záloha, hodinový snapshot, měsíční GDPR analýza) nebyl nikde volaný, takže se automaticky nikdy nespustil"
    ]
  },
  {
    "version": "2.13.13",
    "date": "2026-07-14",
    "changes": [
      "Oprava: při změně statusu u dne, který už měl status vybraný, zůstávalo v mřížce statusů silně orámované staré tlačítko - mřížka se po výběru nového statusu nepřekreslila (týkalo se celodenního režimu i druhého kliknutí v půldenním režimu)"
    ]
  },
  {
    "version": "2.13.12",
    "date": "2026-07-14",
    "changes": [
      "Oprava: box pro nastavení času příchodu se v denním modalu neukázal při otevření dne, který už měl status s časem příchodu přiřazený (fungovalo jen při novém výběru statusu kliknutím)",
      "Oprava: box pro čas příchodu nyní při otevření/přepnutí dne správně předvyplní dříve uložený čas místo toho, aby ho tiše přepsal výchozí hodnotou",
      "Oprava vycentrování modulu \"Použít také na\" v denním modalu - způsobeno zastaralým duplicitním CSS pravidlem z doby před redesignem"
    ]
  },
  {
    "version": "2.13.11",
    "date": "2026-07-08",
    "changes": [
      "Oprava: filtr v Logu docházky teď prohledává celou databázi místo jen aktuálně načtené stránky (max 500 řádků) - dřív mohl při filtrování ukázat výrazně méně záznamů, než uživatel reálně má",
      "Počet výsledků filtru se nyní zobrazuje jako \"Nalezeno X záznamů\" místo matoucího \"Vyfiltrováno X z 500 načtených\"",
      "Export do Sheets vrácen k rychlejšímu sdílení souboru (bez převodu vlastnictví) - export byl s převodem vlastnictví výrazně pomalejší"
    ]
  },
  {
    "version": "2.13.10",
    "date": "2026-07-08",
    "changes": [
      "Úvodní splash obrazovka nyní zobrazuje verzi a datum poslední aktualizace pod loaderem (bráno automaticky z APP_VERSION/APP_CHANGELOG, stejně jako patička)"
    ]
  },
  {
    "version": "2.13.9",
    "date": "2026-07-08",
    "changes": [
      "Log docházky a export nyní vylučují i uživatele, kteří mají v administraci proběhlé datum ukončení (dřív se filtrovalo jen podle příznaku active, takže se v logu/exportu mohli objevit i lidé vedení jako neaktivní kvůli odchodu)",
      "Počet zobrazených záznamů v Logu docházky nyní odpovídá aktivnímu filtru (\"Vyfiltrováno X z Y načtených\"), místo aby stále ukazoval celkový počet bez ohledu na filtr"
    ]
  },
  {
    "version": "2.13.8",
    "date": "2026-07-08",
    "changes": [
      "Denní modal: náhledové dlaždice DOP/ODP v půldenním režimu jsou nyní klikatelné a umožňují volně přepínat mezi dopolednem a odpolednem (dřív šlo jen postupně vpřed při prvním zadávání)",
      "Mapa kanceláře, poznámka i čas příchodu se při přepnutí slotu automaticky synchronizují s aktuálně přiřazeným statusem daného půldne"
    ]
  },
  {
    "version": "2.13.7",
    "date": "2026-07-08",
    "changes": [
      "Export logu docházky: soubor se nyní vždy uloží do složky Exporty Docházky vedle databáze a navíc se mu (na Workspace doméně) předá vlastnictví uživateli, který export spustil - dřív se přesun do složky přeskočil, pokud se předání vlastnictví povedlo"
    ]
  },
  {
    "version": "2.13.6",
    "date": "2026-07-08",
    "changes": [
      "Export logu docházky do Sheets nyní primárně převádí vlastnictví souboru přímo na uživatele, který export spustil (funguje v rámci stejné Google Workspace domény)",
      "Pokud převod vlastnictví není možný, export se bezpečně vrátí k dřívějšímu chování (sdílení + uložení do složky vedle databáze)"
    ]
  },
  {
    "version": "2.13.5",
    "date": "2026-07-08",
    "changes": [
      "Oprava: rozepsaná poznámka se už neztratí při přepnutí mezi dopoledním a odpoledním statusem v půldenním zadávání (ukládá se automaticky před přepnutím slotu)",
      "Export logu docházky do Sheets nyní explicitně sdílí vzniklý soubor s uživatelem, který export spustil (web app běží pod účtem nasazujícího admina)"
    ]
  },
  {
    "version": "2.13.4",
    "date": "2026-07-08",
    "changes": [
      "Oprava horního modulu denních statistik: zařazení do Kancelář/Home office/Dovolená už nehádá podle textu v názvu statusu, ale podle skutečných příznaků statusu (rezervace stolu, dovolená, maskovací status)",
      "Maskovací statusy (např. GDPR náhrada 'Mimo kancelář') se už nikdy chybně nezařadí jako Kancelář jen kvůli shodě slova v názvu"
    ]
  },
  {
    "version": "2.13.3",
    "date": "2026-07-07",
    "changes": [
      "GDPR: Log docházky nyní maskuje poznámku přes stejnou sdílenou funkci jako kalendářní chipy (Privacy.prepareAttendanceEntry), takže se pravidla viditelnosti přesně shodují"
    ]
  },
  {
    "version": "2.13.2",
    "date": "2026-07-07",
    "changes": [
      "Log docházky: řazení kliknutím na sloupce hlavičky (Čas uložení, Uživatel, Datum, Status, Slot, Poznámka)",
      "Log docházky: přidán sloupec Poznámka (respektuje GDPR maskování) a filtr uživatelů je nyní řazený podle příjmení"
    ]
  },
  {
    "version": "2.13.1",
    "date": "2026-07-07",
    "changes": [
      "Log docházky: modal má nyní pevnou výšku, nemění velikost podle počtu výsledků filtru",
      "Log docházky: přidán export filtrovaných (nebo všech) záznamů do nového Google Sheets"
    ]
  },
  {
    "version": "2.13.0",
    "date": "2026-07-07",
    "changes": [
      "Log docházky: filtr uživatele a statusu nahrazen excelovým multi-select filtrem s vyhledáváním a hromadným výběrem/zrušením výběru",
      "Opravena chyba, kdy se do filtru nedostali uživatelé/statusy z pozdějších stránek po kliknutí na Načíst další záznamy"
    ]
  },
  {
    "version": "2.12.4",
    "date": "2026-07-07",
    "changes": [
      "Denní modal: kompaktnější horní část s výběrem statusů (menší dlaždice, menší mezery), aby nebylo nutné v této části scrollovat"
    ]
  },
  {
    "version": "2.12.3",
    "date": "2026-07-07",
    "changes": [
      "Denní modal: spodní dynamická oblast (mapa/poznámka) má nyní rezervovaný prostor, takže velikost modalu se při přepínání statusů neskáče"
    ]
  },
  {
    "version": "2.12.2",
    "date": "2026-07-07",
    "changes": [
      "Denní modal: spodní dynamická oblast nyní zobrazuje vždy jen jednu věc podle vybraného statusu (mapa kanceláře, nebo poznámka), místo aby se zobrazovaly obě zároveň",
      "Neaktivní zašedlá mapa kanceláře byla odstraněna, mapa se zobrazí pouze pro status Kancelář"
    ]
  },
  {
    "version": "2.12.1",
    "date": "2026-07-07",
    "changes": [
      "Administrace statusů: doplněn chybějící sloupec Poznámka do tabulky statusů, aby šel příznak allows_note vidět bez otevření editace"
    ]
  },
  {
    "version": "2.12.0",
    "date": "2026-07-07",
    "changes": [
      "Docházka: krátká poznámka k dennímu záznamu u vybraných statusů (nastavitelné v administraci přes příznak allows_note)",
      "Denní modal nově zobrazuje pole poznámky místo mapy kanceláře, pokud vybraný status poznámku podporuje",
      "Chip v kalendáři zobrazuje tužkovou ikonku s náhledem poznámky v tooltipu, pokud je vyplněná"
    ]
  },
  {
    "version": "2.11.6",
    "date": "2026-05-18",
    "changes": [
      "Dovolené: hromadné schválení a zamítnutí používá sjednocenou kontrolu oprávnění approve_vacation_scope na frontendu i backendu",
      "Dovolené: frontend nově upozorní, pokud backend některé vybrané záznamy přeskočí, a audit log uvádí konkrétní důvod přeskočení"
    ]
  },
  {
    "version": "2.11.5",
    "date": "2026-05-14",
    "changes": [
      "Rezervace stolů: uvolněné pevné místo má nově samostatné zelené vizuální označení a vlastní popis v legendě",
      "Mapy jasně rozlišují obsazené místo, pevné místo bez statusu a pevné místo fyzicky volné kvůli statusu mimo kancelář"
    ]
  },
  {
    "version": "2.11.4",
    "date": "2026-05-14",
    "changes": [
      "Rezervace stolů: pevné místo lze nově rezervovat, pokud má jeho vlastník na daný den explicitní status mimo kancelář, například Dovolená",
      "Rezervace stolů: backend nyní chrání ukládání rezervací proti obsazenému stolu, přítomnému pevnému vlastníkovi a neznámému stavu bez zadaného statusu"
    ]
  },
  {
    "version": "2.11.3",
    "date": "2026-05-13",
    "changes": [
      "Org. struktura: doplněn checkbox pro zapnutí nebo vypnutí zobrazování názvů týmů v kalendáři",
      "Kalendář při vypnutém nastavení zachová řazení podle týmů, ale nezobrazuje meziřádky názvů týmů ani Bez týmu"
    ]
  },
  {
    "version": "2.11.2",
    "date": "2026-05-13",
    "changes": [
      "Kalendář nyní řadí oddělení a týmy podle pořadí v DB, vedoucí oddělení zobrazuje vždy první a ostatní zaměstnance řadí podle české abecedy",
      "Zvětšen text čísla a názvu dne v horní řádce kalendáře bez zásahu do vodoznaků v buňkách"
    ]
  },
  {
    "version": "2.11.1",
    "date": "2026-05-12",
    "changes": [
      "GDPR analýza nyní zobrazuje kompletní přehled měsíců: ke smazání, ponecháno v retenci i ponechané dovolené"
    ]
  },
  {
    "version": "2.11.0",
    "date": "2026-05-12",
    "changes": [
      "GDPR: automatizovaný systém mazání docházky s retenční politikou (aktuální + 2 předchozí měsíce)",
      "GDPR: dovolené se uchovávají do konce kalendářního roku, 1. ledna se mažou i ony",
      "GDPR: analýza spustitelná ručně nebo automaticky 1. dne každého měsíce — čeká na schválení adminem",
      "GDPR: před každým mazáním se vytvoří záloha TRANSACTION databáze",
      "GDPR: kompletní seznam záznamů k smazání seskupený po měsících v admin sekci",
      "GDPR: notifikace emailem a in-app pro adminy při čekající analýze",
      "GDPR: log provedených promazání v novém sheetu PURGE_LOG"
    ]
  },
  {
    "version": "2.10.28",
    "date": "2026-05-12",
    "changes": [
      "Červený okraj chipu (chybějící rezervace stolu) se nyní zobrazuje nad pruhem s časem příchodu"
    ]
  },
  {
    "version": "2.10.27",
    "date": "2026-05-12",
    "changes": [
      "Oprava vodoznaku dne v buňkách uživatelů: white-space nowrap zabraňuje zalomení dvouciferných čísel dnů"
    ]
  },
  {
    "version": "2.10.26",
    "date": "2026-05-12",
    "changes": [
      "Oprava zalomení čísla dne v hlavičce: přidáno white-space nowrap a overflow hidden pro zaručení jednoho řádku"
    ]
  },
  {
    "version": "2.10.25",
    "date": "2026-05-12",
    "changes": [
      "Oprava hlavičky dnů: číslo a zkratka dne vždy na jednom řádku (flex-direction row, zmenšené fonty)",
      "Oprava time tagu v chipu statusu: pruh je celošířkový, na spodním okraji, vyšší a čitelnější"
    ]
  },
  {
    "version": "2.10.24",
    "date": "2026-05-12",
    "changes": [
      "Oprava pozice zkratky statusu při zobrazení času příchodu: zkratka se nyní centruje do prostoru nad pruhem s časem"
    ]
  },
  {
    "version": "2.10.23",
    "date": "2026-05-12",
    "changes": [
      "Oprava šířky modálního okna detailu statusu: přidáno !important pro přepsání výchozí šířky admin-modal-compact"
    ]
  },
  {
    "version": "2.10.22",
    "date": "2026-05-12",
    "changes": [
      "Administrace statusů: detail statusu přepracován do kompaktního dvousloupcového rozvržení ve stylu profilového okna",
      "Statusy mají nově vlastní nastavení barvy pozadí a textu pro štítek času příchodu, aby byl čas čitelný na všech barvách statusů"
    ]
  },
  {
    "version": "2.10.21",
    "date": "2026-05-11",
    "changes": [
      "Doplněna diagnostika debugAttendanceSlotCollisions pro vyhledání dnů, kde se současně vyskytuje ALL_DAY a AM/PM docházka",
      "Diagnostika vypisuje dotčené uživatele, datum, sloty, statusy, attendance_id, created_at a návrh ručního vyhodnocení bez úprav dat"
    ]
  },
  {
    "version": "2.10.20",
    "date": "2026-05-11",
    "changes": [
      "Hotfix docházky: při přepnutí mezi půldnem a celým dnem se z pending save fronty odstraní kolidující sloty",
      "Backend saveAttendanceEntries nově atomicky hlídá, aby pro jeden den nevznikl současně ALL_DAY a AM/PM záznam"
    ]
  },
  {
    "version": "2.10.19",
    "date": "2026-05-10",
    "changes": [
      "Dovolenkový pohled používá samostatný autoritativní výpočet bilancí přes getVacationBalances",
      "Při načítání nebo změně dovolené se místo dočasně zavádějících hodnot zobrazí čekací stav a přesná bilance se doplní po odpovědi serveru"
    ]
  },
  {
    "version": "2.10.18",
    "date": "2026-05-10",
    "changes": [
      "Optimalizace startu: úvodní getPlannerData už nenačítá celý ATTENDANCE list jen kvůli dovolenkovým bilancím",
      "Docházková data zůstávají načítaná samostatně až po prvním vykreslení kalendáře"
    ]
  },
  {
    "version": "2.10.17",
    "date": "2026-05-10",
    "changes": [
      "Optimalizace startu: strukturální oprava hlaviček databáze se už nespouští při každém otevření aplikace",
      "Oprava hlaviček DB nově běží jako servisní údržba po úspěšné denní záloze a lze ji spustit ručně přes runDatabaseHeaderRepair"
    ]
  },
  {
    "version": "2.10.16",
    "date": "2026-05-10",
    "changes": [
      "Diagnostika pomalého startu aplikace: backend getPlannerData nově vrací časování jednotlivých načítacích kroků a počty načtených záznamů",
      "Frontend zapisuje do konzole čas volání serveru, přípravy profilu, vykreslení kalendáře a dobu do skrytí úvodní obrazovky"
    ]
  },
  {
    "version": "2.10.15",
    "date": "2026-05-09",
    "changes": [
      "Bezpečnostní stabilizace docházky: schválení a zamítnutí dovolené už nepřepisuje celý ATTENDANCE list",
      "Zamítnutá dovolená se nově uchovává jako stav rejected a ve frontendu ani výpočtech se nezobrazuje",
      "Autosave docházky zapisuje cíleně konkrétní řádky, hromadné mazání má limity, audit logy a nevykonává plošný přepis databáze",
      "Obnovené delete fronty z prohlížeče se už automaticky nepřehrávají a duplicitní hlavičky databázových listů jsou blokovány"
    ]
  },
  {
    "version": "2.10.14",
    "date": "2026-05-04",
    "changes": [
      "Hotfix GDPR maskování: backend nově odmítá uložit maskovací status jako reálný docházkový záznam",
      "Diagnostika debugPrivacyStatusMapping nyní zapisuje výsledek do Logger.log a počítá fyzicky uložené maskovací statusy v ATTENDANCE"
    ]
  },
  {
    "version": "2.10.13",
    "date": "2026-05-04",
    "changes": [
      "Hotfix GDPR maskování: docházkové statusy se před maskováním i při vypnutém maskování kanonizují podle číselníku statusů",
      "Doplněna diagnostika debugPrivacyStatusMapping pro kontrolu párování status_id mezi ATTENDANCE a číselníkem"
    ]
  },
  {
    "version": "2.10.12",
    "date": "2026-05-04",
    "changes": [
      "Hotfix GDPR maskování: status_id a masked_status_id se nyní trimují, aby skryté mezery nebo prázdné hodnoty nespouštěly fallback GDPR"
    ]
  },
  {
    "version": "2.10.11",
    "date": "2026-04-30",
    "changes": [
      "Oprava GDPR maskování: prázdné pole Maskováno jako nyní znamená nemaskovat daný status, ne použít první maskovací status"
    ]
  },
  {
    "version": "2.10.10",
    "date": "2026-04-30",
    "changes": [
      "GDPR maskování: přidána funkční backendová vrstva pro docházku, denní statistiky, log statusů a týmovou kalendářovou synchronizaci",
      "Administrace statusů: doplněna kontrola chybějících nebo neaktivních maskovacích statusů"
    ]
  },
  {
    "version": "2.10.9",
    "date": "2026-04-30",
    "changes": [
      "Administrace oprávnění: GDPR viditelnost statusů omezena pouze na používané organizační role MEMBER, GROUP_LEADER, DEPT_LEADER a SECTION_LEADER"
    ]
  },
  {
    "version": "2.10.8",
    "date": "2026-04-30",
    "changes": [
      "Administrace oprávnění: GDPR viditelnost statusů je nově plně nastavitelná podle organizačních rolí z POSITIONS.org_role"
    ]
  },
  {
    "version": "2.10.7",
    "date": "2026-04-30",
    "changes": [
      "Administrace oprávnění: doplněn GDPR přehled viditelnosti statusů podle organizační role z POSITIONS.org_role"
    ]
  },
  {
    "version": "2.10.6",
    "date": "2026-04-30",
    "changes": [
      "Administrace statusů: přidána konfigurace GDPR maskování, maskovací statusy a globální přepínač aktivace"
    ]
  },
  {
    "version": "2.10.5",
    "date": "2026-04-30",
    "changes": [
      "Plánovací kalendář: potvrzení smazání události se nyní zobrazuje přímo v původním modal okně bez změny jeho rozměru a pozice"
    ]
  },
  {
    "version": "2.10.4",
    "date": "2026-04-30",
    "changes": [
      "Administrace: přidáno vyhledávání uživatelů napříč všemi sloupci",
      "Oprava zobrazení footeru při vstupu do Administrace"
    ]
  },
  {
    "version": "2.10.3",
    "date": "2026-04-27",
    "changes": [
      "Bezpečnostní oprava: SUPERADMIN vidí docházku pouze vlastního úseku (OWN_SECTION scope)",
      "Server nyní odesílá zaměstnance pouze z úseku přihlášeného uživatele"
    ]
  },
  {
    "version": "2.10.2",
    "date": "2026-04-16",
    "changes": [
      "Modal akcnich tydnu: zobrazeni od aktualniho tydne +10 dalsich"
    ]
  },
  {
    "version": "2.10.1",
    "date": "2026-04-13",
    "changes": [
      "Oprava: Dynamické generování matice rolí podle existujících pozic"
    ]
  },
  {
    "version": "2.10.0",
    "date": "2026-04-13",
    "changes": [
      "Implementace konfigurovatelné synchronizace týmového kalendáře"
    ]
  },
  {
    "version": "2.9.0",
    "date": "2026-04-02",
    "changes": [
      "Oprava detekce potřeby rezervace stolu (chybný název vlastnosti needs_desk -> allows_desk_reservation)"
    ]
  },
  {
    "version": "2.8.9",
    "date": "2026-04-01",
    "changes": [
      "Oprava role dropdown: admin muze u sebe videt vlastni roli, u ostatnich jen nizsi"
    ]
  },
  {
    "version": "2.8.8",
    "date": "2026-04-01",
    "changes": [
      "Marketing modul: viditelnost jako stats, YYYY-WW format kt, pill s Po/Ct labely, tooltip bez START"
    ]
  },
  {
    "version": "2.8.7",
    "date": "2026-04-01",
    "changes": [
      "Oprava ukladani kampani - spravny return { success: true } z Admin.updateMarketingWeeks"
    ]
  },
  {
    "version": "2.8.6",
    "date": "2026-04-01",
    "changes": [
      "Oprava ulozeni kampani (chybejici wrapper), redesign tooltipu, auto-predvyplneni 10 tydnu v modalu"
    ]
  },
  {
    "version": "2.8.5",
    "date": "2026-04-01",
    "changes": [
      "Oprava marketingoveho modulu: pointer-events, design sjednocen se statistikami, click handler"
    ]
  },
  {
    "version": "2.8.4",
    "date": "2026-04-01",
    "changes": [
      "Oprava interaktivity marketingového modulu - hasPermission oprava a trigger tooltipu na celou plochu."
    ]
  },
  {
    "version": "2.8.3",
    "date": "2026-04-01",
    "changes": [
      "Oprava inicializace marketingového modulu při prvním startu aplikace."
    ]
  },
  {
    "version": "2.8.2",
    "date": "2026-04-01",
    "changes": [
      "Stabilizace marketingového modulu - ošetření chyb a přidání diagnostických logů do konzole."
    ]
  },
  {
    "version": "2.8.1",
    "date": "2026-04-01",
    "changes": [
      "Oprava funkčnosti marketingového modulu - oprava z-indexu a inicializace kliknutí."
    ]
  },
  {
    "version": "2.8.0",
    "date": "2026-04-01",
    "changes": [
      "Implementace komplexního zálohovacího systému Backup.gs - denní plné zálohy a hodinová ochrana docházky."
    ]
  },
  {
    "version": "2.7.7",
    "date": "2026-04-01",
    "changes": [
      "Sjednocení designu marketingového modulu se statistikami a oprava výchozího popisku KT."
    ]
  },
  {
    "version": "2.7.6",
    "date": "2026-04-01",
    "changes": [
      "Oprava viditelnosti a umístění marketingového modulu v liště. UI úpravy pro display:flex."
    ]
  },
  {
    "version": "2.7.5",
    "date": "2026-04-01",
    "changes": [
      "Správa marketingových týdnů přímo z topbaru - interaktivní modal a inline editace."
    ]
  },
  {
    "version": "2.7.4",
    "date": "2026-04-01",
    "changes": [
      "Oprava vykreslování docházky, robustnější formátování času a stabilizace hlavičky changelogu."
    ]
  },
  {
    "version": "2.7.3",
    "date": "2026-04-01",
    "changes": [
      "Redesign changelogu: seskupení po dnech, klasifikace typu změny, barevné tečky"
    ]
  },
  {
    "version": "2.7.2",
    "date": "2026-04-01",
    "changes": [
      "Širší modální okno statusu, oprava ukládání default_work_start_time po zobrazení"
    ]
  },
  {
    "version": "2.7.1",
    "date": "2026-04-01",
    "changes": [
      "Redesign modálního okna statusu, řádkový přepínač zobrazení času, oprava auto-extend schématu pro shows_work_time"
    ]
  },
  {
    "version": "2.7.0",
    "date": "2026-04-01",
    "changes": [
      "Konfigurovatelné zobrazení času příchodu per-status (shows_work_time)"
    ]
  },
  {
    "version": "2.6.0",
    "date": "2026-04-01",
    "changes": [
      "Redesign profilu: kompaktní header, 2-sloupcové rozložení bez scrollování, barevné karty"
    ]
  },
  {
    "version": "2.5.3",
    "date": "2026-04-01",
    "changes": [
      "Oprava formátu času příchodu v chipu a uložení jako text v DB"
    ]
  },
  {
    "version": "2.5.2",
    "date": "2026-04-01",
    "changes": [
      "Oprava auto-extend schématu pro show_work_start_time a work_start_time"
    ]
  },
  {
    "version": "2.5.1",
    "date": "2026-04-01",
    "changes": [
      "Zobrazení času příchodu v badgi statusu Kancelář"
    ]
  },
  {
    "version": "2.5.0",
    "date": "2026-04-01",
    "changes": [
      "Přidání zobrazení času příchodu pro status Kancelář"
    ]
  },
  {
    "version": "2.4.2",
    "date": "2026-03-31",
    "changes": [
      "Testovaci nasazeni"
    ]
  },
  {
    "version": "2.4.1",
    "date": "2026-03-31",
    "changes": [
      "Testovací commit"
    ]
  },
  {
    "version": "2.4.0",
    "date": "2026-03-28",
    "changes": [
      "RBAC Scoped Engine připraven",
      "Implementace pokročilého řízení přístupu (RBAC)",
      "Optimalizace výkonu vykreslování kalendáře",
      "Vylepšené logování změn"
    ]
  },
  {
    "version": "2.3.0",
    "date": "2026-03-15",
    "changes": [
      "Přidána podpora pro více oddělení",
      "Oprava chyb v synchronizaci s Google Kalendářem",
      "Nové ikonky v navigaci"
    ]
  }
];
