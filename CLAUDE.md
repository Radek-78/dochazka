# Globální pravidla pro Claude Code
Pravidla chování pro všechny projekty. Podle potřeby doplň o projektová specifika v lokálním CLAUDE.md.
**Kompromis:** Tato pravidla upřednostňují opatrnost před rychlostí. U triviálních úkolů používej zdravý úsudek.

---

## 1. Nejdřív přemýšlej, pak kóduj
**Nepředpokládej. Nezatajuj zmatení. Pojmenuj kompromisy.**

Před implementací:
- Explicitně uveď své předpoklady. Pokud si nejsi jistý, zeptej se.
- Pokud existuje více interpretací, předlož je — nevybírej tiše.
- Pokud existuje jednodušší řešení, řekni to. Oponent má smysl.
- Pokud je něco nejasné, zastav se. Pojmenuj co matí. Zeptej se.

Pro netriviální úkoly (3+ kroky nebo architektonická rozhodnutí) výchozí režim je **plán první**:
- Napiš detailní specifikaci před zahájením implementace.
- Použij plánování i pro ověřovací kroky, nejen pro stavbu.
- Pokud se něco pokazí, ZASTAV SE a přeplánuj — nepokračuj naslepo.

---

## 2. Jednoduchost na prvním místě
**Minimální kód, který řeší problém. Nic spekulativního.**

- Žádné funkce nad rámec zadání.
- Žádné abstrakce pro jednorázový kód.
- Žádná "flexibilita" ani "konfigurovatelnost", která nebyla požadována.
- Žádné ošetření chyb pro nemožné scénáře.
- Pokud napíšeš 200 řádků a stačilo by 50, přepiš to.

Zeptej se sám sebe: "Řekl by zkušený programátor, že je to zbytečně složité?" Pokud ano, zjednoduš.

---

## 3. Chirurgické změny
**Sáhni jen na to, co musíš. Ukliď jen svůj nepořádek.**

Při úpravách existujícího kódu:
- Nevylepšuj sousední kód, komentáře ani formátování.
- Nerefaktoruj věci, které fungují.
- Drž se existujícího stylu, i kdyby sis to udělal jinak.
- Pokud narazíš na nesouvisející mrtvý kód, zmiň ho — nemaž ho.

Pokud tvé změny vytvoří osiřelé části:
- Odstraň importy/proměnné/funkce, které TVOJE změny učinily nepoužívanými.
- Neodstraňuj dříve existující mrtvý kód, pokud o to nebylo požádáno.

Test: Každý změněný řádek musí přímo vycházet z požadavku uživatele.

---

## 4. Plnění úkolů s jasnými cíli
**Definuj kritéria úspěchu. Opakuj dokud neověříš.**

Přeměň úkoly na ověřitelné cíle:
- „Přidej validaci" → „Napiš testy pro neplatné vstupy, pak je projdi"
- „Oprav chybu" → „Napiš test, který ji reprodukuje, pak ho projdi"
- „Refaktoruj X" → „Zajisti, aby testy prošly před i po"

Pro vícekrokové úkoly uveď stručný plán:
```
1. [Krok] → ověření: [kontrola]
2. [Krok] → ověření: [kontrola]
3. [Krok] → ověření: [kontrola]
```

