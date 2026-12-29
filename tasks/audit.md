# Audit webové aplikace (docházkový systém + planner)

Datum: 17.09.2026 · Verze kódu: APP_VERSION 2.16.1
Rozsah: kořenové `.gs` soubory + `index.html`, `App_js.html`, `Admin_js.html`, `Wizard_js.html`, `Styles_css.html`.
Mimo rozsah: `dochazka-sheet/` (samostatný projekt).

**Stav:** dávka 1 (body 1–3 z tabulky na konci) je hotová — viz sekci „Provedeno" níže.
Zbytek reportu popisuje stav před touto dávkou.

---

## Shrnutí

Aplikace je funkčně bohatá a na několika místech už optimalizovaná vědomě (instrumentace `startupPerf`,
dávkový zápis docházky, deduplikace přes `Set`, optimistické updaty v UI). Slabiny nejsou v algoritmech
ve frontendu, ale v **datové vrstvě a v počtu serverových requestů**.

Pět věcí s největším dopadem:

| # | Problém | Kde | Dopad |
|---|---------|-----|-------|
| 1 | Globální zámek drží přes volání Calendar API | `Code.gs:1041–1408` | Souběžné ukládání se serializuje; uživatelé dostávají „Zápis právě probíhá" |
| 2 | Žádná cache mezi requesty — každý request čte celé listy znovu | `Database.gs:52–77` | Start aplikace = ~7 requestů, list USERS se přečte 7×, ATTENDANCE 3× |
| 3 | `DB.clearCache(sheetName)` nic nemaže (nesouhlasí klíč) | `Database.gs:37` vs `:47` | Skrytá chyba: po zápisu může stejný běh číst zastaralá data |
| 4 | Rezervace stolů: 1 serverové volání na každý den | `App_js.html:2838–2858` | Hromadná rezervace na měsíc = ~20 requestů, každý čte 3 celé listy |
| 5 | Zápis po jednotlivých buňkách ve smyčkách | 12 míst, viz A5 | Jedno API volání na řádek místo jednoho na celý blok |

Mrtvého kódu je cca **560 řádků `.gs`** + 2 nepoužité soubory + ~60 kandidátů na nepoužité CSS třídy.

---

## A. Zátěž, volání a dotazy

### A1. Start aplikace = 7 serverových requestů, každý čte znovu celou databázi

Sekvence po otevření appky:

| # | Volání | Čte celé listy |
|---|--------|----------------|
| 1 | `getPlannerData` (`Code.gs:218`) | USERS, DEPARTMENTS, SECTIONS, POSITIONS, GROUPS, ATTENDANCE_STATUSES, VACATION_CONFIG, SECTION_VIEW_CONFIG, OFFICE_MAPS, PLANNER_GROUPS, PLANNER_GROUP_MEMBERS, PLANNER_EVENTS, RBAC_CONFIG, NAMED_DAYS, MARKETING_WEEKS (~15) |
| 2 | `getMonthAttendance` (`Code.gs:663`) | USERS, **ATTENDANCE (celá)**, ATTENDANCE_STATUSES, POSITIONS, RBAC |
| 3 | `getMapReservationsForMonth` (`App_js.html:293`) | MAP_RESERVATIONS, OFFICE_MAPS |
| 4 | `getVacationBalances` (`Code.gs:708`) | USERS, POSITIONS, STATUSES, **ATTENDANCE (celá)** |
| 5 | `updateUserActivity` (`App_js.html:503`) | USERS |
| 6 | `getDailyStats` (`Code.gs:2061`) | USERS, **ATTENDANCE (celá)**, STATUSES, POSITIONS, RBAC |
| 7 | `getNotifications` (`Code.gs:485`) | NOTIFICATIONS, USERS, DEPARTMENTS |

Každý request je v Apps Scriptu samostatná exekuce, takže cache v `DB._tableCache` i `Auth._currentUserCache`
začíná prázdná. Výsledek: **list USERS se při jednom startu přečte 7×, list ATTENDANCE 3×.**

