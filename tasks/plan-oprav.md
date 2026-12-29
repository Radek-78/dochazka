# Plán oprav po auditu (základ v2.19.1, 28.09.2026)

Zdroj: audit (gas-auditor) → ověření nálezů (gas-auditor) + mapa volání klient→server (Explore) → plán (Plan).

## Hlavní principy
1. `access_admin` přestane být obchodním oprávněním. Uživatelské akce (profil, kalendář, rezervace, docházka) dostanou vlastní kontroly mimo bránu `Admin.updateEntity`. Teprve potom přepnout v RBAC `access_admin` pro USER na `false`.
2. `Admin.updateEntity` rozdělit na zápis bez kontroly `Admin._writeEntity` a na `updateEntity` = `hasAdminAccess` + `_writeEntity`.
3. V `Auth` přibudou `isSystemAdmin_()`, `requirePermission_(key)` a `requireOwnerContext_()`. Kontrola aktivního uživatele bude jednou přímo v `getCurrentUser`.
4. Trigger handlery a ručně spouštěné funkce se nepřejmenují. Dostanou kontrolu `requireOwnerContext_()` uvnitř.
5. Koncové `_` dostane jen 6 helperů, které mají vedlejší efekt nebo můžou vynést data.

## Etapa 0 – ověřit a rozhodnout (bez kódu)
| ID | Co |
|---|---|
| V1 | List RBAC_CONFIG: hodnoty `access_admin`, `manage_*`, `settings`, `edit_attendance_scope`, `approve_vacation_scope`, `edit_profile_*`, `create_planner_group` po rolích |
| V2 | Script Properties: `PROP_INITIALIZED === 'true'` a ID všech 3 DB |
| V3 | USERS: admini a jejich `auth_status`, `active`, `date_end` (po S1 si nikdo nesmí zamknout přístup) |
| V4 | Vlastník triggerů |
| V5 | Kde leží MAP_RESERVATIONS (CORE, nebo i TRANSACTION?) |
| V6 | Vkládá se aplikace přes iframe (Sites)? |
| V7 | Složky na Drive: `ZĂˇlohy DochĂˇzky` vs `Zálohy Docházky`, `Exporty Docházky` |
| V8 | Testovací účty USER, LEADER, ADMIN, SUPERADMIN ve stejném úseku a 1 účet v cizím úseku |

Útočný test pro každou etapu: DevTools → kontext iframe `userHtmlFrame` →
`google.script.run.withSuccessHandler(console.log).withFailureHandler(console.error).NAZEV(args)`.
Pod T-USER musí volání skončit chybou.

### Rozhodnutí
| ID | Otázka | Doporučení |
|---|---|---|
| D1 | Přepnout `access_admin` USER=false hned? | Ne, až po 2.21.0. Při podezření na zneužití hned (rozbije rezervace, profil a kalendář). |
| D2 | Kdo smí upravovat docházku kolegů | `edit_attendance_scope` + stávající pravidlo org-vedoucích |
| D3 | Schvalovaný status (dovolená) zadaný za kolegu | Povolit jen tomu, kdo smí schválit (`_canApproveVacationForTarget`), jinak chyba |
| D4 | `updatePosition` a lokality | Jen ADMIN/SUPERADMIN (pozice nese `org_role`) |
| D5 | Pole `sync_*` ve self-service profilu | Ignorovat |
| D6 | Koncové `_` u všech helperů, nebo jen u 6? | Jen 6 |
| D7 | Mrtvé `addDepartment`, `addSection`, `getPrivacySettings`, `isAdmin` | Smazat |
| D8 | Retence | Denní zálohy 7 dní, purge zálohy 30 dní, exporty 30 dní, přečtené notifikace 90 dní, AUDIT_LOG 12 měsíců (ověřit u DPO) |
| D9 | E-mail z purge | `MailApp` + scope `script.send_mail` (nutná reautorizace) |
| D10 | `ALLOWALL` | Podle V6, jinak default |
| D11 | Neaktivní uživatel v `getPlannerData` | Vrátit `USER_REJECTED` (beze změny klienta) |

## Postup nasazení (platí pro každou verzi)
Doplňuje CLAUDE.md §12. Claude dělá kroky 1–3 a 5, ostatní dělá uživatel.

