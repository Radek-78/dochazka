# Přehled serverových volání

Referenční seznam pro čtení logu Spuštění v Apps Scriptu. Stav k verzi 2.19.1.
Vedle každé funkce je, co ji spouští — podle toho se v logu pozná očekávaný provoz od podezřelého.

---

## Co se děje samo, bez zásahu uživatele

### Načtení aplikace (jedna karta, jeden průchod)

| Pořadí | Funkce | Spouští |
|--------|--------|---------|
| 1 | `doGet` | Otevření URL — sestaví HTML včetně vloženého JS a CSS |
| 2 | `getPlannerData` | `loadData()` — uživatel, org. struktura, číselníky, plánovač |
| 3 | `updateUserActivity` | `startHeartbeat()` — jednorázově po startu, označí uživatele jako aktivního |
| 4 | `getInitialViewData` | `loadAttendance()` — docházka měsíce + rezervace + konta dovolené + denní statistika v jednom volání |
| 5 | `getNotifications` | Po skrytí splash obrazovky |
| 6 | `getCalendarRange` | `startBackgroundPrefetch()` — přednačtení okolních měsíců (−1 až +3) jedním voláním |
| 7 | `getDailyStats` | Překreslení statistik po dokončení přednačtení |

**Celkem 7 záznamů na jedno načtení.** Nic dalšího se bez akce uživatele objevit nemá.

### Na pozadí, běžící karta

| Interval | Funkce | Poznámka |
|----------|--------|----------|
| každých 5 min | `updateUserActivity` | Zapisuje `last_active`; vrací i `APP_VERSION` pro upozornění na novou verzi |
| každých 5 min | `getDailyStats` | Obnova statistik v topbaru |
| každých 15 min | `getMonthAttendance` + `getMapReservationsForMonth` | Každý třetí tik — zneplatní se cache aktuálního měsíce a stáhnou se čerstvá data |

**Běžná karta tedy pošle 2 volání za 5 minut, každé třetí kolo 4.**

### Časové spouštěče (nezávislé na uživatelích)

| Funkce | Kdy |
|--------|-----|
| `runDailyFullBackup` | denně |
| `runAttendanceSafetySnapshot` | po 12 hodinách |
| `runScheduledPurgeAnalysis` | 1. dne v měsíci v 01:00 |

---

## Akce uživatele v kalendáři

| Funkce | Spouští |
|--------|---------|
| `saveAttendanceEntries` | Uložení docházky (dávkově, po vyprázdnění fronty) |
| `clearAttendanceEntries` | Smazání docházky (dávkově) |
| `getMonthAttendance` + `getMapReservationsForMonth` | Přepnutí na měsíc mimo přednačtené okno |
| `getCalendarRange` | Posun okna přednačítání po přepnutí měsíce |
| `getVacationBalances` | Přepnutí roku v pohledu Dovolené |
| `getDailyStats` | Změna data ve statistikách |
| `saveMapReservations` | Hromadná rezervace stolu (jedno volání na celou dávku) |
| `saveMapReservation` / `deleteMapReservation` | Rezervace nebo zrušení jednoho dne |
| `processVacationDecisions` | Schválení/zamítnutí dovolené |
| `markNotificationRead` / `markAllNotificationsRead` | Práce s notifikacemi |
| `approveUser` / `rejectUser` | Schválení registrace |
| `savePlannerEvent` / `deletePlannerEvent` | Událost v plánovači |
| `createPlannerGroup` / `deletePlannerGroup` / `getPlannerGroupMembers` | Skupiny plánovače |
| `getSectionViewConfigForSection` | Přepnutí úseku (SUPERADMIN) |
| `getAttendanceLog` / `getFilteredAttendanceLog` / `exportAttendanceLogToSheet` | Log docházky |
| `getUserActivityLog` | Log aktivity v patičce (SUPERADMIN) |
| `getAppVersionInfo` | Otevření changelogu |
| `registerUser` | Registrace nového uživatele |

---

## Administrace

Otevření administrace načte data čtyřmi paralelními voláními:
`getAdminOrgData`, `getAllUsers`, `getAttendanceStatuses`, `getNamedDays`.

Uložení položky = **1 volání** + `getPlannerData` z obnovy hlavní aplikace:

| Oblast | Funkce |
|--------|--------|
| Lokality | `addLocation`, `updateLocation`, `deleteLocation` |
| Org. struktura | `updateSection`, `updateDepartment`, `updateGroup`, `updatePosition` |
| Uživatelé | `updateUser`, `deleteUser`, `toggleCalendarSync` |
| Statusy | `updateAttendanceStatus`, `deleteAttendanceStatus` |
| Nastavení | `saveVacationConfig`, `saveRbacConfig`, `savePrivacySettings`, `saveSectionViewConfig`, `saveNamedDay`, `updateMarketingWeeks` |
| Mapy kanceláře | `getOfficeMaps`, `saveOfficeMap`, `deleteOfficeMap`, `getMapReservationsForMonth` |
| GDPR purge | `adminRunPurgeAnalysis`, `adminGetPendingPurge`, `adminExecutePurge`, `adminCancelPurge`, `adminGetPurgeLog`, `adminGetAutoPurgeSetting`, `adminSetAutoPurgeSetting` |
| Systém | `adminGetTriggersStatus`, `adminSetupSystemTriggers`, `cleanupOrphanedCalendars`, `rebuildPersonalCalendarSync` |

---

## Jednorázové / instalační

`runInitialization`, `wizardSaveAndComplete` — průvodce prvním spuštěním.
`setupBackupTriggers`, `repairDatabaseHeaders` — spouští se ručně z editoru.

---

## Jak poznat starou kartu v logu

Karta, která běží na kódu **starším než 2.19.0**, dělá tohle:

> **1× `updateUserActivity` + 10 až 15× `getDailyStats` ve stejné vteřině**

Starý `startBackgroundPrefetch` volal obnovu statistik v každé ze 13 iterací a starý
`initStatsAndHeartbeat` posílal okamžitý heartbeat při každé synchronizaci. Aktuální kód
tuhle kombinaci nevyšle nikdy — po startu jde `getDailyStats` jednou, samostatně.

Takový shluk tedy neznamená chybu v nasazené verzi, ale kartu, která se od nasazení
neobnovila. Zmizí, jakmile její majitel stránku načte znovu — k čemuž ho od 2.19.0
vyzve odkaz v patičce.

---

## Jak si log přefiltrovat

V Apps Scriptu → Spuštění → **Přidejte filtr** → Funkce → název funkce.
Užitečné filtry:

- `getCalendarRange` — objevuje se jen v kódu od 2.19.0; jeho přítomnost potvrzuje, že nasazení dorazilo
- `getDailyStats` — shluky odhalí staré karty
- `saveAttendanceEntries` — kontrola, že ukládání běží dávkově, ne po jednom záznamu

`clasp logs` z příkazové řádky **nefunguje** — vyžaduje propojený projekt Google Cloud,
který tenhle skript nemá. Log je dostupný jen přes webové rozhraní Apps Scriptu.