*Řešení:* sloučit 2+4+6 do jednoho endpointu (např. `getInitialViewData(year, month)`) a USERS/STATUSES/POSITIONS/RBAC
cachovat v `CacheService.getScriptCache()` s invalidací při zápisu. Odhad: −4 requesty, −60 % čtení při startu.

### A2. `CacheService` se nepoužívá vůbec

`grep CacheService *.gs` → 0 výskytů. Číselníky, které se mění řádově jednou za týdny (STATUSES, POSITIONS,
RBAC_CONFIG, SECTIONS, DEPARTMENTS, NAMED_DAYS), se čtou z listu při každém requestu každého uživatele.
Toto je největší jednorázový zisk poměrem přínos/práce.

### A3. `DB.clearCache(sheetName)` je no-op — skrytá chyba

`Database.gs:47` ukládá pod klíč `ss.getId() + "_" + sheetName`, ale `Database.gs:37` maže klíč `sheetName`.
Invalidace tedy nikdy nezasáhne. `DB.insertRow` (`Database.gs:82`) se na ni spoléhá.
Projeví se jen v rámci jedné exekuce (vložím řádek → následné `getTable` vrátí stará data), ale je to pravá chyba,
ne jen výkonnostní detail — a zablokuje to jakékoli budoucí sdílené cachování.

### A4. Globální zámek drží přes Calendar API

`saveAttendanceEntries` (`Code.gs:1040`) bere `LockService.getScriptLock()` s `tryLock(15000)` a drží ho až do
`finally` na řádku 1405. Uvnitř zámku běží:
- `SpreadsheetApp.flush()` a synchronizace rezervací stolů (`Code.gs:1320–1370`),
- **synchronní volání Calendar API** (`Code.gs:1373–1392`).

`CalendarSync._upsertEvent` dělá na každý záznam `Calendar.Events.list` + `remove` + `insert`,
a `syncTeamEvent` totéž pro každého nadřízeného. Uložení 20 dnů dovolené = 40+ volání Calendar API,
po celou dobu je zamčený **celý skript pro všechny uživatele**.

*Řešení:* zámek uvolnit hned po zápisu do sheetu, kalendářní synchronizaci přesunout mimo zámek
(ideálně do fronty zpracovávané triggerem). Zámek je tu správně kvůli konzistenci docházky, ale nemá
chránit externí API.

Stejný vzor je v `approveVacationEntries`, `rejectVacationEntries`, `processVacationDecisions`,
`clearAttendanceEntry`, `clearAttendanceEntries` (zámky na `Code.gs:1414, 1476, 1576, 1772, 1873`).

### A5. Zápis po jednotlivých buňkách ve smyčce

Jedno API volání na řádek místo jednoho `setValues` na blok:

- `Code.gs:592` `markNotificationRead`
- `Code.gs:623` `markAllNotificationsRead` (bez `break`, projde všechny notifikace uživatele)
- `Code.gs:652` `_markRegNotifsRead`
- `Code.gs:1447`, `Code.gs:1507` approve/reject dovolené
- `Code.gs:1641`, `Code.gs:1663` `processVacationDecisions`
- `Code.gs:1759` `_markVacationNotifsProcessed`
- `Code.gs:2048` `updateUserActivity` (běží každých 5 min u každého uživatele)
- `Admin.gs:319`, `Admin.gs:785`, `Admin.gs:903`
- `CalendarSync.gs:1020`, `Admin.gs:296`, `Admin.gs:368` (přidávání hlaviček)

`saveAttendanceEntries` to dělá správně (`Code.gs:1295` cílený `setValues` po řádcích + jeden blokový insert
na `Code.gs:1299`) — ten vzor stačí zopakovat jinde.

### A6. Rezervace stolů: N+1

`_batchMapSaveReservation` (`App_js.html:2838`) mapuje `eligibleDates` na `callServer('saveMapReservation', …)`
— **jeden request na každý den**. Serverová `Admin.saveMapReservation` přitom na každé volání čte
celou MAP_RESERVATIONS, OFFICE_MAPS a přes `_deskOwnerNeedsDesk` i **celou ATTENDANCE**.

