# Plán: méně zbytečných požadavků na server (základ v2.19.1, 15.10.2026)

Postup: analýza klienta (Explore) + analýza serveru (gas-auditor) → plán (Plan). Obecný postup nasazení je v `plan-oprav.md`.

## Zjištění, která mění priority
- `renderPlanner()` → `loadAttendance()` → `updateDailyStats()` → `getDailyStats` (App_js.html:4161, 449, 572). **Každé překreslení = 1 request + 1 celé čtení ATTENDANCE.**
- **Ztráta dat (potvrzeno čtením kódu 15.10.2026, zbývá test B6 + kontrola AUDIT_LOG):** klient nefiltruje frontu mazání (App_js.html:3586) a server maže každý řádek, jehož klíč odpovídá (Code.gs:1598-1604). Týká se proto **každého** dne zadaného hromadně jako celý den, ne jen dnů s dřívějšími půldny. hromadný režim ALL_DAY řadí smazání AM/PM (App_js.html:1508-1509). `stopBatchMode` pošle nejdřív uložení, potom mazání. `clearAttendanceEntries` u AM maže preventivně i ALL_DAY (Code.gs:1586), takže smaže právě uložený celý den. Totéž hrozí v modalu (1913-1914).
- `_fetchMonthDataCached` nechává v cache zamítnutý Promise, takže se měsíc nenačte až do zásahu heartbeatu.
- Při rušení `flush` nechat jeden těsně před `releaseLockOnce()`.

## Měření (M0 a po každém releasu)
Měří se přes DevTools Network (iframe `userHtmlFrame`) a GAS Executions (medián z 5 běhů).

| ID | Scénář |
|---|---|
| B1 | Start |
| B2 | 15 min nečinnosti, tab viditelný |
| B3 | 15 min nečinnosti, tab skrytý |
| B4 | a) šipka o 1 měsíc; b) 4 rychlé kliky |
| B5 | Uložení 1 dne: Dashboard / Dovolené |
| B6 | Hromadný ALL_DAY na 5 dnů s dřívějšími půldny → reload: zůstaly dny uložené? |
| B7 | Admin: otevřít, zavřít, otevřít, uložit |
| B8 | Doby běhu: `getPlannerData`, `getInitialViewData`, `getCalendarRange`, `getDailyStats`, `updateUserActivity`, `saveAttendanceEntries` (1/10 dnů), `clearAttendanceEntries`, `saveMapReservations` |
| B9 | Velikost listů ATT, USERS, MR; počet spuštění za hodinu ve špičce |

## Položky
| ID | Co | Kde | Velikost |
|---|---|---|---|
| P1 | `updateUserActivity` vrací `online: [user_id]` (z USERS, které už má načtené). `updateDailyStats` je čistě lokální a filtruje podle `user_id` + úseku. `dailyStats` zmizí z `getInitialViewData`. | Code.gs:1689, 729; App_js.html:546-597, 3803 | M |
| P2 | Heartbeat se spustí až po úspěšném `getPlannerData`. Ve skrytém tabu se zastaví, po návratu (>2 min) proběhne jeden tik hned. Synchronizace měsíce se řídí časem (15 min), ne počítadlem tiků. | App_js.html:3742, 3813-3841, 3693 | S |
| P3 | `_toPfx`: časovou zónu načíst jen pro hodnoty `Date` a pamatovat si ji pro daný sešit. | Code.gs:37-46 | S |
| P4 | `toggleRowHighlight` jen přepíná CSS třídu. | App_js.html:103-110 | S |
| P5 | Odstranit klientské mazání konfliktních slotů (server je řeší sám) a `deleteMapReservation` při změně statusu (desk-sync na serveru). | App_js.html:1508-1509, 1514, 1867-1868, 1875, 1913-1914, 1933, 2105 | S |
| P6 | `mapBulkReserve` přes `saveMapReservations`. | App_js.html:5985 | S |
| P7 | Měsíc načítat jedním `getCalendarRange([ym])`. Při chybě smazat Promise z cache. | App_js.html:292-297 | S |
| P8 | Zahodit zastaralou odpověď v `loadAttendance` (bug). Debounce 250 ms v `renderPlanner`. | App_js.html:382, 416, 4161 | S |
| P9 | Prefetch ukládá Promise do `_attendanceCache` hned při odeslání. | App_js.html:339-357 | S |
| P10 | Plánovač: událost se aktualizuje lokálně podle odpovědi (u skupin zůstane plný refresh). | Code.gs:1909; App_js.html:5397, 5444 | S |
| P11 | Admin: `getAdminBundle` (4→1), cache 5 min, `refreshApp` až při odchodu z adminu, RBAC z `plannerData`, cache map. | Admin.gs; Admin_js.html:55, 102-108, 1017, 1351, 2224, 2649, 2688, 2780, 3082 | M |
| P12 | Profil bez `getAdminOrgData` u ne-admina, cache pro `getAppVersionInfo`. | index.html:1216, 1710 | S |
| P13 | `last_active` v CacheService, do USERS zapisovat nejvýš 1× za 30 min, bez druhého čtení USERS. **Nahrazuje E6.** P13b (USERS do sdílené cache) jen podle B8. | Code.gs:1689-1717, 2401 | M |
| P14 | Save/clear: bez 2. čtení ATT, `clearUserReservationsBatch` (MR jednou), jeden audit, jeden flush před uvolněním zámku. Desk-sync zůstává pod zámkem. **Rozpracovává E4/E5/E8.** | Code.gs:1188-1244, 1621-1652; Admin.gs:762-813 | M |
| P15 | `getNamedDays` přes `DB.getTable`. Doplnit `clearCache` do `updateMarketingWeeks` a `deleteAttendanceStatus`. `clearCache` jen pro sdílené listy. TRANSACTION otevírat jen v případě potřeby. | Admin.gs:849-903, 98-126, 454-477, 615, 661, 766; Database.gs:97 | S |
| P16 | Dávkové zápisy: `_writeEntity` jedním `setValues` (číst skutečný řádek), `processVacationDecisions` a notifikace přes RangeList, skutečná dávka v `saveMapReservations`. **= E1–E3.** | Admin.gs:319, 1451; Code.gs:1401, 1423, 1522 | M |