1. **Stav triggerů před nasazením.** Editor → Spouštěče (vidí jen triggery přihlášeného účtu), nebo Administrace → stav triggerů. Očekávané triggery:
   | Handler | Plán |
   |---|---|
   | `runDailyFullBackup` | denně 2:00–3:00 |
   | `runAttendanceSafetySnapshot` | každých 12 h |
   | `runScheduledPurgeAnalysis` | 1. den v měsíci 1:00 |

   Zapsat počet a vlastníka. Více kusů stejného handleru znamená duplicitu.
2. **Záloha tabulek.** Vlastník spustí v editoru `runDailyFullBackup` a ověří, že ve složce `Zálohy Docházky` (do 2.22.0 v poškozené `ZĂˇlohy DochĂˇzky`) vznikly 3 nové kopie CORE, TRANSACTION a SYSTEM s časem teď. U 2.21.0 navíc vyfotit list `RBAC_CONFIG`, u 2.22.0 list `PURGE_LOG` a obsah složek záloh a exportů.
3. **Kód:** Version.gs, 0_VERZE.gs, patička, commit, push, `clasp push` (HEAD).
4. **Test deployment.** Nasadit → Otestovat nasazení → URL `/dev`, která běží na HEAD.
   - Pozor: `/dev` pracuje se **stejnými produkčními tabulkami**. Zapisovat jen testovacími účty a testovacími daty. Destruktivní testy (purge) dělat jen na kopii DB.
   - `/dev` otevře jen účet s editačním přístupem ke skriptu. Útočné testy pod T-USER jsou tedy možné až na produkční implementaci, nebo po dočasném přidání T-USER jako editora.
   - Projít ověřovací scénáře dané verze.
5. **Kontrola:** `clasp versions`, `clasp deployments` (pouze čtení).
6. **Produkce:** Implementovat → Spravovat implementace → upravit → Nová verze (název = číslo z 0_VERZE.gs). Hned poté pod T-USER zopakovat útočné testy a smoke test (načtení, uložení dne, rezervace, notifikace).
7. **Po nasazení:** stav triggerů znovu (bod 1) a druhý den ráno Executions: noční záloha a snapshot bez chyby.

**Návrat zpět (rollback):**
- **Okamžitě:** Spravovat implementace → upravit → vybrat předchozí verzi. Bez kódu, projeví se hned.
- **Kód:** `git revert <commit>` + `clasp push`, aby HEAD nezůstal na vadné verzi (další nasazení by ji jinak vrátilo).
- **Data:** kód data nevrací. Ruční kroky mimo kód (přepnutí RBAC, přejmenování složek, smazané řádky) je třeba vrátit ručně, případně obnovit ze zálohy z bodu 2 (u dané verze uvedeno).
- **Triggery:** plán nemění názvy handlerů, takže po rollbacku triggery dál fungují. Kdyby chyběly, spustit jako vlastník `setupBackupTriggers` (zakládá všechny 3).

## 2.20.0 – Uzavření nechráněných endpointů (M)
> **Stav:** nasazeno do HEAD 15.10.2026 (commit f22b08b). `Auth.requireOwnerContext_` spoléhá na to, že web app vrací e-mail návštěvníka → `webapp.access` v appsscript.json musí zůstat `DOMAIN` (při `ANYONE` by ochrana triggerů nefungovala).

- **S1** `Auth.getCurrentUser` (Auth.gs:11-18) vrací `null` pro PENDING/REJECTED a pro `!_isUserActiveNow`. `getPlannerData` (Code.gs:271) kontroluje aktivitu. Přibudou `Auth.isSystemAdmin_` a `requireOwnerContext_` (aktivní e-mail je prázdný nebo shodný s efektivním, jinak musí jít o sys. admina).
  - **Podmínka:** nová registrace vzniká s `auth_status: PENDING` **a** `active: "false"` (Code.gs:458). Kontrolu `_isUserActiveNow` v `getPlannerData` proto umístit **až za** větve `USER_PENDING` / `USER_REJECTED` (Code.gs:265-271). Jinak čekající uživatel dostane obrazovku „zamítnuto“.