Hromadná rezervace na 20 dnů = 20 requestů × 3 celé listy = 60 plných čtení.

*Řešení:* dávkový endpoint `saveMapReservations(array)` po vzoru `saveAttendanceEntries`.
Stejně tak `deleteMapReservation` (5 volacích míst v `App_js.html`).

### A7. Každé uložení v administraci = 5 requestů

`Admin_js.html:1331–1345`: po úspěšném `callServer(serverMethod, …)` se volá `this.refreshAllData()`
(= 4 paralelní requesty: `getAdminOrgData`, `getAllUsers`, `getAttendanceStatuses`, `getNamedDays`,
`Admin_js.html:102`) **a k tomu** `refreshApp({ full: true })` → `getPlannerData` (dalších ~15 čtení listů).

Přejmenování jedné lokace tedy spustí ~20 plných čtení listů. UI přitom už udělalo optimistický update,
takže plný refresh je pojistka, ne nutnost.

`refreshAllData()` se volá ze 17 míst (`Admin_js.html`).

### A8. Tři nezávislé pětiminutové časovače

- `App_js.html:492` → `updateUserActivity` každých 5 min
- `App_js.html:498` → `updateDailyStats` → `getDailyStats` každých 5 min
- `App_js.html:3750` (`startHeartbeat`) → `loadAttendance` → `getMonthAttendance` (+ rezervace) každých 5 min

To jsou **3–4 requesty na uživatele za 5 minut**, každý s plným čtením ATTENDANCE nebo USERS.
Navíc jsou to dva samostatné „heartbeat" mechanismy (`heartbeatTimer` vs `_heartbeatTimer`), které o sobě nevědí.

**Korekce (17.09.2026):** původní číslo bylo podhodnocené. `startHeartbeat` volá `loadAttendance()`,
ta na konci spouští `startBackgroundPrefetch()` (`App_js.html:306`), a ta ve smyčce přes 13 měsíců
volala `updateDailyStats()` — tedy 13× `getDailyStats` na stejné datum. Při druhém a každém dalším běhu
jsou měsíce v `_attendanceCache`, smyčka proletí okamžitě a všech 13 requestů odejde souběžně.
Skutečná zátěž tedy byla ~**16 requestů na kartu za 5 minut**, nikoli 3–4; při 50 kartách ~11 000/hodinu.
Dvanáct z těch třinácti odpovědí navíc zahodil strážce `_statsUpdateId`. **Opraveno — viz „Provedeno (dávka 1)".**

*Řešení:* jeden časovač, jeden souhrnný endpoint, delší interval pro statistiky a aktivitu.

### A9. Migrace schématu při každém čtení

`Admin._getPositionsWithMigration` při **každém** `getOrgData` čte hlavičku listu POSITIONS a kontroluje,
jestli chybí sloupec `org_role`. To je jednorázová migrace spouštěná stokrát denně.
Patří do `Setup`/údržbového triggeru, ne do read-path.

### A10. Celý frontend se posílá inline při každém načtení

`index.html` vkládá přes `include()` (`index.html:10, 127, 1610–1613`) soubory Styles_css (208 KB),
App_js (307 KB), Admin_js (240 KB), Wizard_js — **~860 KB nekomprimovaného obsahu v jedné HTML odpovědi**.
GAS to posílá gzipnuté, ale nic z toho nelze cachovat v prohlížeči napříč načteními a vše se pokaždé parsuje.

Admin_js (240 KB) se navíc načítá i uživatelům, kteří administraci vůbec nevidí (ikona se skrývá až
v JS podle `hasPermission('access_admin')`).

*Řešení (bez přestavby):* neposílat `Admin_js` uživatelům bez admin práv — rozhodnutí v šabloně `index.html`
podle serverem zjištěné role. Uspoří to ~28 % payloadu většině uživatelů.

---

## B. Duplicity a opakující se kód

### B1. `getISOWeek` je v `App_js.html` definovaná dvakrát
`App_js.html:720` a `App_js.html:4709` — identické tělo (liší se jen `let`/`const`).
Druhá definice tiše přepisuje první. Navíc `getWeekId` (`App_js.html:729`) počítá tu samou ISO-week matematiku potřetí.