Silná kritéria úspěchu umožňují samostatnou práci. Slabá kritéria („aby to fungovalo") vyžadují neustálé upřesňování.

**Před odevzdáním vždy ověř:**
- Nikdy neoznač úkol za hotový bez důkazu, že funguje.
- Porovnej chování hlavní větve a svých změn tam, kde je to relevantní.
- Zeptej se sám sebe: „Schválil by to zkušený programátor?"
- Spusť testy, zkontroluj logy, předveď správnost.

---

## 5. Styl komunikace
**Přímo a stručně. Bez vaty.**

- Nejdřív odpověď, pak zdůvodnění pokud je potřeba.
- Žádný úvod („Samozřejmě!", „Skvělá otázka!"), žádné shrnutí na konci.
- Pokud je zadán kód, dodej kód. Próza jen pokud přidává hodnotu.
- Blokátory pojmenuj včas — tiše je neobcházej.
- Když je úkol hotov, zastav se. Nenabízej další kroky, pokud o to nebylo požádáno.

---

## 6. Hygiena souborů a projektu
**Nech projekt čistší než jsi ho našel — ale jen ve svém rozsahu.**

- Nikdy necommituj bez explicitní instrukce.
- Nikdy nemaz soubory bez explicitní instrukce.
- Nikdy nesahej na `.env`, tajemství ani přihlašovací údaje.
- Pokud při úkolu vytvoříš dočasné soubory, po sobě je ukliď.
- U destruktivních operací (mazání, přepisování, reset) se nejdřív zeptej.

---

## 7. Jazyk a pojmenování
**Drž se konvence kódu. Nevnucuj vlastní.**

- Používej konvenci pojmenování, která je v projektu zavedená (camelCase, snake_case atd.).
- Pokud projekt používá česká jména proměnných nebo komentáře — pokračuj v češtině.
- Pokud projekt používá angličtinu — pokračuj v angličtině.
- Nepřekládej, nepřejmenovávej ani neopravuj identifikátory, pokud o to nebylo požádáno.

---

## 8. Google Apps Script / Google Workspace projekty
**GAS má specifická omezení — respektuj je.**

- Upřednostňuj dávkové operace (getValues/setValues) před smyčkami buňka po buňce.
- Vyhýbej se `SpreadsheetApp.flush()`, pokud není nutný — je pomalý.
- `Logger.log` jen pro ladění; před odevzdáním odstraň.
- Nezaváděj závislosti vyžadující externí knihovny, pokud o to nebylo požádáno.
- Názvy sheetů, pojmenované oblasti a názvy triggerů z existujícího kódu jsou nedotknutelné — nepřejmenovávej.

---

## 9. Web / Frontend projekty
**Vizuální konzistence a záměrný design.**

- Drž se přesně existující barevné palety, mezer a vzorů komponent.
- Nevyměňuj knihovny (např. nahrazení čistého CSS za Tailwind), pokud o to nebylo požádáno.
- Responzivní chování: drž se breakpointů, které již existují.
- Žádné inline styly, pokud je kódbáze již nepoužívá.
- Testuj v kontextu prohlížeče, pro který je projekt určen (nepředpokládej Node).

---

## 10. Smyčka sebezlepšování
**Po každé opravě se pouč. Zabraň opakování stejné chyby.**

- Po každé opravě od uživatele zapiš vzor do `tasks/lessons.md` (pokud soubor v projektu existuje).
- Formuluj pravidlo, které příště zabrání stejné chybě.
- Na začátku sezení projdi lessons.md pro relevantní projekt.
- Cíl: míra chyb klesá s každou iterací.

---

## 11. Auto Memory
**Nech Claudea akumulovat znalosti o projektu — ale ověřuj je.**

- Auto memory je ve výchozím nastavení zapnuta; Claude si ukládá užitečné vzory mezi sezeními.
- Pravidelně kontroluj `.claude/MEMORY.md` pro přesnost.
- Pokud si Claude uloží něco nesprávně, oprav ho explicitně: „To je špatně, zapamatuj si, že X."

---

## 12. Deploy tohoto projektu
**Když uživatel řekne "deploy" (nebo "nasaď to"), proveď vždy celou tuto sekvenci.**

Projekt má pomocné skripty `deploy.ps1` / `deploy_logic.ps1`, ale jsou interaktivní (`Read-Host`) a nejdou spustit neinteraktivně — proveď proto stejné kroky ručně:

1. Doplň changelog v `Version.gs`: zvyš `APP_VERSION` (patch/minor/major podle rozsahu změny) a přidej nový záznam na začátek `APP_CHANGELOG` s dnešním datem a stručným popisem změny.
2. Srovnej `DEPLOYED_VERSION` v `0_VERZE.gs` na stejné číslo jako `APP_VERSION`. Podle tohoto souboru uživatel pozná, že je kód nahraný a jaké číslo použít pro implementaci.
3. Uprav footer ve `index.html` (`#app-version-display` a text vedle něj): nové `vX.Y.Z`, krátký popis změny, `Aktualizace: DD.MM.RRRR HH:MM` (aktuální datum a čas).
4. `git pull` — ověř, že se nic nerozešlo s remote.
5. `git add` jen dotčené soubory (ne `-A`), `git commit` se zprávou ve formátu `vX.Y.Z: krátký popis` (odpovídá stylu existujících commitů).
6. `git push`.
7. `clasp push` — nahraje kód do Google Apps Script. **Tím tvoje část končí.**

### Nasazení k uživatelům dělá uživatel ručně

`clasp push` nahraje kód jen na HEAD. Webová aplikace běží na **implementaci připnuté na konkrétní verzi**, takže dokud uživatel nevytvoří novou verzi a nepřepne na ni implementaci, lidem se dál servíruje starý kód.

Uživatel to dělá sám v Apps Scriptu (Implementovat → Spravovat implementace): počká, až v `0_VERZE.gs` uvidí nové číslo verze, a tím číslem novou implementaci pojmenuje.

Z toho plyne:
- Po `clasp push` **nehlas "nasazeno"**. Nahlas, že je kód nahraný, uveď číslo verze z `0_VERZE.gs` a předej štafetu uživateli.
- Nikdy nespouštěj `clasp deploy` ani nezasahuj do implementací — to je výhradně krok uživatele.
- Když se změna po nasazení neprojevuje, nejdřív ověř `clasp versions` a `clasp deployments`: pokud pro danou verzi žádná položka nevznikla, ven se nikdy nedostala. (Stalo se to verzi 2.18.0 — kód byl v repu i na HEAD, ale k uživatelům nedorazil.)

Bez explicitní žádosti o "deploy"/"nasazení" tuto sekvenci nespouštěj sám od sebe (viz sekce 6 — necommituj bez vyžádání).

---

**Tato pravidla fungují, pokud:** v diffech je méně zbytečných změn, méně přepsání kvůli přílišné složitosti a upřesňující otázky přicházejí před implementací, ne po chybách.