- **R1 – ověřit registraci a čekací obrazovku.** Registrace (`getPlannerData` + `registerUser`) si uživatele hledá sama a `Auth.getCurrentUser` nepoužívá, takže S1 by ji rozbít neměla. Musí se to ale projít:
  1. Nový účet mimo USERS otevře aplikaci → registrační formulář s nabídkou oddělení.
  2. Odešle registraci → čekací obrazovka s e-mailem, v USERS nový řádek `PENDING` / `active=false`, admin dostane notifikaci.
  3. Obnovení stránky → znovu **čekací** obrazovka (ne „zamítnuto“, ne chyba).
  4. Admin schválí → uživatel po obnovení vidí aplikaci (`APPROVED` / `active=true`).
  5. Jiný účet admin zamítne → obrazovka „zamítnuto“.
  6. Schválenému účtu nastavit `active=false` → obrazovka „zamítnuto“ (D11). Z konzole `getMonthAttendance` → „Neautorizováno“.
  7. Registrace se jménem `<b>x</b>` projde v 2.20.0, od 2.20.1 bude odmítnuta (X5).
- **S6** Guardy:
  - `runInitialization` (Code.gs:197) a `wizardSaveAndComplete` (Admin.gs:1060): kontrola `PROP_INITIALIZED`
  - `include` (Code.gs:173): whitelist 5 šablon
  - `markNotificationRead` (Code.gs:581): kontrola vlastníka
  - `getRbacConfig`, `getSectionViewConfig`, `getMapReservationsForMonth`: přihlášený uživatel
  - `saveVacationConfig`, `saveNamedDay`: `hasAdminAccess` + `DB.clearCache`
- **S7** `Auth.requireOwnerContext_()` na začátek funkcí `runDailyFullBackup`, `runAttendanceSafetySnapshot`, `setupBackupTriggers`, `runDatabaseHeaderRepair` (Backup.gs:224-227), `runScheduledPurgeAnalysis` (Purge.gs:414), `repairDatabaseHeaders` (Admin.gs:1308) a `vytvorDochazkovySpreadsheet` (DochazkaBuilder.gs:47). Názvy zůstanou.
- **S8** Koncové `_` u `_auditLog`, `_buildAttendanceLogEntries` (kritické), `_createVacationNotification`, `_createUserNotification`, `_markRegNotifsRead`, `_markVacationNotifsProcessed`. Upravit i `typeof _auditLog` v Backup.gs:70,98. `CalendarSync._auditLog` nechat.
- **S9** Smazat mrtvé globální wrappery (D7).
- **S12** Plánovač:
  - členství kontrolovat proti `existing.group_id`
  - `user_id`, `group_id` a `event_id` brát z `existing` (merge)
  - `createPlannerGroup`: kontrolu ADMIN provést před `_getOrCreateGroupCalendar`, `canCreate` přes `_resolveOrgRole`

- **Nasazení 2.20.0**
  - Záloha: standardní.
  - Ověřit: R1, útočné testy S6/S8/S12 a noční záloha (S7 přidává kontrolu do trigger handlerů).
  - Rollback: předchozí verze implementace. Data se nemění.
  - Triggery: názvy beze změny. Druhý den ráno zkontrolovat Executions. Když trigger padá na „Nedostatečná oprávnění“, `requireOwnerContext_` se v triggeru chová jinak, než se čekalo → rollback.

## 2.20.1 – XSS (M)
- **X1** Robustní `escapeHtml` (App_js.html:5089) podle Admin_js.html:5 a sjednocení duplicity.
- **X2** Escapovat jména, e-maily, `groupName` a `posName`: App_js.html:4401, 4439-4442; Admin_js.html:806, 2347, 3358; index.html:1269-1272, 1311, 1315.
- **X3** Barvu v App_js.html:5225/5233 validovat regexem.
- **X4** Server: validace barvy (Code.gs:1998, 2018).
- **X5** `registerUser` (Code.gs:454): odmítnout `<>"'` a jména delší než 60 znaků.

- **Nasazení 2.20.1**
  - Záloha: standardní.
  - Ověřit: XSS scénáře a vizuální kontrola kalendáře, správy uživatelů, logu a mapy (ikony a badge musí zůstat vykreslené).
  - Rollback: předchozí verze. Data se nemění.
  - Triggery: beze změny.

## 2.21.0 – Self-service oddělená od admin brány (L)
- **S2** Rozdělení na `updateEntity` / `_writeEntity` (Admin.gs:256).
- **S3** `updateUser`: vlastní profil přes whitelist polí podle `edit_profile_*`. Admin cesta: `manage_users` + scope + hierarchie + validace `system_role` a `auth_status`.
- **S4** CalendarSync.gs:53, 93, 139, 174, 220, 260 → `_writeEntity`. Týmová synchronizace: kontrola `_resolveOrgRole` nebo sys. admin.
- **S5** Rezervace stolů: ve wrapperech `LockService` + kontrola cíle (vlastní, nebo `_canEditTargetAttendance_`). Uvnitř `_writeEntity`.
- **S10** `_canEditTargetAttendance_` (`edit_attendance_scope` + org-vedoucí):
  - použít v `saveAttendanceEntries` (Code.gs:1105) i v `clearAttendanceEntries` (1575)
  - dovolená za kolegu podle D3 (Code.gs:1016)
  - desk-sync jen pro přijaté položky (1201-1238)
  - **Nejvyšší riziko regrese:** závisí na V1.