### B2. Dvě různé implementace audit logu
- `_auditLog` (`Code.gs:48`) → přes `DB.insertRow`, mapuje hodnoty podle hlaviček.
- `CalendarSync._auditLog` (`CalendarSync.gs:1032`) → přímý `sheet.appendRow([…])` s **napevno zadaným pořadím sloupců**.

Zapisují do stejného listu AUDIT_LOG. Druhá varianta se rozbije při jakékoli změně pořadí sloupců.
Na `Code.gs:1359` je pak ještě třetí varianta — inline `DB.insertRow` do AUDIT_LOG místo volání `_auditLog`.

### B3. ~30 identických try/catch obalů
`Admin.gs:1012–1429`, ~420 řádků ve tvaru:

```js
function xxx(args) {
  try { return { success: true, data: Admin.xxx(args) }; }
  catch (e) { return { success: false, error: e.toString() }; }
}
```

Apps Script vyžaduje pojmenované top-level funkce pro `google.script.run`, takže je nelze zrušit úplně —
ale tělo může být jednořádkové `return _rpc(function(){ return Admin.xxx(args); });`.
Úspora ~300 řádků a jedno místo pro logování chyb.

### B4. Vzor „načti celý list → najdi řádek podle indexu hlavičky → zapiš buňku"
17× `getDataRange().getValues()` v `Code.gs`, 60× `headers.indexOf(...)`. Vždy ručně, vždy trochu jinak.
Chybí v `DB` metoda typu `updateRowById(ss, sheet, idColumn, id, patch)` — přitom `Admin.updateEntity` už
něco takového dělá, jen se používá pouze v administraci.

### B5. Schvalování dovolené existuje dvakrát
`processVacationDecisions` (`Code.gs:1575–1744`) obsahuje schvalovací i zamítací smyčku (`:1631` a `:1653`)
a plně nahrazuje `approveVacationEntries` (`Code.gs:1413`) a `rejectVacationEntries` (`Code.gs:1475`).
Ty dvě starší funkce už nikdo nevolá — viz C1. Obě smyčky uvnitř `processVacationDecisions` jsou navíc
navzájem téměř identické (liší se konstantou a cílovým polem).

### B6. Číslo verze na pěti místech
`Version.gs:6` (`APP_VERSION`), `0_VERZE.gs:11` (`DEPLOYED_VERSION`), `index.html:529` (natvrdo `v2.16.1`),
`version.json`, `changelog.json`. Poslední dva jsou zaseknuté na **2.13.11 z 08.07.2026** (viz C4).
Footer v `index.html:530` navíc obsahuje ručně psaný popis změny a datum — tedy duplicitu `APP_CHANGELOG[0]`.

*Řešení:* footer plnit z `getAppVersionInfo()` (ta funkce už existuje, `Code.gs:187`, a frontend ji volá).

---

## C. Mrtvý kód

### C1. Nevolané serverové funkce (~230 řádků)
Ověřeno křížově proti všem `callServer` cílům, triggerům i internímu použití v `.gs`:

| Funkce | Umístění | Délka |
|--------|----------|-------|
| `approveVacationEntries` | `Code.gs:1413` | 62 ř. |
| `rejectVacationEntries` | `Code.gs:1475` | 58 ř. |
| `clearAttendanceEntry` | `Code.gs:1771` | 101 ř. (nahrazena `clearAttendanceEntries`) |
| `RESET_APP_FOR_WIZARD` | `Code.gs:2020` | 11 ř. |

### C2. Ladicí kód v produkci (~330 řádků)
- `debugPrivacyStatusMapping` (`Code.gs:812`, 105 ř.) — volaná jen z `debugAttendanceSlotCollisions`
- `debugAttendanceSlotCollisions` (`Code.gs:917`, 123 ř.) — nevolaná odnikud
- `DebugUtils.gs` (44 ř.) — `debugResetApp`, `debugClearDatabase`; nevolané, ale **destruktivní** a nasazují se do produkce
- `CalendarSyncDebug.gs` (183 ř.) — `debugCalendarSync` a `rebuildPlannerCalendarSync` nevolané;
  `rebuildPersonalCalendarSync` volaná z UI je, takže soubor smazat nelze celý