**Zamítnuto / odloženo:**
- F9 (úprava cache po uložení): klient nemá spolehlivý stav.
- F15 (ETag ATT): ruční úpravy a purge by ho obešly, úspora je malá.
- F18 (fronta kalendáře přes trigger): sync už běží mimo zámek, přibyl by trigger a kvóty.
- Stránkování logu: jen SUPERADMIN.
- Snapshot v TRANSACTION: jen změřit.

## Releasy
| Verze | Obsah | Závislosti |
|---|---|---|
| M0 | měření B1–B9 | – |
| 2.19.2 | P5 + ochrana proti zastaralé odpovědi (P8), **jen pokud B6 potvrdí ztrátu dat** (pak hned, i před 2.20.0) | – |
| 2.20.0, 2.20.1 | bezpečnost (beze změny) | – |
| 2.20.2 Výkon I | P1, P2, P3, P4, P6, P7, P8, P9, P12 (+P5) | P6 ↔ S5 (zámek na celou dávku) |
| 2.20.3 Výkon II | P13, P15 | P1 |
| 2.20.4 Výkon III | P10, P11 | P10 ← S12 |
| 2.21.0–2.22.1 | bezpečnost | – |
| 2.23.0 | P16, P14, E7 (E6 vypadává) | S2, S5, S10 |
| 2.23.1 | drobnosti + smazání endpointu `getDailyStats` | ≥ 1 týden po 2.20.2 |

**Rollback:** předchozí verze implementace.
- `getDailyStats` nechat až do 2.23.1, protože staré taby ho volají.
- Nový klient se starým serverem ukáže online jen sebe.
- 2.20.4: po rollbacku musí admini obnovit stránku (`getAdminBundle`).

## Rozhodnutí
| ID | Otázka | Doporučení |
|---|---|---|
| D-1 | Skrytý tab = offline? | Ano, práh 10 min |
| D-2 | Zachovat `getDailyStats`? | Do 2.23.1, pak smazat |
| D-3 | Jak často zapisovat `last_active` do USERS? | 30 min |
| D-4 | Jak dlouho cachovat data adminu? | 5 min |
| D-5 | Audit automatického rušení rezervací? | 1 souhrnný řádek, jen když se něco zrušilo |
| D-6 | USERS do sdílené cache? | Jen pokud `core.users.loadForAuth` > ~300 ms |
| D-7 | Pořadí vůči bezpečnosti? | Výkon I za 2.20.1 |
| D-8 | Aktuální měsíc ve stejném requestu jako prefetch? | Podle B8 |
| D-9 | Hotfix 2.19.2? | Jen při potvrzení B6 |

## Očekávaná úspora (odhad)
| Metrika | Dnes | Po 2.20.2 | Po 2.23.0 |
|---|---|---|---|
| Requesty/h, viditelný nečinný tab | ~32 | ~16 | ~16 |
| Requesty/h, skrytý tab | ~32 | 0 | 0 |
| Čtení celého ATT/h na tab | ~16 | 4 | 4 |
| Uložení 1 dne (Dashboard) | ~6 | 2 | 2 |
| Uložení 1 dne (Dovolené) | ~8 | 3 | 3 |
| Hromadná rezervace N dnů | N | 1 | 1 |
| Otevření adminu | 4 | 4 | 1 (do 5 min 0) |

## Stav (16.10.2026)
- Nasazeno do HEAD: 2.20.2 (Výkon I), 2.22.2 (Výkon II), 2.22.3 (Výkon III), 2.23.0 (P14, P16 bez dávkového saveMapReservations, C8, E7).
- D-5 odsouhlaseno: AUTO_CLEAR_RESERVATION jako jeden souhrnný auditní záznam.
- Zbývá: dávkové ukládání v saveMapReservations (odloženo), 2.23.1 drobnosti (čeká na D10).