- **S11** `canApproveVacation` (Auth.gs:151) bez `hasAdminAccess`.
- **Po nasazení:** v RBAC nastavit `access_admin` pro USER na `false`.

- **Nasazení 2.21.0**
  - Záloha: standardní + fotka listu `RBAC_CONFIG`.
  - Ověřit: profil, kalendář, rezervace a docházka pod T-USER a T-LEADER **před** přepnutím RBAC i po něm.
  - Pořadí:
    1. nová verze implementace
    2. smoke test
    3. přepnutí `access_admin` pro USER na `false`
    4. znovu smoke test pod T-USER
  - Rollback kódu: předchozí verze implementace. **Nejdřív ale vrátit `access_admin` pro USER na `true`**, jinak USER ve staré verzi přijdou o rezervace, profil a kalendář (staré cesty vedou přes admin bránu).
  - Triggery: beze změny.

## 2.21.1 – Jemná RBAC oprávnění (M)
> **Rozhodnutí 15.10.2026:** LEADER má v RBAC `access_admin` = TRUE a zůstane. Citlivé admin funkce (GDPR purge, statusy, nastavení dovolených a soukromí, `getAllUsers`, triggery, `cleanupOrphanedCalendars`) omezit v 2.21.1 jen na ADMIN a SUPERADMIN (`Auth.isSystemAdmin_`).
> **Otevřené z review 2.21.0:** úprava vlastního řádku v admin modalu tiše zahodí nepovolená pole; vedoucí podle pozice se systémovou rolí USER nemůže schvalovat ani zadat dovolenou podřízeným (ověřit v datech); ADMIN si přes edit_profile_org/email může přepsat vlastní úsek a e-mail (rozhodnutí o RBAC).

- **S13** `Auth.requirePermission_(key)`.
- **S14** Wrappery používají `requirePermission_` místo `hasAdminAccess`:
  - `manage_users`: uživatelé a registrace
  - `manage_org` (+ sys. admin u pozic a lokalit)
  - `manage_maps`
  - `manage_statuses`
  - `settings`: privacy a dovolené
  - `manage_namedays`
  - `manage_gdpr`: purge a triggery
  - SUPERADMIN: RBAC a activity log
- **S15** Výchozí `access_admin` USER=false (Admin_js.html:2731).

- **Nasazení 2.21.1**
  - Záloha: standardní + fotka `RBAC_CONFIG`.
  - Ověřit: každá záložka administrace pod T-LEADER, T-ADMIN a SUPERADMIN, v každé jedno uložení.
  - Rollback: předchozí verze. Data se nemění.
  - Triggery: po nasazení počkat na nejbližší snapshot (každých 12 h). `runScheduledPurgeAnalysis` volá `Purge.analyze` → `requirePermission_('manage_gdpr')`, takže vlastník musí být v USERS s odpovídající rolí (V3/V4), jinak analýza 1. dne v měsíci selže. Vyzkoušet ručně `runScheduledPurgeAnalysis` z editoru.

## 2.22.0 – Data, purge, zálohy (M, GDPR)
- **C1** Pending purge: do Properties ukládat jen metadata. `execute` výběr záznamů přepočítá (`_selectRecords_`).
- **C2** Purge pod script lockem, `deleteRows` po blocích odspodu.
- **C3** `MailApp` + `script.send_mail` → **vlastník musí skript znovu autorizovat**.
- **C4** Backup.gs:25,29: opravit název složky. Retence podle prefixu: `[BACKUP` 7 dní, `[PURGE_BACKUP` 30 dní, exporty 30 dní. Starou složku ručně.
- **C5** Snapshot: nejdřív `setValues`, pak smazat přebývající řádky.
- **C6** DriveApp v try/catch s `console.error` a auditem. Když selže purge záloha, mazání se zastaví.
- **C7** Triggery spravuje jen jejich vlastník (`PROP_TRIGGER_OWNER`).
- **C8** Zámky a mazání po blocích v plánovači.