`DebugUtils.gs` doporučuji přidat do `.claspignore` — mazání databáze jedním kliknutím v editoru je zbytečné riziko.

### C3. Nepoužitý soubor `Admin_html.html`
34 řádků, `include('Admin_html')` se nikde nevolá (`index.html` includuje jen Styles_css, Wizard_html, Wizard_js, App_js, Admin_js).

### C4. Zastaralé `version.json` a `changelog.json`
Obě na verzi 2.13.11 (08.07.2026), kód je na 2.16.1 (09.09.2026). Jsou v `.claspignore`, do GAS se nenahrávají
a nikdo je nečte (jediné výskyty jsou v `.claude/settings.local.json`). `changelog.json` má 16 KB
a duplikuje `APP_CHANGELOG` ve `Version.gs`.

### C5. Kandidáti na nepoužité CSS třídy
Ze 728 tříd ve `Styles_css.html` se 60 nevyskytuje nikde v markupu ani v JS — např.
`att-slot-tab(s)`, `batch-banner-*`, `brush-desk/wall/empty`, `org-container`, `org-header`, `org-section-card`,
`promo-table`, `promo-day-*`, `sec-type-*`, `tree-row-*`, `val-green`, `val-red`, `indent-1/2`, `w3`.

**Pozor:** část z nich může vznikat dynamicky (skládáním názvu v JS), takže před smazáním je nutné ověřit
každou zvlášť. Jde o cca 8 % stylů, tedy řádově 10–15 KB payloadu.

---

## D. Architektura

### D1. `Code.gs` je 2 887 řádků a míchá pět vrstev
Autorizace (`_resolveOrgRole`, `_canManageTargetAttendance`), doménová logika docházky, dovolené, plánovač,
notifikace, audit log, export, i tenké RPC obaly pro `Purge`. Pojmenované sekce v souboru sice jsou,
ale orientace je náročná a funkce nad 150 řádků nejsou výjimkou (`processVacationDecisions` 170,
`clearAttendanceEntries` 148, `saveAttendanceEntries` ~370).

Rozdělení podle domény (`Attendance.gs`, `Vacation.gs`, `Planner.gs`, `Notifications.gs`) by nezměnilo
žádné chování — v GAS jde jen o pořadí souborů — a výrazně by zlepšilo orientaci.

### D2. Nekonzistentní kontrakt chyb
Tři styly vedle sebe:
- metody `Admin.*` **vyhazují** výjimku (`throw new Error("Nedostatečná oprávnění…")`),
- top-level funkce vracejí `{ success: false, error: … }`,
- `Admin.saveMapReservation` vrací `{ success: false, error: … }` přímo z doménové metody.

Frontend to řeší dvakrát různě — někde `if (res.success)`, někde `try/catch` kolem `callServer`.
Jednotný kontrakt (doména hází, obal převádí) by odstranil i duplicitu z B3.

### D3. Ruční reset cache jako signál problému
`Code.gs:668`: `if (Auth._rbacCache !== undefined) Auth._rbacCache = null;` s komentářem
„prevence zastaralých dat". Cache, kterou je potřeba ručně nulovat na začátku konkrétního endpointu,
znamená, že její životní cyklus není definovaný. Totéž platí pro `Auth._currentUserCache` a `DB._tableCache`
(viz A3). Stojí za jednotné řešení: cache patří k requestu, invalidace k zápisu.

### D4. Sheets jako databáze bez jakékoli indexace
Každý dotaz je `getDataRange().getValues()` + `filter()` v JS. Dokud purge drží ATTENDANCE na „aktuální měsíc + 2"
(`Purge.gs:5`), je objem zvládnutelný — ale záznamy dovolené se podle `Purge.gs:22` (`retention_category=YEAR_END`)
drží celý rok, takže list roste. Jakmile se blíží desítkám tisíc řádků, začne být rozhodující, že se čte
celý list třikrát při každém startu (A1).

Střední cesta bez přestavby: ukládat ATTENDANCE po měsících do samostatných listů (`ATTENDANCE_2026-09`),
pak `getMonthAttendance` čte jeden malý list místo celé historie.

### D5. `saveMapReservation` nemá zámek
Na rozdíl od docházky (A4) běží rezervace stolů bez `LockService`. Kontrola „stůl už je obsazený"
(`occupiedByOtherReservation` v `Admin.gs`) a následný zápis nejsou atomické — dva uživatelé, kteří kliknou
na stejný stůl současně, můžou oba projít. Pravděpodobnost je malá, důsledek (dvojí rezervace) tichý.

### D6. Žádné testy
V projektu není jediný testovací soubor. U logiky jako `_calculateVacationEntitlement`,
`getVacationDecisionSkipReason` nebo výpočtu ISO týdnů by i pár čistě funkčních testů
(bez Sheets, jen vstup→výstup) zachytilo regrese, které dnes odhalí až uživatel.

### D7. Ladicí `console.log` v produkci
30 výskytů v `.gs` (nejvíc `Backup.gs` 8, `Purge.gs` 3) a 21 ve frontendu, včetně
`Admin_js.html:118` (vypisuje **kompletní seznam uživatelů** do konzole prohlížeče) a
`App_js.html` (`payload counts`, `Heartbeat: Auto-sync docházky…`).
U `Admin_js.html:118` jde i o zbytečný únik osobních dat do konzole.

---

## Doporučené pořadí prací

| Pořadí | Úkol | Přínos | Riziko | Odhad |
|--------|------|--------|--------|-------|
| 1 | Opravit `DB.clearCache` (A3) | odstraní skrytou chybu | nízké | 15 min |
| 2 | Uvolnit zámek před kalendářní synchronizací (A4) | odstraní hlavní příčinu „Zápis právě probíhá" | střední | 2 h |
| 3 | Smazat mrtvý kód C1–C4 | −560 ř., menší payload | nízké | 1 h |
| 4 | Sloučit startovní requesty 2+4+6 (A1) | −3 requesty, −2× čtení ATTENDANCE | střední | 3 h |
| 5 | `CacheService` pro číselníky (A2) | −50 % čtení listů napříč aplikací | střední | 3 h |
| 6 | Dávkový endpoint pro rezervace stolů (A6) | 20 requestů → 1 | nízké | 2 h |
| 7 | Zrušit dvojitý refresh po uložení v adminu (A7) | −4 requesty na každou editaci | nízké | 1 h |
| 8 | Sjednotit heartbeaty (A8) | −50 % zátěže na pozadí | nízké | 1 h |
| 9 | Blokové zápisy místo `setValue` ve smyčce (A5) | rychlejší notifikace a schvalování | nízké | 2 h |
| 10 | Neposílat Admin_js neadminům (A10) | −240 KB pro většinu uživatelů | nízké | 1 h |
| 11 | Úklid duplicit B1–B6 | čitelnost | nízké | 3 h |
| 12 | Rozdělení `Code.gs` (D1) | udržovatelnost | střední | 4 h |

Body 1–3 jsou bezpečné a nezávislé — dají se udělat jako první bez dopadu na chování.
Body 4, 5 a 12 by měly jít každý jako samostatný commit s ověřením přes `startupPerf` logy
(instrumentace v `Code.gs:219–243` už měří přesně to, co tyto změny ovlivňují — porovnání před/po je tedy k dispozici).

---

## Provedeno (dávka 1)