- **Nasazení 2.22.0**
  - Záloha: standardní + fotka `PURGE_LOG`, výpis složek záloh a exportů.
  - Purge testovat **jen na kopii DB**, ne přes `/dev`.
  - Po `clasp push` musí **vlastník otevřít editor, spustit libovolnou funkci a potvrdit nový scope `script.send_mail`**, jinak selžou všechny triggery vlastníka.
  - Ověřit: nová záloha ve správné složce, retence nesmaže purge zálohu mladší 30 dní, snapshot má po běhu stejný počet řádků.
  - Rollback: předchozí verze implementace (nový scope nevadí). Smazané soubory záloh a exportů jdou do koše Drive na 30 dní, lze je obnovit. Starou složku s poškozeným názvem ručně neodstraňovat dřív než za 7 dní po nasazení.
  - Triggery: po nasazení zkontrolovat, že jsou 3 a vlastní je `PROP_TRIGGER_OWNER` (C7). Kdyby chyběly, vlastník spustí `setupBackupTriggers`.

## 2.22.1 – Kalendář (S)
- **K1** Filtr `ev.start.date === date` a stránkování (CalendarSync.gs:509, 549).
- **K2** Chyby při plnění kalendáře nevracet jako `success:true`.
- **K3** `enableTeamSync`: když zápis selže, kalendář smazat.

- **Nasazení 2.22.1**
  - Záloha: standardní.
  - Ověřit na testovacím účtu se zapnutou osobní synchronizací: HO po–út, změna po → událost v út zůstane. Zapnutí týmové synchronizace vedoucím.
  - Rollback: předchozí verze. Kalendářové události, které mezitím vzniknou nebo zaniknou, opraví `rebuildPersonalCalendarSync` (tlačítko v profilu).
  - Triggery: beze změny.

## 2.23.0 – Výkon (M)
- **E1** `_writeEntity` zapisuje jedním `setValues`.
- **E2** `processVacationDecisions` dávkově.
- **E3** Notifikace: zapisovat celý sloupec `read`.
- **E4** `saveAttendanceEntries`: update a delete po blocích.
- **E5** Zámek uvolnit před desk-sync. `clearUserReservationsBatch`. Audit jedním zápisem.
- **E6** Heartbeat přes `CacheService.getScriptCache` (10 min).
- **E7** Retence NOTIFICATIONS a AUDIT_LOG.
- **E8** Odstranit zbytečné `flush`.

- **Nasazení 2.23.0**
  - Záloha: standardní. Kvůli E7 (retence NOTIFICATIONS a AUDIT_LOG) navíc ručně zkopírovat SYSTEM DB, protože mazání je nevratné.
  - Ověřit:
    - časy z Executions před nasazením a po něm (uložení 20 dnů, schválení 10 žádostí)
    - data v listech
    - dva prohlížeče současně ukládají docházku bez chyby „Zápis právě probíhá“
  - Rollback: předchozí verze. Smazané notifikace a audit obnovit z kopie SYSTEM.
  - Triggery: retence běží v noční údržbě po `runDailyFullBackup`. Druhý den zkontrolovat Executions.

## 2.23.1 – Drobnosti (S)
- **F1** Odebrat advanced service Drive v2.
- **F2** `ALLOWALL` (D10).
- **F3** `"GMT+1"` → `Session.getScriptTimeZone()`.
- **F4** Database.gs:168 `??`.
- **F5** `console.error` a prázdné `catch`.
- **F6** Přesunout špatně umístěné JSDoc.

- **Nasazení 2.23.1**
  - Záloha: standardní.
  - F1 mění manifest (odebrání Drive v2) → po `clasp push` spustit libovolnou funkci v editoru a ověřit, že autorizace nechce nic nového.
  - F2 (`ALLOWALL`) ověřit v místě, kam se aplikace vkládá (V6).
  - Rollback: předchozí verze.
  - Triggery: beze změny. F3 posune časy v názvech záloh o hodinu v létě, retence podle stáří souborů tím není dotčena.

## Mimo scope
- Tabulátory, `var`→`const`, plošné JSDoc: ne (chirurgické změny). Případně samostatný formátovací commit.
- Governance: service account, náhradník vlastníka.
- SARA / DPO: zdravotní údaje.
- Posouzení Web App vs AppSheet (business-kritičnost).