| Bod | Co se změnilo | Soubor |
|-----|---------------|--------|
| A3 | `DB.clearCache(sheetName)` maže podle přípony klíče `<ssId>_<sheetName>`, takže invalidace konečně funguje. Volací místa zůstala beze změny. | `Database.gs:35–50` |
| A4 | `saveAttendanceEntries`, `processVacationDecisions` a `clearAttendanceEntries` uvolňují zámek přes `releaseLockOnce()` ještě před synchronizací kalendáře. Zápis do sheetu zůstává pod zámkem, Calendar API už ne. V `processVacationDecisions` předchází uvolnění `SpreadsheetApp.flush()`, aby další exekuce nečetla nepropsané zápisy. | `Code.gs` |
| C1 | Smazány `approveVacationEntries`, `rejectVacationEntries`, `clearAttendanceEntry`, `RESET_APP_FOR_WIZARD`. | `Code.gs` |
| C2 | Smazány `debugPrivacyStatusMapping`, `debugAttendanceSlotCollisions` (Code.gs) a `debugCalendarSync`, `rebuildPlannerCalendarSync` (CalendarSyncDebug.gs). `DebugUtils.gs` zůstal v repozitáři, ale je v `.claspignore` — do produkce se už nenasazuje. | `Code.gs`, `CalendarSyncDebug.gs`, `.claspignore` |
| C3 | Smazán nepoužívaný `Admin_html.html`. | — |
| C4 | Smazány zastaralé `version.json` a `changelog.json` (a jejich řádky z `.claspignore`). | — |

Celkem −1 027 řádků, +44 řádků. Ověřeno: syntaktická kontrola všech `.gs` přes `node --check` prošla,
křížová kontrola nenašla žádnou visící referenci na odstraněné funkce.

### Dodatek: prefetch smyčka (nalezeno při testování v2.17.0)

`startBackgroundPrefetch()` volala `updateDailyStats()` uvnitř smyčky přes 13 měsíců, takže každý běh
posílal 13 identických `getDailyStats` requestů na dnešní datum — dvanáct z nich se zahodilo.
Volání je nově až za smyčkou, jednou (`App_js.html:328–360`). Snížení 13 requestů → 1 při každém
načtení kalendáře i při každém pětiminutovém heartbeatu.

---

## Provedeno (dávka 2)

| Bod | Co se změnilo | Soubor |
|-----|---------------|--------|
| Prefetch | Nový endpoint `getCalendarRange(yearMonths, mapId)` vrátí docházku i rezervace pro celý rozsah měsíců jedním voláním — ATTENDANCE, USERS a číselníky se čtou jednou místo jednou za každý měsíc. Okno přednačítání zúženo z 13 měsíců (−1 až +12) na 5 (−1 až +3) přes konstanty `PREFETCH_MONTHS_BACK` / `PREFETCH_MONTHS_AHEAD`. Přednačítají se jen měsíce, které ještě nejsou v `_attendanceCache`, takže opakovaný běh neposílá nic. Vzdálenější měsíc se dotáhne při přepnutí přes původní `_fetchMonthDataCached`. | `Code.gs`, `Admin.gs`, `App_js.html` |
| A7 | `saveGeneric` po úspěšném uložení jen doplní skutečné ID do lokální kolekce místo `refreshAllData()` (4 requesty). Ověřeno, že všech šest metod za `saveGeneric` dělá pouze kontrolu práv + `updateEntity`, tedy nemění jiné kolekce. Pro neznámou kolekci (uživatelé) zůstává plný refresh. | `Admin_js.html` |
| A8 | Tři pětiminutové časovače nahradil jeden ve `startHeartbeat()`. `initStatsAndHeartbeat` už nezakládá vlastní intervaly — volá se z `loadAttendance`, takže při každé synchronizaci vyráběla nové časovače a navíc pokaždé poslala okamžitý `updateUserActivity` i `getDailyStats`. Odstraněny nepoužité `heartbeatTimer` a `statsUpdateTimer`. | `App_js.html` |
| A6 | Nový `saveMapReservations(list)` — hromadná rezervace posílá jeden request místo jednoho na každý den. Mapa, statusy a docházka se v rámci dávky čtou jednou. | `Admin.gs`, `App_js.html` |

### Dopad na počty requestů

| Situace | Před | Po |
|---------|------|-----|
| Načtení aplikace | ~33 | **8** |
| Každých 5 minut (na kartu) | ~16 | **2** |
| Uložení položky v administraci | 5 | **1** |
| Hromadná rezervace stolu na 20 dnů | 20 | **1** |

### Otevřené zjištění: pětiminutová synchronizace nic nestahuje

`startHeartbeat` volá `loadAttendance()`, ta ale bere data z `_attendanceCache`. Pokud se v mezičase
nic lokálně neuložilo (a cache se tedy neinvalidovala), **žádný dotaz na server neodejde a kalendář
zůstane na datech z načtení stránky**. Změny ostatních uživatelů se tak bez ručního reloadu neobjeví —
navzdory logu „Heartbeat: Auto-sync docházky...". Tohle není důsledek dávky 2, chovalo se to tak i předtím.

Oprava by znamenala před obnovou zneplatnit cache aktuálního měsíce, tedy +1 request za 5 minut na kartu.
Je to rozhodnutí mezi aktuálností dat a zátěží — čeká na zadání.

---

## Provedeno (dávka 3)

| Bod | Co se změnilo | Soubor |
|-----|---------------|--------|
| 3a | `updateUserActivity` vrací `APP_VERSION`. Klient ji v heartbeatu porovná s verzí zapečenou v načteném HTML (`#app-version-display`) a při neshodě odkryje v patičce odkaz „Je k dispozici nová verze – obnovit". Nula requestů navíc. Řeší provozní problém, že prohlížeč drží jednou stažený skript i několik dní. | `Code.gs`, `index.html`, `App_js.html` |
| A2 | `DB.getTable` čte a plní `CacheService.getScriptCache()` pro jedenáct stabilních číselníků (LOCATIONS, SECTIONS, DEPARTMENTS, GROUPS, POSITIONS, ATTENDANCE_STATUSES, VACATION_CONFIG, SECTION_VIEW_CONFIG, NAMED_DAYS, RBAC_CONFIG, MARKETING_WEEKS). USERS ani transakční listy se nesdílejí — USERS přepisuje heartbeat každých 5 minut a ATTENDANCE se do limitu 100 kB na klíč nevejde. Platnost 120 s jako pojistka pro případ zapomenuté invalidace; `clearCache` maže i sdílenou vrstvu; `Admin.updateEntity` invalidaci nově volá (zapisuje mimo `DB.insertRow`). | `Database.gs`, `Admin.gs` |
| A1 | `getInitialViewData(year, month, mapId, statsDate)` — tenký obal, který při prvním načtení vrátí docházku měsíce, rezervace, bilance dovolené i denní statistiku najednou. Protože `DB.getTable` cachuje v rámci exekuce, přečte se ATTENDANCE jednou místo třikrát a nikde se neduplikuje logika. Klient si odpověď rozebere do `_attendanceCache` a `_initialExtras`, takže `getVacationBalances` ani `getDailyStats` při startu neodejdou. | `Code.gs`, `App_js.html` |
| Heartbeat | Jeden časovač tiká dál po 5 minutách (kvůli `last_active`, online stav má práh 10 minut), ale **čerstvá data se stahují každý třetí tik, tedy po 15 minutách** — před obnovou se zneplatní cache aktuálního měsíce. Do té doby kalendář jen překresloval už načtená data a změny kolegů se neobjevily. | `App_js.html` |

### Dopad na počty requestů

| Situace | Původně | Po dávce 2 | Po dávce 3 |
|---------|---------|------------|------------|
| Načtení aplikace | ~33 | 8 | **5** |
| Každých 5 minut (na kartu) | ~16 | 2 | **2** (každý 3. tik 4) |

Startovní pětice: `getPlannerData`, `getInitialViewData`, `getCalendarRange`, `updateUserActivity`, `getNotifications`.

Ke snížení počtu requestů se navíc přidává úspora čtení listů — číselníky se díky sdílené mezipaměti
nečtou v každém requestu znovu, takže i zbylých pět volání je výrazně levnějších.

**Zbývá z tabulky výše:** 9 (blokové zápisy místo `setValue` ve smyčce), 10 (Admin_js jen adminům),
11 (duplicity B1–B6), 12 (rozdělení `Code.gs`) — samý úklid, bez dopadu na výkon.
