/**
 * Hlavní vstupní bod aplikace.
 */

// Vrátí efektivní org_role uživatele — preferuje org_role z pozice, fallback na user.org_role.
function _resolveOrgRole(user, positions) {
  if (user.position_id && positions) {
    let pos = positions.find(function(p) { return p.position_id === user.position_id; });
    if (pos && pos.org_role && pos.org_role !== '') return pos.org_role;
  }
  return user.org_role || ROLES.ORG.MEMBER;
}

// Ověří jméno/příjmení zadané uživatelem: max. 60 znaků, bez znaků < > "
// (data se vkládají do HTML; escapování v klientu je hlavní ochrana, tohle je pojistka).
function _isValidPersonName_(val) {
  const s = String(val || '').trim();
  return s.length > 0 && s.length <= 60 && !/[<>"]/.test(s);
}

/**
 * Ověří název zadaný v administraci (úsek, oddělení, tým, lokalita, pozice, status, mapa, planner):
 * povinný, max. 100 znaků, bez znaků < > ". Pojistka k escapování v klientu.
 * Chybějící pole (undefined) se přeskočí – částečné úpravy název neposílají.
 * @param {*} val - Zadaná hodnota.
 * @param {string} label - Název pole pro chybovou hlášku.
 */
function _requireValidName_(val, label) {
  if (val === undefined) return;
  const maxLength = 100;
  const s = String(val === null ? '' : val).trim();
  if (!s || s.length > maxLength || /[<>"]/.test(s)) {
    throw new Error(`${label}: povinné pole, nejvýše ${maxLength} znaků, bez znaků < > ".`);
  }
}

// Čas příchodu ve tvaru H:MM / HH:MM, jinak prázdný řetězec.
// Úvodní apostrof (textový prefix pro Sheets) se odstraní.
function _sanitizeWorkTime_(val) {
  const s = String(val || '').trim().replace(/^'/, '');
  return /^\d{1,2}:\d{2}$/.test(s) ? s : '';
}

/**
 * Převede výjimku na text pro prohlížeč.
 * Vlastní hlášky aplikace (throw new Error("…"), e.name === 'Error') projdou beze změny.
 * Technické chyby Google služeb (e.name === 'Exception') a běhové chyby JS (TypeError…)
 * se jen zalogují do Cloud Logging a uživatel dostane obecnou hlášku – bez interních ID a detailů.
 * @param {*} e - Zachycená výjimka.
 * @returns {string}
 */
function _clientError_(e) {
  if (e instanceof Error && e.name === 'Error' && e.message) return e.message;
  console.error(e && e.stack ? e.stack : String(e));
  return "Došlo k technické chybě. Zkuste to prosím znovu; pokud potíže trvají, kontaktujte administrátora.";
}

/**
 * Text pro zápis přes setValues:hodnotu začínající = + - @ Sheets jinak vyhodnotí jako vzorec.
 * Úvodní apostrof ji uloží jako prostý text (v buňce se nezobrazí).
 * @param {*} val - Zapisovaná hodnota.
 * @returns {string}
 */
function _asSheetText_(val) {
  const s = val === null || val === undefined ? '' : String(val);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/**
 * Převede číslo sloupce (1 = A) na písmena pro A1 notaci.
 * @param {number} col
 * @returns {string}
 */
function _colLetter_(col) {
  let letters = '';
  while (col > 0) {
    const m = (col - 1) % 26;
    letters = String.fromCharCode(65 + m) + letters;
    col = Math.floor((col - 1) / 26);
  }
  return letters;
}

/**
 * Zapíše stejnou hodnotu do sloupce col na řádcích rows jedním voláním (RangeList)
 * místo setValue po jednotlivých buňkách.
 * @param {Sheet} sheet
 * @param {number[]} rows - Čísla řádků (1-based).
 * @param {number} col - Číslo sloupce (1-based).
 * @param {*} value
 */
function _setCellsValue_(sheet, rows, col, value) {
  if (!rows || rows.length === 0) return;
  const letter = _colLetter_(col);
  sheet.getRangeList(rows.map(function(r) { return letter + r; })).setValue(value);
}

/**
 * Smaže řádky listu, pro které predicate(řádek) vrátí true – souvislé bloky odspodu,
 * aby se čísla zbylých řádků během mazání neposouvala. Hlavička se nemaže.
 * @param {Sheet} sheet
 * @param {Function} predicate - (rowValues: Array) => boolean
 * @param {number} [maxBlocks] - Nejvýš tolik bloků za jedno volání (zbytek příště).
 * @returns {number} počet smazaných řádků
 */
function _deleteRowsWhere_(sheet, predicate, maxBlocks) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const data = sheet.getDataRange().getValues();
  // Sheets nedovolí smazat všechny nezmrazené řádky – při mazání až po konec mřížky přidat rezervní řádek
  if (sheet.getMaxRows() === data.length) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  let deleted = 0;
  let blocks = 0;
  let i = data.length - 1;
  while (i >= 1) {
    if (!predicate(data[i])) { i--; continue; }
    if (maxBlocks && blocks >= maxBlocks) break;
    const end = i;
    while (i >= 1 && predicate(data[i])) i--;
    sheet.deleteRows(i + 2, end - i);
    deleted += end - i;
    blocks++;
  }
  return deleted;
}

/**
 * Spustí fn pod script lockem (zápisy, které pracují s čísly řádků).
 * @param {Function} fn
 * @param {number} [timeoutMs]
 * @returns {*} výsledek fn
 */
function _withScriptLock_(fn, timeoutMs) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 15000)) throw new Error("Zápis právě probíhá. Zkuste to prosím znovu za okamžik.");
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// Vrátí true, pokud je uživatel reálně aktivní - tedy má active !== 'false' A zároveň
// nemá date_end v minulosti (odvozená neaktivita při odchodu, stejná logika jako
// Admin.getAllUsers is_derived_active).
function _isUserActiveNow(user) {
  if (!user) return false;
  if (user.active === 'false') return false;
  if (!user.date_end) return true;
  var endDate;
  if (user.date_end instanceof Date) {
    endDate = user.date_end;
  } else {
    var parts = String(user.date_end).split(/[-T]/);
    endDate = parts.length >= 3
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(user.date_end);
  }
  if (isNaN(endDate.getTime())) return true;
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  return endDate >= today;
}

// Pomocná funkce pro sjednocení formátu data (vždy YYYY-MM-DD) dle TZ spreadsheetu
// Časová zóna sešitu se zjišťuje jen pro hodnoty typu Date a pamatuje se pro daný sešit –
// _toPfx se volá v cyklech přes celé ATTENDANCE a volání služby na každý řádek je drahé.
let _toPfxSs = null, _toPfxTz = null;
function _toPfx(val, ss) {
  if (!val) return "";
  if (val instanceof Date) {
    if (!ss) return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
    if (_toPfxSs !== ss) { _toPfxSs = ss; _toPfxTz = ss.getSpreadsheetTimeZone(); }
    return Utilities.formatDate(val, _toPfxTz, "yyyy-MM-dd");
  }
  let s = String(val);
  // Strip leading apostrophe (Google Sheets text prefix) — zabraňuje kolizi klíčů
  // při deduplikaci in-memory řádků kde datum je "'2026-04-07" (11 znaků)
  if (s.charAt(0) === "'") s = s.substring(1);
  return s.substring(0, 10);
}

function _auditLog_(action, details, actorUser) {
  try {
    const user = actorUser || Auth.getCurrentUser();
    DB.insertRow(DB.getSystem(), DB_SHEETS.SYSTEM.AUDIT_LOG, {
      timestamp: new Date().toISOString(),
      user_email: user ? (user.email || user.user_id || "") : "",
      action: action,
      details: typeof details === "string" ? details : JSON.stringify(details || {})
    });
  } catch (e) {
    console.warn("_auditLog_ failed: " + e.toString());
  }
}

function _isRejectedAttendance(entry) {
  return String(entry && entry.approved || "").toLowerCase() === APPROVAL_STATUS.REJECTED;
}

function _canManageTargetAttendance(currentUser, targetUser, positions, rbacConfig) {
  if (!currentUser || !targetUser) return false;
  if (currentUser.user_id === targetUser.user_id) return true;

  const role = _resolveOrgRole(currentUser, positions);
  if ((role === ROLES.ORG.SECTION_LEADER || role === ROLES.ORG.SECTION_DEPUTY) &&
      currentUser.section_id && currentUser.section_id === targetUser.section_id) {
    return true;
  }
  if ((role === ROLES.ORG.DEPT_LEADER || role === ROLES.ORG.DEPT_DEPUTY) &&
      currentUser.department_id && currentUser.department_id === targetUser.department_id) {
    return true;
  }

  return false;
}

/**
 * Smí aktuální uživatel upravovat docházku cílového uživatele?
 * Vlastní docházka vždy; jinak podle RBAC edit_attendance_scope (dle systémové role)
 * nebo podle organizační role (vedoucí/zástupce úseku či oddělení).
 * @returns {boolean}
 */
function _canEditTargetAttendance_(currentUser, targetUser, positions, rbacConfig) {
  if (!currentUser || !targetUser) return false;
  if (String(currentUser.user_id) === String(targetUser.user_id)) return true;
  const role = currentUser.system_role || ROLES.SYSTEM.USER;
  let scope = role === ROLES.SYSTEM.SUPERADMIN
    ? 'ALL'
    : ((rbacConfig && rbacConfig.edit_attendance_scope) || {})[role];
  scope = String(scope === true ? 'ALL' : (scope || 'NONE')).toUpperCase();
  if (scope === 'ALL') return true;
  if (scope === 'OWN_SECTION' && currentUser.section_id && currentUser.section_id === targetUser.section_id) return true;
  if (scope === 'OWN_DEPARTMENT' && currentUser.department_id && currentUser.department_id === targetUser.department_id) return true;
  return _canManageTargetAttendance(currentUser, targetUser, positions, rbacConfig);
}

function _canApproveVacationForTarget(currentUser, targetUser, positions, rbacConfig) {
  if (!currentUser || !targetUser) return false;
  if (String(currentUser.user_id) === String(targetUser.user_id)) return false;

  const cfg = (rbacConfig && rbacConfig.approve_vacation_scope) || {};
  const systemRole = currentUser.system_role || ROLES.SYSTEM.USER;
  const orgRole = _resolveOrgRole(currentUser, positions);
  let scope = cfg[systemRole];
  if (scope === undefined) scope = cfg[orgRole];
  if (scope === undefined && systemRole === ROLES.SYSTEM.SUPERADMIN) scope = "ALL";
  if (scope === true || String(scope).toUpperCase() === "TRUE") scope = "ALL";
  if (scope === false || !scope || String(scope).toUpperCase() === "FALSE") scope = "NONE";
  scope = String(scope).toUpperCase();

  if (scope === "ALL") return true;
  if (scope === "OWN_SECTION") {
    return !!currentUser.section_id && currentUser.section_id === targetUser.section_id;
  }
  if (scope === "OWN_DEPARTMENT") {
    return !!currentUser.department_id && currentUser.department_id === targetUser.department_id;
  }
  if (scope === "OWN_GROUP") {
    return !!currentUser.group_id && currentUser.group_id === targetUser.group_id;
  }
  if (scope === "LEADERS_ONLY") {
    const targetOrgRole = _resolveOrgRole(targetUser, positions);
    return [
      ROLES.ORG.DEPT_LEADER,
      ROLES.ORG.DEPT_DEPUTY,
      ROLES.ORG.SECTION_LEADER,
      ROLES.ORG.SECTION_DEPUTY
    ].indexOf(targetOrgRole) !== -1;
  }

  return false;
}

function _isVacationStatusId(statusId, statusMap) {
  const st = statusMap[Privacy.normalizeStatusId(statusId)];
  if (!st) return false;
  return st.is_vacation === "true" || st.is_vacation === true || String(st.name || "").indexOf("Dovolen") !== -1;
}

function _calculateVacationEntitlement(user, vacationConfig, yearNum) {
  let baseEntitlement = 30;
  if (vacationConfig.system_type === VACATION_SYSTEM_TYPE.GLOBAL) {
    baseEntitlement = Number(vacationConfig.global_days || 30);
  } else {
    let years = 0;
    if (user.date_start) {
      const start = new Date(user.date_start);
      if (!isNaN(start.getTime())) {
        years = yearNum - start.getFullYear();
        if (years < 0) years = 0;
      }
    }
    baseEntitlement = Number(vacationConfig.base_days || 25) + Math.min(years, Number(vacationConfig.max_extra_days || 5));
  }

  let entitlement = baseEntitlement;
  if (user.date_start) {
    const startDate = new Date(user.date_start);
    if (!isNaN(startDate.getTime()) && startDate.getFullYear() === yearNum) {
      const monthsNotWorked = startDate.getMonth();
      if (monthsNotWorked > 0) {
        const reduction = (baseEntitlement / 12) * monthsNotWorked;
        entitlement = baseEntitlement - reduction;
        entitlement = Math.round(entitlement * 2) / 2;
      }
    }
  }

  entitlement += Number(user.vacation_days_carried_over || 0);
  return entitlement;
}

function doGet(e) {
  const isInitialized = PropertiesService.getScriptProperties().getProperty(CONFIG.PROP_INITIALIZED) === "true";
  const template = HtmlService.createTemplateFromFile("index");
  template.isInitialized = isInitialized;

  return template.evaluate()
      .setTitle(CONFIG.APP_NAME)
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Helper pro vkládání HTML souborů do šablon s podporou skriptletů.
 */
function include(filename) {
  const allowed = ['Styles_css', 'Wizard_html', 'Wizard_js', 'App_js', 'Admin_js'];
  if (allowed.indexOf(filename) === -1) throw new Error("Neznámá šablona.");
  return HtmlService.createTemplateFromFile(filename).evaluate().getContent();
}

/**
 * Vrátí e-mail aktuálního uživatele.
 */
function getUserEmail() {
  return Session.getActiveUser().getEmail();
}

/**
 * Vrátí informace o verzi a changelogu aplikace.
 */
function getAppVersionInfo() {
  return { 
    version: typeof APP_VERSION !== 'undefined' ? APP_VERSION : "v0.0.0",
    changelog: typeof APP_CHANGELOG !== 'undefined' ? APP_CHANGELOG : []
  };
}

/**
 * Serverová funkce pro spuštění inicializace z UI.
 */
function runInitialization() {
  try {
    Auth.requireSetupOwner_();
    Setup.initialize();
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Získá veškerá data potřebná pro vykreslení plánovače (Oddělení + Zaměstnanci).
 * Vrací errorCode pro neregistrované / neschválené uživatele.
 */
function getPlannerData() {
  const startupPerf = {
    scope: "getPlannerData",
    started_at: new Date().toISOString(),
    stages: [],
    counts: {}
  };
  const startupPerfStart = Date.now();
  function _startPerfStage() {
    return Date.now();
  }
  function _endPerfStage(name, startedAt, extra) {
    const stage = { name: name, ms: Date.now() - startedAt };
    if (extra) stage.extra = extra;
    startupPerf.stages.push(stage);
    return stage.ms;
  }
  function _finishStartupPerf() {
    startupPerf.total_ms = Date.now() - startupPerfStart;
    try {
      console.log("[STARTUP PERF] " + JSON.stringify(startupPerf));
    } catch (logError) {
      // Diagnostika nesmí nikdy ovlivnit odpověď aplikace.
    }
    return startupPerf;
  }

  try {
    // Strukturální oprava DB se nespouští při startu aplikace.
    // Běží jako servisní údržba po noční záloze, aby neblokovala uživatele.
    let perfStage = _startPerfStage();
    const email = Session.getActiveUser().getEmail().toLowerCase();
    _endPerfStage("auth.getActiveUserEmail", perfStage);

    perfStage = _startPerfStage();
    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const user = allUsers.find(u => u.email && u.email.toLowerCase() === email) || null;
    startupPerf.counts.users_total = allUsers.length;
    _endPerfStage("core.users.loadForAuth", perfStage, { rows: allUsers.length });

    if (!user) {
      perfStage = _startPerfStage();
      const departments = DB.getTable(DB.getCore(), DB_SHEETS.CORE.DEPARTMENTS).filter(d => d.active === "true");
      _endPerfStage("core.departments.loadForRegistration", perfStage, { rows: departments.length });
      return { success: false, errorCode: "USER_NOT_FOUND", email: email, departments: departments, startupPerf: _finishStartupPerf() };
    }

    if (user.auth_status === AUTH_STATUS.PENDING) {
      return { success: false, errorCode: "USER_PENDING", email: email, startupPerf: _finishStartupPerf() };
    }

    if (user.auth_status === AUTH_STATUS.REJECTED) {
      return { success: false, errorCode: "USER_REJECTED", email: email, startupPerf: _finishStartupPerf() };
    }

    // Deaktivovaný nebo ukončený účet. Musí být až za kontrolou PENDING –
    // nová registrace má active="false" a má vidět čekací obrazovku.
    if (!_isUserActiveNow(user)) {
      return { success: false, errorCode: "USER_REJECTED", email: email, startupPerf: _finishStartupPerf() };
    }

    // Prázdný auth_status = legacy záznam nebo admin-vytvořený bez statusu → pustit dál
    // Explicitní APPROVED nebo prázdný řetězec = přístup povolen

    const coreSS = DB.getCore();
    const transSS = DB.getTransaction();
    perfStage = _startPerfStage();
    const departments = DB.getTable(coreSS, DB_SHEETS.CORE.DEPARTMENTS).filter(d => d.active === "true");
    _endPerfStage("core.departments", perfStage, { rows: departments.length });
    perfStage = _startPerfStage();
    const sections = DB.getTable(coreSS, DB_SHEETS.CORE.SECTIONS).filter(s => s.active !== "false");
    _endPerfStage("core.sections", perfStage, { rows: sections.length });
    perfStage = _startPerfStage();
    const allEmployees = DB.getTable(coreSS, DB_SHEETS.CORE.USERS);
    _endPerfStage("core.users.loadEmployees", perfStage, { rows: allEmployees.length });
    perfStage = _startPerfStage();
    const positions = DB.getTable(coreSS, DB_SHEETS.CORE.POSITIONS);
    _endPerfStage("core.positions", perfStage, { rows: positions.length });
    perfStage = _startPerfStage();
    const groups = DB.getTable(coreSS, DB_SHEETS.CORE.GROUPS);
    _endPerfStage("core.groups", perfStage, { rows: groups.length });
    perfStage = _startPerfStage();
    const statuses = Privacy.ensureFallbackMaskStatus(
      DB.getTable(coreSS, DB_SHEETS.CORE.ATTENDANCE_STATUSES).filter(s => s.active !== "false")
    );
    _endPerfStage("core.attendanceStatuses", perfStage, { rows: statuses.length });
    perfStage = _startPerfStage();
    const vacationConfig = Admin.getVacationConfig ? Admin.getVacationConfig() : { system_type: VACATION_SYSTEM_TYPE.GLOBAL, global_days: 30 };
    _endPerfStage("admin.vacationConfig", perfStage);
    startupPerf.counts.departments = departments.length;
    startupPerf.counts.sections = sections.length;
    startupPerf.counts.positions = positions.length;
    startupPerf.counts.groups = groups.length;
    startupPerf.counts.statuses = statuses.length;

    const today = new Date();
    const currYearNum = today.getFullYear();
    today.setHours(0, 0, 0, 0);

    startupPerf.counts.attendance_skipped_in_initial_payload = true;

    // Přepsat org_role přihlášeného uživatele z pozice
    user.org_role = _resolveOrgRole(user, positions);

    perfStage = _startPerfStage();
    // SUPERADMIN vidí zaměstnance všech úseků (potřebné pro přepínač úseku), ostatní role jen svůj úsek.
    const isSuperAdminUser = user.system_role === ROLES.SYSTEM.SUPERADMIN;
    const employees = allEmployees.filter(u => u.active === "true" && (isSuperAdminUser || u.section_id === user.section_id)).map(u => {
      // 0. Efektivní org_role z pozice
      u.org_role = _resolveOrgRole(u, positions);

      // 1. Aktivita (derived)
      let isDerivedActive = true;
      if (u.date_end) {
        const endDate = new Date(u.date_end);
        if (!isNaN(endDate.getTime()) && endDate < today) isDerivedActive = false;
      }

      const entitlement = _calculateVacationEntitlement(u, vacationConfig, currYearNum);

      return { 
        ...u, 
        is_derived_active: isDerivedActive,
        vacation_entitlement: entitlement,
        vacation_used: 0
      };
    });
    _endPerfStage("employees.buildVisibleAndVacationBalances", perfStage, { rows: employees.length });
    startupPerf.counts.employees_returned = employees.length;

    perfStage = _startPerfStage();
    const sectionViewConfig = Admin.getSectionViewConfig(user.section_id);
    _endPerfStage("admin.sectionViewConfig", perfStage);

    // Načti první aktivní mapu kanceláře pro úsek uživatele (jen pokud má úsek povolené rezervace)
    const userSection = sections.find(function(s) { return s.section_id === user.section_id; });
    const deskEnabled = userSection && String(userSection.desk_reservation_enabled).toLowerCase() === 'true';
    perfStage = _startPerfStage();
    const officeMaps = deskEnabled ? Admin.getOfficeMaps(user.section_id) : [];
    const officeMap = officeMaps.length > 0 ? officeMaps[0] : null;
    _endPerfStage("admin.officeMaps", perfStage, { deskEnabled: !!deskEnabled, rows: officeMaps.length });

    // Plánovací skupiny
    perfStage = _startPerfStage();
    const allPlannerGroups = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUPS);
    const allMemberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    _endPerfStage("planner.groupsAndMemberships", perfStage, { groups: allPlannerGroups.length, memberships: allMemberships.length });
    
    // Skupiny, kde je uživatel členem
    const userMemberships = allMemberships.filter(m => String(m.user_id) === String(user.user_id));
    const userGroupsMap = {};
    userMemberships.forEach(m => {
      userGroupsMap[m.group_id] = m.permission || 'VIEW';
    });
    
    const userGroupIds = Object.keys(userGroupsMap);
    // SUPERADMIN vidí všechny založené skupiny (i bez členství), ostatní jen ty svoje.
    const visibleGroups = allPlannerGroups.filter(g =>
      (g.active === true || String(g.active).toLowerCase() === 'true') &&
      (isSuperAdminUser || userGroupIds.includes(String(g.group_id)))
    );
    const accessibleGroups = visibleGroups.map(g => {
        return {
           group_id: g.group_id,
           name: g.name,
           active: true,
           color: g.color || 'default',
           is_member: userGroupIds.includes(String(g.group_id))
        }
    });
    const visibleGroupIds = visibleGroups.map(g => String(g.group_id));

    // Načti a vyfiltruj události plánovače
    perfStage = _startPerfStage();
    const allEvents = DB.getTable(transSS, DB_SHEETS.TRANSACTION.PLANNER_EVENTS);
    const plannerEvents = allEvents.filter(e => visibleGroupIds.includes(String(e.group_id)));
    _endPerfStage("planner.events.readAndFilter", perfStage, { total: allEvents.length, returned: plannerEvents.length });
    startupPerf.counts.planner_groups_total = allPlannerGroups.length;
    startupPerf.counts.planner_groups_returned = accessibleGroups.length;
    startupPerf.counts.planner_events_total = allEvents.length;
    startupPerf.counts.planner_events_returned = plannerEvents.length;

    perfStage = _startPerfStage();
    const anniversaryMilestones = (function() { try { return JSON.parse(vacationConfig.anniversary_milestones || '[]'); } catch(e) { return [10,15,20,40]; } })();
    const isAdminResult = Auth.hasAdminAccess(user);
    const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};
    const namedDays = Admin.getNamedDays ? Admin.getNamedDays() : CalendarData.NAMED_DAYS;
    const holidays = CalendarData.getHolidaysForYears(currYearNum - 5, currYearNum + 5);
    const marketingWeeks = (function () { try { return DB.getTable(coreSS, DB_SHEETS.CORE.MARKETING_WEEKS) || []; } catch (e) { return []; } })();
    _endPerfStage("payload.supportingConfig", perfStage, {
      holidays: holidays.length || 0,
      marketingWeeks: marketingWeeks.length || 0
    });

    return {
      success: true,
      user: user,
      sections: sections,
      departments: departments,
      employees: employees,
      positions: positions,
      groups: groups,
      statuses: statuses,
      vacationConfig: vacationConfig,
      anniversaryMilestones: anniversaryMilestones,
      isAdmin: isAdminResult,
      sectionViewConfig: sectionViewConfig,
      officeMap: officeMap,
      rbacConfig: rbacConfig,
      namedDays: namedDays,
      holidays: holidays,
      marketingWeeks: marketingWeeks,
      plannerEvents: plannerEvents,
      plannerGroups: accessibleGroups,
      plannerPermissions: userGroupsMap,
      startupPerf: _finishStartupPerf()
    };
  } catch (e) {
    startupPerf.error = _clientError_(e);
    return { success: false, error: _clientError_(e), startupPerf: _finishStartupPerf() };
  }
}

/**
 * Zaregistruje nového uživatele se statusem PENDING a odešle notifikace.
 */
function registerUser(data) {
  try {
    const email = Session.getActiveUser().getEmail().toLowerCase();
    if (!email) return { success: false, error: "Nepodařilo se ověřit přihlášení Google." };

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const existing = allUsers.find(u => u.email && u.email.toLowerCase() === email);
    if (existing) return { success: false, error: "Účet s tímto e-mailem již existuje." };

    if (!data.first_name || !data.last_name || !data.department_id) {
      return { success: false, error: "Vyplňte všechna povinná pole." };
    }
    if (!_isValidPersonName_(data.first_name) || !_isValidPersonName_(data.last_name)) {
      return { success: false, error: "Jméno a příjmení mohou mít nejvýše 60 znaků a nesmí obsahovat znaky < > \"." };
    }

    const newUser = {
      user_id: Utilities.getUuid(),
      email: email,
      first_name: data.first_name.trim(),
      last_name: data.last_name.trim(),
      section_id: "",
      department_id: data.department_id,
      group_id: "",
      position_id: "",
      system_role: ROLES.SYSTEM.USER,
      org_role: ROLES.ORG.MEMBER,
      date_start: "",
      date_end: "",
      active: "false",
      auth_status: AUTH_STATUS.PENDING,
      last_active: "",
      last_visit: new Date().toISOString(),
      sync_own_attendance: "false",
      sync_team_vacations: "false",
      vacation_days_total: "0"
    };

    DB.insertRow(DB.getCore(), DB_SHEETS.CORE.USERS, newUser);
    Auth.notifyAdminsAndLeader(newUser, allUsers);

    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vrátí notifikace aktuálního uživatele, obohacené o data žadatele.
 */
function getNotifications() {
  try {
    const user = Auth.getCurrentUser();
    if (!user) return { success: false, error: "Neautorizováno." };

    const systemDb = DB.getSystem();
    const all = DB.getTable(systemDb, DB_SHEETS.SYSTEM.NOTIFICATIONS);
    const mine = all
      .filter(function(n) { return n.user_id === user.user_id; })
      .sort(function(a, b) { return new Date(b.timestamp) - new Date(a.timestamp); })
      .slice(0, 50);

    const allUsers    = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const departments = DB.getTable(DB.getCore(), DB_SHEETS.CORE.DEPARTMENTS);

    const enriched = mine.map(function(n) {
      let item = {};
      Object.keys(n).forEach(function(k) { item[k] = n[k]; });
      if (n.type === NOTIFICATION_TYPES.REGISTRATION_REQUEST) {
        let emailMatch = n.message.match(/\(([^)]+)\)/);
        if (emailMatch) {
          let email = emailMatch[1].toLowerCase();
          let pu = allUsers.find(function(u) {
            return u.email && u.email.toLowerCase() === email && u.auth_status === AUTH_STATUS.PENDING;
          }) || allUsers.find(function(u) {
            return u.email && u.email.toLowerCase() === email;
          });
          if (pu) {
            let dept = departments.find(function(d) { return d.department_id === pu.department_id; });
            item.pending_user = {
              user_id:         pu.user_id,
              first_name:      pu.first_name,
              last_name:       pu.last_name,
              email:           pu.email,
              department_name: dept ? dept.name : pu.department_id,
              auth_status:     pu.auth_status
            };
          }
        }
      } else if (n.type === "VACATION_APPROVAL_REQUEST") {
        try {
          let payload = JSON.parse(n.message);
          let requester = allUsers.find(function(u) { return u.user_id === payload.requester_id; });
          if (requester) {
            let dept2 = departments.find(function(d) { return d.department_id === requester.department_id; });
            item.vacation_request = {
              requester_id:   requester.user_id,
              requester_name: requester.first_name + ' ' + requester.last_name,
              department_name: dept2 ? dept2.name : '',
              entries:        payload.entries || []
            };
          }
        } catch (pe) { /* JSON parse error */ }
      }
      return item;
    });

    return { success: true, notifications: enriched };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Schválí registraci uživatele (APPROVED + active).
 */
function approveUser(userId) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!Auth.hasAdminAccess(currentUser)) throw new Error("Nedostatečná oprávnění.");
    const target = _requireUserManagement_(currentUser, userId, {});
    if (!target || target.auth_status !== AUTH_STATUS.PENDING) throw new Error("Účet nečeká na schválení.");
    Admin.updateUser(userId, { user_id: userId, auth_status: AUTH_STATUS.APPROVED, active: "true" });
    _markRegNotifsRead_(userId);
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Zamítne registraci uživatele (REJECTED).
 */
function rejectUser(userId) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!Auth.hasAdminAccess(currentUser)) throw new Error("Nedostatečná oprávnění.");
    const target = _requireUserManagement_(currentUser, userId, {});
    if (!target || target.auth_status !== AUTH_STATUS.PENDING) throw new Error("Účet nečeká na schválení.");
    Admin.updateUser(userId, { user_id: userId, auth_status: AUTH_STATUS.REJECTED });
    _markRegNotifsRead_(userId);
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Označí notifikaci jako přečtenou.
 */
function markNotificationRead(notifId) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    const systemDb = DB.getSystem();
    const sheet = systemDb.getSheetByName(DB_SHEETS.SYSTEM.NOTIFICATIONS);
    if (!sheet) return { success: false };
    const data    = sheet.getDataRange().getValues();
    const headers = data[0];
    const idIdx   = headers.indexOf('notif_id');
    const rdIdx   = headers.indexOf('read');
    const uidIdx  = headers.indexOf('user_id');
    for (let i = 1; i < data.length; i++) {
      if (data[i][idIdx] === notifId && String(data[i][uidIdx]) === String(currentUser.user_id)) {
        sheet.getRange(i + 1, rdIdx + 1).setValue("true");
        break;
      }
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Označí všechny notifikace aktuálního uživatele jako přečtené.
 */
function markAllNotificationsRead() {
  try {
    const systemDb = DB.getSystem();
    const sheet = systemDb.getSheetByName(DB_SHEETS.SYSTEM.NOTIFICATIONS);
    if (!sheet) return { success: false };
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const userIdx = headers.indexOf('user_id');
    const readIdx = headers.indexOf('read');
    
    // Aktuální uživatel
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    const myId = currentUser.user_id;

    const unreadRows = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][userIdx] === myId && (data[i][readIdx] === "false" || data[i][readIdx] === false)) {
        unreadRows.push(i + 1);
      }
    }
    _setCellsValue_(sheet, unreadRows, readIdx + 1, "true");
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}


/**
 * Interní: Označí REGISTRATION_REQUEST notifikace žadatele jako přečtené u všech příjemců.
 */
function _markRegNotifsRead_(pendingUserId) {
  try {
    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    let pu = allUsers.find(function(u) { return u.user_id === pendingUserId; });
    if (!pu) return;
    const sheet = DB.getSystem().getSheetByName(DB_SHEETS.SYSTEM.NOTIFICATIONS);
    if (!sheet) return;
    const data    = sheet.getDataRange().getValues();
    const headers = data[0];
    const typeIdx = headers.indexOf('type');
    const rdIdx   = headers.indexOf('read');
    const msgIdx  = headers.indexOf('message');
    const rows = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][typeIdx] === NOTIFICATION_TYPES.REGISTRATION_REQUEST &&
          data[i][msgIdx].indexOf(pu.email) !== -1 &&
          data[i][rdIdx] === "false") {
        rows.push(i + 1);
      }
    }
    _setCellsValue_(sheet, rows, rdIdx + 1, "true");
  } catch (e) {
    console.warn("_markRegNotifsRead: " + e.toString());
  }
}

/**
 * Vrátí záznamy docházky pro daný rok a měsíc (pouze pro viditelné uživatele).
 */
function getMonthAttendance(year, month) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    
    // Reset mezipaměti RBAC pro tento požadavek (prevence zastaralých dat)
    if (Auth._rbacCache !== undefined) Auth._rbacCache = null;
    const rbacConfig = Admin.getRbacConfig();

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const userMap = {};
    allUsers.forEach(function(u) { userMap[u.user_id] = u; });

    const allAttendance = DB.getTable(DB.getTransaction(), DB_SHEETS.TRANSACTION.ATTENDANCE);

    const monthStr = String(Number(month) + 1).padStart(2, '0');
    const prefix = String(year) + '-' + monthStr;

    const filtered = allAttendance.filter(function(a) {
      if (_isRejectedAttendance(a)) return false;
      if (!a.date || !String(a.date).startsWith(prefix)) return false;
      const targetUser = userMap[a.user_id];
      if (!targetUser) return false;
      return Auth.canAccessUserData(targetUser, rbacConfig);
    });

    const statuses = Privacy.ensureFallbackMaskStatus(DB.getTable(DB.getCore(), DB_SHEETS.CORE.ATTENDANCE_STATUSES));
    const positions = DB.getTable(DB.getCore(), DB_SHEETS.CORE.POSITIONS);
    const privacyCtx = Privacy.createContext({
      viewer: currentUser,
      positions: positions,
      statuses: statuses,
      rbacConfig: rbacConfig
    });

    return { success: true, data: Privacy.prepareAttendanceEntries(filtered, userMap, privacyCtx) };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Startovní dávka pro první vykreslení kalendáře: docházka měsíce, rezervace stolů
 * a bilance dovolené v jednom volání.
 *
 * Je to záměrně jen tenký obal nad existujícími funkcemi – DB.getTable cachuje
 * v rámci jedné exekuce, takže ATTENDANCE, USERS i číselníky se přečtou jednou
 * místo třikrát, aniž by se kdekoli duplikovala logika.
 */
function getInitialViewData(year, month, mapId, statsDate) {
  try {
    const yearMonth = String(year) + '-' + String(Number(month) + 1).padStart(2, '0');
    return {
      success: true,
      attendance: getMonthAttendance(year, month),
      reservations: mapId ? getMapReservationsForMonth(mapId, yearMonth) : null,
      vacationBalances: getVacationBalances(year)
      // dailyStats se už neposílá – online seznam chodí s heartbeatem (updateUserActivity)
    };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vrátí docházku a rezervace stolů pro několik měsíců v jediném volání.
 * Používá se pro načtení měsíce i přednačtení okolních měsíců — přečte ATTENDANCE,
 * USERS a číselníky jen jednou pro celý rozsah.
 *
 * @param {string[]} yearMonths - měsíce ve tvaru "YYYY-MM"
 * @param {string} [mapId] - mapa kanceláře; bez ní se rezervace nevracejí
 * @return {Object} { success, months: { "YYYY-MM": { attendance: [], reservations: [] } } }
 */
function getCalendarRange(yearMonths, mapId) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    if (!Array.isArray(yearMonths) || yearMonths.length === 0) {
      return { success: false, error: "Nebyl zadán žádný měsíc." };
    }

    // Reset mezipaměti RBAC pro tento požadavek (prevence zastaralých dat)
    if (Auth._rbacCache !== undefined) Auth._rbacCache = null;
    const rbacConfig = Admin.getRbacConfig();

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const userMap = {};
    allUsers.forEach(function(u) { userMap[u.user_id] = u; });

    // Předpřipravené přihrádky podle měsíce – zároveň slouží jako filtr rozsahu
    const byMonth = {};
    yearMonths.forEach(function(ym) { byMonth[String(ym).substring(0, 7)] = []; });

    const allAttendance = DB.getTable(DB.getTransaction(), DB_SHEETS.TRANSACTION.ATTENDANCE);
    allAttendance.forEach(function(a) {
      if (_isRejectedAttendance(a)) return;
      if (!a.date) return;
      const bucket = byMonth[String(a.date).substring(0, 7)];
      if (!bucket) return;
      const targetUser = userMap[a.user_id];
      if (!targetUser) return;
      if (!Auth.canAccessUserData(targetUser, rbacConfig)) return;
      bucket.push(a);
    });

    const statuses = Privacy.ensureFallbackMaskStatus(DB.getTable(DB.getCore(), DB_SHEETS.CORE.ATTENDANCE_STATUSES));
    const positions = DB.getTable(DB.getCore(), DB_SHEETS.CORE.POSITIONS);
    const privacyCtx = Privacy.createContext({
      viewer: currentUser,
      positions: positions,
      statuses: statuses,
      rbacConfig: rbacConfig
    });

    const reservations = mapId
      ? Admin.getMapReservationsForRange(mapId, Object.keys(byMonth))
      : {};

    const months = {};
    Object.keys(byMonth).forEach(function(ym) {
      months[ym] = {
        attendance: Privacy.prepareAttendanceEntries(byMonth[ym], userMap, privacyCtx),
        reservations: reservations[ym] || []
      };
    });

    return { success: true, months: months };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vrátí autoritativní roční a měsíční bilance dovolené pro viditelné uživatele.
 * Volá se mimo úvodní getPlannerData, aby první vykreslení nečekalo na čtení ATTENDANCE.
 */
function getVacationBalances(year) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };

    if (Auth._rbacCache !== undefined) Auth._rbacCache = null;

    const targetYear = Number(year) || new Date().getFullYear();
    const yearPrefix = String(targetYear) + "-";
    const coreSS = DB.getCore();
    const transSS = DB.getTransaction();
    const rbacConfig = Admin.getRbacConfig();
    const vacationConfig = Admin.getVacationConfig ? Admin.getVacationConfig() : { system_type: VACATION_SYSTEM_TYPE.GLOBAL, global_days: 30 };
    const statuses = Privacy.ensureFallbackMaskStatus(DB.getTable(coreSS, DB_SHEETS.CORE.ATTENDANCE_STATUSES));
    const positions = DB.getTable(coreSS, DB_SHEETS.CORE.POSITIONS);
    const allUsers = DB.getTable(coreSS, DB_SHEETS.CORE.USERS);
    const visibleUsers = allUsers.filter(function(u) {
      if (u.active !== "true") return false;
      u.org_role = _resolveOrgRole(u, positions);
      return Auth.canAccessUserData(u, rbacConfig);
    });
    const visibleUserIds = {};
    visibleUsers.forEach(function(u) {
      visibleUserIds[String(u.user_id)] = true;
    });

    const statusMap = {};
    statuses.forEach(function(st) {
      statusMap[Privacy.normalizeStatusId(st.status_id)] = st;
    });

    const byUser = {};
    visibleUsers.forEach(function(u) {
      const entitlement = _calculateVacationEntitlement(u, vacationConfig, targetYear);
      byUser[String(u.user_id)] = {
        user_id: u.user_id,
        entitlement: entitlement,
        used_year: 0,
        remaining: entitlement,
        used_by_month: {}
      };
    });

    const holidays = CalendarData.getHolidaysForYear(targetYear);
    const allAttendance = DB.getTable(transSS, DB_SHEETS.TRANSACTION.ATTENDANCE);
    allAttendance.forEach(function(entry) {
      const userId = String(entry.user_id || "");
      if (!visibleUserIds[userId]) return;
      if (_isRejectedAttendance(entry)) return;
      const dateStr = String(entry.date || "");
      if (!dateStr.startsWith(yearPrefix)) return;
      if (holidays[dateStr.substring(5, 10)]) return; // svátek se z dovolené neodečítá
      if (!_isVacationStatusId(entry.status_id, statusMap)) return;

      const monthIdx = Number(dateStr.substring(5, 7)) - 1;
      if (monthIdx < 0 || monthIdx > 11) return;
      const value = (entry.slot === "ALL_DAY" || !entry.slot) ? 1 : 0.5;
      const balance = byUser[userId];
      if (!balance) return;

      balance.used_year += value;
      balance.used_by_month[monthIdx] = (balance.used_by_month[monthIdx] || 0) + value;
    });

    Object.keys(byUser).forEach(function(userId) {
      const balance = byUser[userId];
      balance.used_year = Math.round(balance.used_year * 2) / 2;
      Object.keys(balance.used_by_month).forEach(function(monthKey) {
        balance.used_by_month[monthKey] = Math.round(balance.used_by_month[monthKey] * 2) / 2;
      });
      balance.remaining = Math.round((balance.entitlement - balance.used_year) * 2) / 2;
    });

    return {
      success: true,
      year: targetYear,
      generated_at: new Date().toISOString(),
      data: byUser
    };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vrátí konfiguraci zobrazení pro libovolný úsek (SUPERADMIN po přepnutí úseku).
 * getPlannerData posílá konfiguraci jen pro vlastní úsek přihlášeného uživatele -
 * tohle doplňuje konfiguraci pro úseky, které si SUPERADMIN teprve zvolí přes přepínač.
 */
function getSectionViewConfigForSection(sectionId) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    if (currentUser.system_role !== ROLES.SYSTEM.SUPERADMIN && sectionId !== currentUser.section_id) {
      return { success: false, error: "Nedostatečná oprávnění." };
    }
    return { success: true, data: Admin.getSectionViewConfig(sectionId) };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Uloží dávku docházkových záznamů (upsert dle user_id + date + slot).
 * Celý batch se zpracuje v jednom volání — žádné race conditions.
 */
function saveAttendanceEntries(entries) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, error: "Zápis právě probíhá. Zkuste to prosím znovu za okamžik." };
  // Zámek chrání jen zápis do sheetu. Navazující synchronizace kalendáře volá
  // Calendar API a trvá řádově vteřiny, proto se zámek uvolňuje ještě před ní.
  var lockReleased = false;
  function releaseLockOnce() {
    if (lockReleased) return;
    lockReleased = true;
    lock.releaseLock();
  }
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    if (!Array.isArray(entries) || entries.length === 0) {
      return { success: false, error: "Žádné záznamy." };
    }

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const transDB = DB.getTransaction();
    const sheet = transDB.getSheetByName(DB_SHEETS.TRANSACTION.ATTENDANCE);
    if (!sheet) return { success: false, error: "ATTENDANCE sheet nenalezen." };

    if (sheet.getLastColumn() === 0) {
      if (typeof Setup !== 'undefined') Setup.setHeaders(sheet, DB_SHEETS.TRANSACTION.ATTENDANCE);
    }

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var normalizedHeaders = headers.map(function(h) { return String(h || '').trim(); });
    var headerSeen = {};
    var duplicateHeaders = normalizedHeaders.filter(function(h) {
      if (!h) return false;
      if (headerSeen[h]) return true;
      headerSeen[h] = true;
      return false;
    });
    if (duplicateHeaders.length > 0) {
      _auditLog_("ATTENDANCE_SAVE_BLOCKED", { reason: "duplicate_headers", duplicates: duplicateHeaders }, currentUser);
      return { success: false, error: "ATTENDANCE obsahuje duplicitní hlavičky. Zápis byl zastaven kvůli ochraně dat." };
    }

    // Auto-migrace: pokud sloupec created_at v sheetu chybí, přidej ho
    if (headers.indexOf('created_at') === -1) {
      var newCol = headers.length + 1;
      sheet.getRange(1, newCol).setValue('created_at');
      headers.push('created_at');
    }

    // Auto-migrace: pokud sloupec work_start_time v sheetu chybí, přidej ho
    if (headers.indexOf('work_start_time') === -1) {
      var newCol = headers.length + 1;
      sheet.getRange(1, newCol).setValue('work_start_time');
      headers.push('work_start_time');
    }

    const aidIdx  = headers.indexOf('attendance_id');
    const uidIdx  = headers.indexOf('user_id');
    const dateIdx = headers.indexOf('date');
    const slotIdx = headers.indexOf('slot');
    const statIdx = headers.indexOf('status_id');
    const noteIdx = headers.indexOf('note');
    const apprIdx = headers.indexOf('approved');
    const catIdx  = headers.indexOf('created_at');
    const wstIdx  = headers.indexOf('work_start_time');
    if ([aidIdx, uidIdx, dateIdx, slotIdx, statIdx, noteIdx, apprIdx].some(function(idx) { return idx === -1; })) {
      _auditLog_("ATTENDANCE_SAVE_BLOCKED", { reason: "missing_headers", headers: headers }, currentUser);
      return { success: false, error: "ATTENDANCE nemá očekávané hlavičky. Zápis byl zastaven." };
    }

    const lastRow = sheet.getLastRow();
    const allRows = lastRow > 1
      ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues()
      : [];

    // Předpočítaný index pro O(1) lookup existujících záznamů.
    // Zároveň slouží k identifikaci duplicit, které by mohly zůstat v tabulce jako "duchové".
    const attIndex = {};
    allRows.forEach(function(r, ri) {
      const key = r[uidIdx] + '_' + _toPfx(r[dateIdx], transDB) + '_' + (r[slotIdx] || 'ALL_DAY');
      attIndex[key] = ri; // Vždy odkazuje na poslední výskyt daného klíče
    });

    // Načíst statusy a vacation config pro logiku schvalování
    const coreDbForAppr = DB.getCore();
    const allStatuses = DB.getTable(coreDbForAppr, DB_SHEETS.CORE.ATTENDANCE_STATUSES);
    const allPositions = DB.getTable(coreDbForAppr, DB_SHEETS.CORE.POSITIONS);
    const vacCfg = Admin.getVacationConfig ? Admin.getVacationConfig() : {};
    const rbacConfig = Admin.getRbacConfig();
    // Efektivní org_role: primárně z pozice uživatele, fallback na uložené user.org_role
    const curOrgRole = _resolveOrgRole(currentUser, allPositions);
    // Přepočítat org_role i pro všechny uživatele (pro hledání schvalovatele)
    allUsers.forEach(function(u) { u.org_role = _resolveOrgRole(u, allPositions); });
    // Mapy pro O(1) lookup místo O(n) find() v cyklu
    const userMap = {};
    allUsers.forEach(function(u) { userMap[u.user_id] = u; });
    const statusMap = {};
    allStatuses.forEach(function(s) { statusMap[Privacy.normalizeStatusId(s.status_id)] = s; });
    // Sdílená mezipaměť statusů může být až 2 minuty stará (po sloučení nebo jeho vrácení). Pro překlad
    // sloučených statusů se merged_into čte přímo z listu pod zámkem, jedním čtením malého listu.
    const statusSheetFresh = coreDbForAppr.getSheetByName(DB_SHEETS.CORE.ATTENDANCE_STATUSES);
    if (statusSheetFresh && statusSheetFresh.getLastRow() > 1) {
      const stFresh = statusSheetFresh.getDataRange().getValues();
      const stIdCol = stFresh[0].indexOf('status_id');
      const stMergedCol = stFresh[0].indexOf('merged_into');
      if (stIdCol !== -1 && stMergedCol !== -1) {
        for (let si = 1; si < stFresh.length; si++) {
          const freshSt = statusMap[Privacy.normalizeStatusId(stFresh[si][stIdCol])];
          if (freshSt) freshSt.merged_into = String(stFresh[si][stMergedCol] || '');
        }
      }
    }

    function _getWritableStatusId(statusId) {
      const normalizedStatusId = Privacy.normalizeStatusId(statusId);
      let st = statusMap[normalizedStatusId] || null;
      // Sloučený status: otevřený tab může ještě posílat starý status_id, přeloží se na cílový
      const visitedIds = {};
      while (st && st.merged_into && !visitedIds[Privacy.normalizeStatusId(st.status_id)]) {
        visitedIds[Privacy.normalizeStatusId(st.status_id)] = true;
        const target = statusMap[Privacy.normalizeStatusId(st.merged_into)];
        if (!target) break;
        st = target;
      }
      if (!st) {
        throw new Error("Neznámý docházkový status: " + statusId);
      }
      if (String(st.status_kind || "NORMAL").toUpperCase() === "MASK") {
        throw new Error("Maskovací status nelze uložit jako docházku: " + (st.name || st.status_id));
      }
      return st.status_id;
    }

    // Určí zda aktuální uživatel potřebuje schválení pro dovolené (ukládá sám sobě).
    // Schvalování je čistě organizační (org_role), system_role (ADMIN/SUPERADMIN) nemá vliv.
    function _isApprovalNeeded(statusId, targetUserId) {
      if (targetUserId !== currentUser.user_id) return false; // vedoucí zadává pro jiného → pre-approved
      let st = statusMap[Privacy.normalizeStatusId(statusId)];
      if (!st || st.requires_approval !== 'true') return false;
      if (curOrgRole === ROLES.ORG.SECTION_LEADER || curOrgRole === ROLES.ORG.SECTION_DEPUTY) return false;
      if (curOrgRole === ROLES.ORG.DEPT_LEADER || curOrgRole === ROLES.ORG.DEPT_DEPUTY) {
        return vacCfg.require_dept_leader_approval === 'true';
      }
      return true; // všichni ostatní (včetně SUPERADMIN s org_role MEMBER) → potřebují schválení
    }

    // Najde ID schvalovatele pro aktuálního uživatele
    function _findApproverId() {
      if (curOrgRole === ROLES.ORG.DEPT_LEADER || curOrgRole === ROLES.ORG.DEPT_DEPUTY) {
        // Schvaluje vedoucí úseku (SECTION_LEADER)
        let sl = allUsers.find(function(u) {
          return u.section_id === currentUser.section_id &&
                 (u.org_role === ROLES.ORG.SECTION_LEADER || u.org_role === ROLES.ORG.SECTION_DEPUTY) &&
                 u.active === 'true' && u.user_id !== currentUser.user_id;
        });
        return sl ? sl.user_id : null;
      } 
      
      // MEMBER (všichni ostatní): Schvaluje vedoucí oddělení (DEPT_LEADER)
      let dl = allUsers.find(function(u) {
        return u.department_id === currentUser.department_id &&
               (u.org_role === ROLES.ORG.DEPT_LEADER || u.org_role === ROLES.ORG.DEPT_DEPUTY) &&
               u.active === 'true' && u.user_id !== currentUser.user_id;
      });
      if (dl) return dl.user_id;

      // Fallback: Pokud v oddělení chybí DEPT_LEADER, notifikaci dostane vedoucí celého úseku (SECTION_LEADER)
      let slFallback = allUsers.find(function(u) {
        return u.section_id === currentUser.section_id &&
               (u.org_role === ROLES.ORG.SECTION_LEADER || u.org_role === ROLES.ORG.SECTION_DEPUTY) &&
               u.active === 'true' && u.user_id !== currentUser.user_id;
      });
      return slFallback ? slFallback.user_id : null;
    }

    const toUpdate = [];
    const toInsert = [];
    const rowsToDelete = new Set();
    const calSyncDeletes = [];
    // Sbírá pending záznamy pro vytvoření notifikace po uložení
    let pendingEntries = []; // { attendance_id, date, slot, status_id }
    let approverId = null;
    // Sbírá úspěšně uložené záznamy pro CalendarSync
    const calSyncEntries = [];
    // Položky odmítnuté kvůli schvalování (D3) – klient je odebere z kalendáře
    const rejectedEntries = [];

    function _normalizeSlotConflicts(rawEntries) {
      const byKey = {};
      const orderedKeys = [];
      rawEntries.forEach(function(e) {
        const datePfx = _toPfx(e.date, transDB);
        const slot = e.slot || 'ALL_DAY';
        const dayKey = e.user_id + '_' + datePfx;
        const entryKey = dayKey + '_' + slot;

        if (slot === 'ALL_DAY') {
          delete byKey[dayKey + '_AM'];
          delete byKey[dayKey + '_PM'];
        } else {
          delete byKey[dayKey + '_ALL_DAY'];
        }

        if (!byKey[entryKey]) orderedKeys.push(entryKey);
        byKey[entryKey] = Object.assign({}, e, { date: datePfx, slot: slot });
      });
      return orderedKeys.filter(function(key) { return !!byKey[key]; }).map(function(key) { return byKey[key]; });
    }

    const originalInputCount = entries.length;
    // Neplatný slot vyřadit ještě před normalizací, aby nevytlačil platný záznam téhož dne
    entries = _normalizeSlotConflicts(entries.filter(function(e) {
      return ['ALL_DAY', 'AM', 'PM'].indexOf(e.slot || 'ALL_DAY') !== -1;
    }));

    function _markConflictingRowsForDelete(userId, datePfx, slot) {
      const conflictSlots = slot === 'ALL_DAY' ? ['AM', 'PM'] : ['ALL_DAY'];
      conflictSlots.forEach(function(conflictSlot) {
        const conflictKey = userId + '_' + datePfx + '_' + conflictSlot;
        const rowIdx = attIndex[conflictKey];
        if (rowIdx === undefined) return;
        rowsToDelete.add(rowIdx);
        delete attIndex[conflictKey];
        calSyncDeletes.push({ user_id: userId, date: datePfx, slot: conflictSlot });
      });
    }

    for (let i = 0; i < entries.length; i++) {
      let e = entries[i];
      let statusId = _getWritableStatusId(e.status_id);
      if (!_canEditTargetAttendance_(currentUser, userMap[e.user_id] || null, allPositions, rbacConfig)) continue;
      // Status vyžadující schválení (dovolená) smí kolegovi zadat jen ten, kdo mu ho smí schválit
      if (e.user_id !== currentUser.user_id) {
        const reqSt = statusMap[Privacy.normalizeStatusId(statusId)];
        if (reqSt && reqSt.requires_approval === 'true' &&
            !_canApproveVacationForTarget(currentUser, userMap[e.user_id], allPositions, rbacConfig)) {
          // Nevyhazovat – klient by celou dávku opakoval; položku jen přeskočit a vrátit
          rejectedEntries.push({ user_id: e.user_id, date: _toPfx(e.date, transDB), slot: e.slot || 'ALL_DAY', status_name: reqSt.name || '' });
          continue;
        }
      }

      let slot = e.slot || 'ALL_DAY';
      let datePfx = _toPfx(e.date, transDB);
      _markConflictingRowsForDelete(e.user_id, datePfx, slot);
      calSyncEntries.push({ user_id: e.user_id, date: datePfx, slot: slot, status_id: statusId });
      let needsApproval = _isApprovalNeeded(statusId, e.user_id);
      let approvedVal = needsApproval ? APPROVAL_STATUS.PENDING : APPROVAL_STATUS.NOT_REQUIRED;

      // O(1) lookup přes předpočítaný index místo O(n) průchodu celé tabulky
      let lookupKey = e.user_id + '_' + datePfx + '_' + slot;
      let existIdx = attIndex[lookupKey] !== undefined ? attIndex[lookupKey] : -1;

      if (existIdx !== -1) {
        let existingAid = allRows[existIdx][aidIdx];
        allRows[existIdx][statIdx] = statusId;
        allRows[existIdx][noteIdx] = e.note || '';
        allRows[existIdx][apprIdx] = approvedVal;
        if (catIdx !== -1) allRows[existIdx][catIdx] = new Date().toISOString();
        if (wstIdx !== -1) allRows[existIdx][wstIdx] = _sanitizeWorkTime_(e.work_start_time) ? "'" + _sanitizeWorkTime_(e.work_start_time) : '';
        toUpdate.push({ row: existIdx + 2, values: allRows[existIdx].slice() });
        if (needsApproval) {
          pendingEntries.push({ attendance_id: existingAid, user_id: e.user_id, date: datePfx, slot: slot, status_id: statusId });
        }
      } else {
        let newAid = Utilities.getUuid();
        let newRow = headers.map(function() { return ''; });
        newRow[aidIdx]  = newAid;
        newRow[uidIdx]  = e.user_id;
        newRow[dateIdx] = "'" + datePfx;
        newRow[slotIdx] = slot;
        newRow[statIdx] = statusId;
        newRow[noteIdx] = e.note || '';
        newRow[apprIdx] = approvedVal;
        if (catIdx !== -1) newRow[catIdx] = new Date().toISOString();
        if (wstIdx !== -1) newRow[wstIdx] = _sanitizeWorkTime_(e.work_start_time) ? "'" + _sanitizeWorkTime_(e.work_start_time) : '';
        toInsert.push(newRow);
        attIndex[lookupKey] = allRows.length; // udržuj index aktuální pro případ duplicit ve vstupu
        allRows.push(newRow);
        if (needsApproval) {
          pendingEntries.push({ attendance_id: newAid, user_id: e.user_id, date: datePfx, slot: slot, status_id: statusId });
        }
      }
    }

    // Zjistit approverId jen jednou (všechny pending záznamy mají stejného schvalovatele)
    if (pendingEntries.length > 0) {
      approverId = _findApproverId();
    }

    // Zápis je cílený po řádcích. Záměrně nepřepisujeme celý ATTENDANCE sheet,
    // aby běžný autosave nikdy nemohl při chybě smazat větší část databáze.
    const updatedRows = new Set();
    toUpdate.forEach(function(item) {
      if (rowsToDelete.has(item.row - 2)) return;
      if (updatedRows.has(item.row)) return;
      sheet.getRange(item.row, 1, 1, headers.length).setValues([item.values]);
      updatedRows.add(item.row);
    });
    if (toInsert.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, toInsert.length, headers.length).setValues(toInsert);
    }
    Array.from(rowsToDelete).sort(function(a, b) { return b - a; }).forEach(function(rowIdx) {
      sheet.deleteRow(rowIdx + 2);
    });

    // --- AGRESIVNÍ SYNCHRONIZACE REZERVACÍ STOLŮ ---
    // Stav docházky po uložení se počítá z dat v paměti (allRows po úpravách + nové řádky),
    // list se nečte podruhé a rezervace se ruší jedním čtením a jedním zápisem.
    let clearedReservations = [];
    try {
      const statuses = DB.getTable(DB.getCore(), DB_SHEETS.CORE.ATTENDANCE_STATUSES);
      const deskStatusIds = statuses
        .filter(function(s) { return String(s.allows_desk_reservation).toLowerCase() === 'true'; })
        .map(function(s) { return s.status_id; });
      
      // Deduplikace affected pairs pomocí Set – O(entries) místo O(entries²)
      const affectedPairSet = new Set();
      const affectedPairs = [];
      // Jen přijaté záznamy – položky bez oprávnění se přeskočily a nesmí rušit cizí rezervace
      calSyncEntries.forEach(function(e) {
        const d = e.date;
        const k = e.user_id + '_' + d;
        if (!affectedPairSet.has(k)) {
          affectedPairSet.add(k);
          affectedPairs.push({ userId: e.user_id, date: d });
        }
      });

      // Build Set pro O(1) lookup – místo O(pairs × rows) .some() v cyklu
      const deskStatusSet = new Set(deskStatusIds.map(String));
      const hasDeskAttendance = new Set();
      const addDeskRow = function(r) {
        if (deskStatusSet.has(String(r[statIdx]))) {
          hasDeskAttendance.add(r[uidIdx] + '_' + _toPfx(r[dateIdx], transDB));
        }
      };
      allRows.forEach(function(r, ri) { if (!rowsToDelete.has(ri)) addDeskRow(r); });
      toInsert.forEach(addDeskRow);

      clearedReservations = Admin.clearUserReservationsBatch(affectedPairs.filter(function(pair) {
        return !hasDeskAttendance.has(pair.userId + '_' + pair.date);
      }));
    } catch (resErr) {
      console.error("SYNC ERROR: " + resErr.toString());
    }
    // -------------------------------------------------

    // Jediný flush těsně před uvolněním zámku – další zápis už uvidí konzistentní data
    SpreadsheetApp.flush();
    releaseLockOnce();

    // Audit a notifikace jdou do SYSTEM sešitu – zámek pro ATTENDANCE kvůli nim držet nemusíme
    _auditLog_("ATTENDANCE_SAVE_BATCH", {
      input_count: originalInputCount,
      normalized_input_count: entries.length,
      updated_count: updatedRows.size,
      inserted_count: toInsert.length,
      conflict_deleted_count: rowsToDelete.size
    }, currentUser);
    if (clearedReservations.length > 0) {
      _auditLog_("AUTO_CLEAR_RESERVATION", { count: clearedReservations.length, pairs: clearedReservations.slice(0, 50) }, currentUser);
    }

    // Vytvořit notifikaci pro schvalovatele
    if (pendingEntries.length > 0 && approverId) {
      _createVacationNotification_(approverId, currentUser.user_id, pendingEntries);
    }

    // --- CALENDAR SYNC ---
    try {
      if (typeof CalendarSync !== 'undefined' && (calSyncEntries.length > 0 || calSyncDeletes.length > 0)) {
        calSyncDeletes.forEach(function(ce) {
          CalendarSync.deletePersonalEvent(ce.user_id, ce.date, ce.slot);
          CalendarSync.deleteTeamEvent(ce.user_id, ce.date, ce.slot);
        });
        calSyncEntries.forEach(function(ce) {
          var st = statusMap[ce.status_id];
          if (!st) return;
          var targetUser = userMap[ce.user_id];
          var name = targetUser
            ? ((targetUser.first_name || '') + ' ' + (targetUser.last_name || '')).trim()
            : ce.user_id;
          CalendarSync.syncPersonalEvent(ce.user_id, ce.date, ce.slot, st.name);
          CalendarSync.syncTeamEvent(ce.user_id, ce.date, ce.slot, st, name);
        });
      }
    } catch (calErr) {
      console.error('CALENDAR SYNC ERROR: ' + calErr.toString());
    }
    // -------------------------------------------------

    return {
      success: true,
      saved: toUpdate.length + toInsert.length,
      pendingApproval: pendingEntries.length > 0,
      pendingEntries: pendingEntries,
      rejectedEntries: rejectedEntries
    };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  } finally {
    releaseLockOnce();
  }
}

/**
 * Vytvoří notifikaci pro schvalovatele dovolené.
 */
function _createVacationNotification_(approverId, requesterId, entries) {
  try {
    let msg = JSON.stringify({ requester_id: requesterId, entries: entries });
    DB.insertRow(DB.getSystem(), DB_SHEETS.SYSTEM.NOTIFICATIONS, {
      notif_id:  Utilities.getUuid(),
      user_id:   approverId,
      title:     'Žádost o dovolenou',
      message:   msg,
      type:      NOTIFICATION_TYPES.VACATION_APPROVAL_REQUEST,
      read:      'false',
      timestamp: "'" + new Date().toISOString()
    });
  } catch (e) {
    console.warn('_createVacationNotification_ error: ' + e.toString());
  }
}

/**
 * Vytvoří notifikaci pro zaměstnance (schválení/zamítnutí).
 */
function _createUserNotification_(userId, type, title, message) {
  try {
    DB.insertRow(DB.getSystem(), DB_SHEETS.SYSTEM.NOTIFICATIONS, {
      notif_id:  Utilities.getUuid(),
      user_id:   userId,
      title:     title,
      message:   message,
      type:      type,
      read:      'false',
      timestamp: "'" + new Date().toISOString()
    });
  } catch (e) {
    console.warn('_createUserNotification_ error: ' + e.toString());
  }
}

/**
 * Zpracuje rozhodnutí schvalovatele najednou — část schválí, část zamítne.
 * approvedIds = pole attendance_id ke schválení
 * rejectedIds = pole attendance_id k zamítnutí
 * Odešle jednu souhrnnou notifikaci na uživatele.
 */
function processVacationDecisions(approvedIds, rejectedIds) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, error: "Zápis právě probíhá. Zkuste to prosím znovu za okamžik." };
  // Zámek chrání jen zápis do sheetu. Navazující synchronizace kalendáře volá
  // Calendar API a trvá řádově vteřiny, proto se zámek uvolňuje ještě před ní.
  var lockReleased = false;
  function releaseLockOnce() {
    if (lockReleased) return;
    lockReleased = true;
    lock.releaseLock();
  }
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: 'Neautorizováno.' };
    if (!Auth.canApproveVacation(currentUser)) return { success: false, error: 'Nedostatečná oprávnění.' };

    approvedIds = Array.isArray(approvedIds) ? approvedIds : [];
    rejectedIds = Array.isArray(rejectedIds) ? rejectedIds : [];
    if (approvedIds.length === 0 && rejectedIds.length === 0) return { success: true };

    const transSS = DB.getTransaction();
    const sheet = transSS.getSheetByName(DB_SHEETS.TRANSACTION.ATTENDANCE);
    if (!sheet) return { success: false, error: 'ATTENDANCE sheet nenalezen.' };

    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const aidIdx  = headers.indexOf('attendance_id');
    const apprIdx = headers.indexOf('approved');
    const uidIdx  = headers.indexOf('user_id');
    const dateIdx = headers.indexOf('date');
    const slotIdx = headers.indexOf('slot');
    const statIdx = headers.indexOf('status_id');

    if ([aidIdx, apprIdx, uidIdx, dateIdx, slotIdx, statIdx].some(function(idx) { return idx === -1; })) {
      _auditLog_("VACATION_DECISION_BLOCKED", { reason: "missing_headers", headers: headers }, currentUser);
      return { success: false, error: "ATTENDANCE nemá očekávané hlavičky." };
    }

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const userMap = {};
    allUsers.forEach(function(u) { userMap[u.user_id] = u; });
    const positions = DB.getTable(DB.getCore(), DB_SHEETS.CORE.POSITIONS);
    const statuses = DB.getTable(DB.getCore(), DB_SHEETS.CORE.ATTENDANCE_STATUSES);
    const statusMap = {};
    statuses.forEach(function(s) { statusMap[Privacy.normalizeStatusId(s.status_id)] = s; });
    const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};
    const approvedSet = new Set(approvedIds);
    const rejectedSet = new Set(rejectedIds);

    // Per-user sbíráme schválené a zamítnuté záznamy pro notifikaci
    let userApproved = {};  // { uid: [date, ...] }
    let userRejected = {};  // { uid: [date, ...] }
    let approvedCount = 0;
    let rejectedCount = 0;
    let skipped = [];
    let rejectedCalendarDeletes = [];

    function getVacationDecisionSkipReason(row, targetUser) {
      if (!_canApproveVacationForTarget(currentUser, targetUser, positions, rbacConfig)) return "permission_denied";
      if (!_isVacationStatusId(row[statIdx], statusMap)) return "not_vacation_status";
      if (String(row[apprIdx]) !== APPROVAL_STATUS.PENDING) return "not_pending";
      return "";
    }

    // Řádky se sbírají a zapíšou dvěma dávkovými voláními (místo setValue po buňkách)
    const approvedRows = [];
    const rejectedRows = [];

    // --- Schválení ---
    for (let i = 1; i < data.length; i++) {
      let aid = data[i][aidIdx];
      if (!approvedSet.has(aid)) continue;
      let uid = data[i][uidIdx];
      let skipReason = getVacationDecisionSkipReason(data[i], userMap[uid]);
      if (skipReason) {
        skipped.push({ attendance_id: aid, user_id: uid, decision: "approve", reason: skipReason });
        continue;
      }
      approvedRows.push(i + 1);
      approvedCount++;
      let dateVal = data[i][dateIdx];
      let slot    = data[i][slotIdx] || 'ALL_DAY';
      let dateStr = dateVal instanceof Date
        ? Utilities.formatDate(dateVal, Session.getScriptTimeZone(), 'dd.MM.yyyy')
        : String(dateVal);
      if (slot !== 'ALL_DAY') dateStr += ' (' + slot + ')';
      if (!userApproved[uid]) userApproved[uid] = [];
      userApproved[uid].push(dateStr);
    }

    // --- Zamítnutí ---
    for (let j = 1; j < data.length; j++) {
      let aid2 = data[j][aidIdx];
      if (!rejectedSet.has(aid2)) continue;
      let uid2 = data[j][uidIdx];
      let skipReason2 = getVacationDecisionSkipReason(data[j], userMap[uid2]);
      if (skipReason2) {
        skipped.push({ attendance_id: aid2, user_id: uid2, decision: "reject", reason: skipReason2 });
        continue;
      }
      rejectedRows.push(j + 1);
      rejectedCount++;
      let dateVal2 = data[j][dateIdx];
      let slot2    = data[j][slotIdx] || 'ALL_DAY';
      rejectedCalendarDeletes.push({ user_id: uid2, date: _toPfx(dateVal2, transSS), slot: slot2 });
      let dateStr2 = dateVal2 instanceof Date
        ? Utilities.formatDate(dateVal2, Session.getScriptTimeZone(), 'dd.MM.yyyy')
        : String(dateVal2);
      if (slot2 !== 'ALL_DAY') dateStr2 += ' (' + slot2 + ')';
      if (!userRejected[uid2]) userRejected[uid2] = [];
      userRejected[uid2].push(dateStr2);
    }
    _setCellsValue_(sheet, approvedRows, apprIdx + 1, APPROVAL_STATUS.APPROVED);
    _setCellsValue_(sheet, rejectedRows, apprIdx + 1, APPROVAL_STATUS.REJECTED);

    // --- Jedna souhrnná notifikace per uživatel ---
    let allUids = Object.keys(userApproved).concat(Object.keys(userRejected))
      .filter(function(v, i, a) { return a.indexOf(v) === i; });

    allUids.forEach(function(uid) {
      let approvedDates = userApproved[uid] || [];
      let rejectedDates = userRejected[uid] || [];
      let parts = [];
      if (approvedDates.length > 0) {
        parts.push('Schváleno: ' + approvedDates.join(', '));
      }
      if (rejectedDates.length > 0) {
        parts.push('Zamítnuto: ' + rejectedDates.join(', '));
      }
      let message = parts.join(' | ');
      let hasApproved = approvedDates.length > 0;
      let hasRejected = rejectedDates.length > 0;
      let type  = hasApproved && hasRejected ? NOTIFICATION_TYPES.VACATION_APPROVED :
                  hasApproved ? NOTIFICATION_TYPES.VACATION_APPROVED : NOTIFICATION_TYPES.VACATION_REJECTED;
      let title = hasApproved && hasRejected ? 'Dovolená částečně schválena' :
                  hasApproved ? 'Dovolená schválena' : 'Dovolená zamítnuta';
      _createUserNotification_(uid, type, title, message);
    });

    // Označit schvalovací notifikace jako zpracované
    _markVacationNotifsProcessed_(allUids);

    SpreadsheetApp.flush();
    releaseLockOnce();

    try {
      if (typeof CalendarSync !== 'undefined') {
        rejectedCalendarDeletes.forEach(function(e) {
          CalendarSync.deletePersonalEvent(e.user_id, e.date, e.slot);
          CalendarSync.deleteTeamEvent(e.user_id, e.date, e.slot);
        });
      }
    } catch (calErr) {
      console.error("VACATION REJECT CALENDAR DELETE ERROR: " + calErr.toString());
    }

    _auditLog_("VACATION_DECISIONS_PROCESSED", {
      approved_count: approvedCount,
      rejected_count: rejectedCount,
      skipped_count: skipped.length,
      skipped_sample: skipped.slice(0, 20)
    }, currentUser);

    const requestedCount = approvedIds.length + rejectedIds.length;
    const processedCount = approvedCount + rejectedCount;
    if (requestedCount > 0 && processedCount === 0) {
      return {
        success: false,
        error: "Žádný z vybraných záznamů se nepodařilo schválit ani zamítnout.",
        approvedCount: approvedCount,
        rejectedCount: rejectedCount,
        skippedCount: skipped.length,
        skippedSample: skipped.slice(0, 20)
      };
    }

    return { success: true, approvedCount: approvedCount, rejectedCount: rejectedCount, skippedCount: skipped.length };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  } finally {
    releaseLockOnce();
  }
}

/**
 * Označí VACATION_APPROVAL_REQUEST notifikace pro dané zaměstnance jako přečtené.
 */
function _markVacationNotifsProcessed_(requesterIds) {
  try {
    const sheet = DB.getSystem().getSheetByName(DB_SHEETS.SYSTEM.NOTIFICATIONS);
    if (!sheet) return;
    const data = sheet.getDataRange().getValues();
    const h = data[0];
    const typeIdx = h.indexOf('type');
    const rdIdx   = h.indexOf('read');
    const msgIdx  = h.indexOf('message');
    const rows = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][typeIdx] !== NOTIFICATION_TYPES.VACATION_APPROVAL_REQUEST) continue;
      try {
        let payload = JSON.parse(data[i][msgIdx]);
        if (requesterIds.indexOf(payload.requester_id) !== -1) {
          rows.push(i + 1);
        }
      } catch (pe) { /* JSON parse error, skip */ }
    }
    _setCellsValue_(sheet, rows, rdIdx + 1, 'true');
  } catch (e) {
    console.warn('_markVacationNotifsProcessed_ error: ' + e.toString());
  }
}

/**
 * Hromadně smaže docházkové záznamy.
 */
function clearAttendanceEntries(entries) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, error: "Zápis právě probíhá. Zkuste to prosím znovu za okamžik." };
  // Zámek chrání jen zápis do sheetu. Navazující synchronizace kalendáře volá
  // Calendar API a trvá řádově vteřiny, proto se zámek uvolňuje ještě před ní.
  var lockReleased = false;
  function releaseLockOnce() {
    if (lockReleased) return;
    lockReleased = true;
    lock.releaseLock();
  }
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    if (!Array.isArray(entries)) return { success: false, error: "Neplatný požadavek na mazání." };
    if (entries.length > 100) {
      _auditLog_("ATTENDANCE_DELETE_BLOCKED", { reason: "too_many_entries", requested_count: entries.length }, currentUser);
      return { success: false, error: "Příliš mnoho záznamů k mazání najednou. Akce byla z bezpečnostních důvodů zastavena." };
    }

    const allUsers = DB.getTable(DB.getCore(), DB_SHEETS.CORE.USERS);
    const userMap = {};
    allUsers.forEach(function(u) { userMap[u.user_id] = u; });
    const positions = DB.getTable(DB.getCore(), DB_SHEETS.CORE.POSITIONS);
    const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};

    const transSS = DB.getTransaction();
    const sheet = transSS.getSheetByName(DB_SHEETS.TRANSACTION.ATTENDANCE);
    if (!sheet) return { success: true };

    const data = sheet.getDataRange().getValues();
    const h = data[0];
    const uidIdx  = h.indexOf('user_id');
    const dateIdx = h.indexOf('date');
    const slotIdx = h.indexOf('slot');

    // Množina klíčů ke smazání
    const deleteKeys = new Set();
    const calSyncDeletes = [];
    
    entries.forEach(function(e) {
      let canEdit = _canEditTargetAttendance_(currentUser, userMap[e.user_id], positions, rbacConfig);
      if (canEdit) {
        let datePfx = _toPfx(e.date, transSS);
        let slotVal = e.slot || 'ALL_DAY';
        // Safe Cleanup: Pokud mažeme celodenní (ALL_DAY) nebo explicitně vše (*), 
        // musíme vyčistit i AM/PM zbytky. V opačném případě vyčistíme konkrétní slot
        // a preventivně i případný celodenní status, který by s ním kolidoval.
        if (slotVal === '*' || slotVal === 'ALL_DAY') {
          ['ALL_DAY', 'AM', 'PM'].forEach(function(s) { deleteKeys.add(e.user_id + '_' + datePfx + '_' + s); });
        } else {
          deleteKeys.add(e.user_id + '_' + datePfx + '_' + slotVal);
          deleteKeys.add(e.user_id + '_' + datePfx + '_ALL_DAY'); // Preventivně smaž i kolidující ALL_DAY
        }
        calSyncDeletes.push({ user_id: e.user_id, date: datePfx, slot: slotVal });
      }
    });

    if (deleteKeys.size === 0) return { success: true };
    if (deleteKeys.size > 150) {
      _auditLog_("ATTENDANCE_DELETE_BLOCKED", { reason: "too_many_keys", requested_count: entries.length, delete_key_count: deleteKeys.size }, currentUser);
      return { success: false, error: "Mazání by zasáhlo příliš mnoho buněk. Akce byla zastavena." };
    }

    let rowsToDelete = [];
    for (let i = 1; i < data.length; i++) {
        let key = data[i][uidIdx] + '_' + _toPfx(data[i][dateIdx], transSS) + '_' + (data[i][slotIdx] || 'ALL_DAY');
        if (deleteKeys.has(key)) {
            rowsToDelete.push(i + 1); // 1-based pro uložení
        }
    }

    if (rowsToDelete.length > 0) {
        if (rowsToDelete.length > 150 || rowsToDelete.length >= data.length - 1) {
          _auditLog_("ATTENDANCE_DELETE_BLOCKED", { reason: "unsafe_row_count", rows_to_delete: rowsToDelete.length, total_rows: data.length - 1 }, currentUser);
          return { success: false, error: "Mazání by zasáhlo podezřele mnoho záznamů. Akce byla zastavena." };
        }

        rowsToDelete.sort(function(a, b) { return b - a; }).forEach(function(rowNo) {
          sheet.deleteRow(rowNo);
        });
        _auditLog_("ATTENDANCE_DELETE_BATCH", {
          requested_count: entries.length,
          deleted_rows: rowsToDelete.length,
          keys_sample: Array.from(deleteKeys).slice(0, 30)
        }, currentUser);
        
        // Desk Sync – zbylé řádky z paměti (data bez smazaných), rezervace dávkově
        let clearedOnDelete = [];
        try {
          const statuses = DB.getTable(DB.getCore(), DB_SHEETS.CORE.ATTENDANCE_STATUSES);
          const deskStatusSet = new Set(statuses
            .filter(function(s) { return String(s.allows_desk_reservation).toLowerCase() === 'true'; })
            .map(function(s) { return String(s.status_id); }));
          const dbUidIdx = h.indexOf('user_id');
          const dbDateIdx = h.indexOf('date');
          const dbStatIdx = h.indexOf('status_id');
          const deletedRowSet = new Set(rowsToDelete);

          const hasDeskMap = new Set();
          for (let ri = 1; ri < data.length; ri++) {
            if (deletedRowSet.has(ri + 1)) continue;
            if (deskStatusSet.has(String(data[ri][dbStatIdx]))) {
              hasDeskMap.add(data[ri][dbUidIdx] + '_' + _toPfx(data[ri][dbDateIdx], transSS));
            }
          }

          const seenPairs = new Set();
          const pairs = [];
          calSyncDeletes.forEach(function(e) {
            const k = e.user_id + '_' + e.date;
            if (hasDeskMap.has(k) || seenPairs.has(k)) return;
            seenPairs.add(k);
            pairs.push({ userId: e.user_id, date: e.date });
          });
          clearedOnDelete = Admin.clearUserReservationsBatch(pairs);
        } catch (resErr) {
          console.error("SYNC DELETE ERROR: " + resErr.toString());
        }

        SpreadsheetApp.flush();
        releaseLockOnce();
        if (clearedOnDelete.length > 0) {
          _auditLog_("AUTO_CLEAR_RESERVATION_ON_DELETE", { count: clearedOnDelete.length, pairs: clearedOnDelete.slice(0, 50) }, currentUser);
        }

        // CalendarSync
        try {
          if (typeof CalendarSync !== 'undefined') {
            calSyncDeletes.forEach(function(e) {
                if (e.slot === '*') {
                  ['ALL_DAY', 'AM', 'PM'].forEach(function(s) {
                    CalendarSync.deletePersonalEvent(e.user_id, e.date, s);
                    CalendarSync.deleteTeamEvent(e.user_id, e.date, s);
                  });
                } else {
                  CalendarSync.deletePersonalEvent(e.user_id, e.date, e.slot);
                  CalendarSync.deleteTeamEvent(e.user_id, e.date, e.slot);
                }
            });
          }
        } catch (calErr) {
          console.error("CALENDAR DELETE SYNC ERROR: " + calErr.toString());
        }
    }
    
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  } finally {
    releaseLockOnce();
  }
}
/**
 * Vrátí ID uživatelů aktivních v posledních 10 minutách, jejichž data smí aktuální uživatel vidět.
 * Stejná pravidla jako dřívější online seznam v getDailyStats.
 * @param {Object[]} allUsers - Tabulka USERS (už načtená v rámci requestu).
 * @returns {string[]}
 */
function _getOnlineUserIds_(allUsers) {
  const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};
  const lastActive = _getLastActiveMap_(allUsers);
  const nowMs = Date.now();
  return allUsers.filter(function(u) {
    if (u.active === 'false' || !lastActive[u.user_id]) return false;
    const diffMs = nowMs - new Date(lastActive[u.user_id]).getTime();
    if (!(diffMs > 0 && diffMs / 1000 / 60 < 10)) return false;
    return Auth.canAccessUserData(u, rbacConfig);
  }).map(function(u) { return u.user_id; });
}

/** Klíč CacheService s časem poslední aktivity uživatele (přesný, každý heartbeat). */
const LAST_ACTIVE_CACHE_PREFIX_ = 'la_';
/** Klíč CacheService, který brání častému zápisu last_active do USERS. */
const LAST_ACTIVE_WRITE_PREFIX_ = 'law_';
/** Jak dlouho drží cache čas aktivity (sekundy). Online stav potřebuje 10 min, log bere
 *  starší hodnoty z USERS (zapsané nejvýš před 30 min). Krátké TTL šetří limit script cache. */
const LAST_ACTIVE_CACHE_TTL_S_ = 30 * 60;
/** Jak často se last_active zapisuje do listu USERS (sekundy). */
const LAST_ACTIVE_WRITE_INTERVAL_S_ = 30 * 60;

/**
 * Vrátí mapu user_id → ISO čas poslední aktivity. Přednost má hodnota z CacheService
 * (zapisuje se při každém heartbeatu), jinak se použije last_active z USERS
 * (zapisuje se nejvýš jednou za 30 minut).
 * @param {Object[]} allUsers - Tabulka USERS.
 * @returns {Object<string, string>}
 */
function _getLastActiveMap_(allUsers) {
  let cached = {};
  try {
    cached = CacheService.getScriptCache().getAll(allUsers.map(function(u) { return LAST_ACTIVE_CACHE_PREFIX_ + u.user_id; }));
  } catch (e) {
    console.warn('_getLastActiveMap_: cache nedostupná: ' + e);
  }
  const map = {};
  allUsers.forEach(function(u) {
    const fromCache = cached[LAST_ACTIVE_CACHE_PREFIX_ + u.user_id];
    if (fromCache || u.last_active) map[u.user_id] = fromCache || u.last_active;
  });
  return map;
}

/**
 * Aktualizuje aktivitu uživatele (heartbeat).
 */
function updateUserActivity() {
  // Verze se vrací s každým heartbeatem, aby prohlížeč poznal, že běží na starém
  // kódu (načtené HTML se samo neaktualizuje) – nestojí to žádný request navíc.
  // Navíc se vrací seznam online uživatelů (dřív samostatné getDailyStats).
  const deployedVersion = typeof APP_VERSION !== 'undefined' ? APP_VERSION : '';
  try {
    const user = Auth.getCurrentUser();
    if (!user) return { success: false, version: deployedVersion };

    const coreSS = DB.getCore();
    const allUsers = DB.getTable(coreSS, DB_SHEETS.CORE.USERS); // už načteno v getCurrentUser
    const now = new Date().toISOString();
    let cache = null;
    let throttled = false;
    // Přesný čas aktivity jde do cache; list USERS se zapisuje nejvýš jednou za 30 min
    try {
      cache = CacheService.getScriptCache();
      cache.put(LAST_ACTIVE_CACHE_PREFIX_ + user.user_id, now, LAST_ACTIVE_CACHE_TTL_S_);
      throttled = !!cache.get(LAST_ACTIVE_WRITE_PREFIX_ + user.user_id);
    } catch (cacheErr) {
      // Bez cache zapsat rovnou do USERS, ať online stav i log fungují dál
      console.warn('updateUserActivity: cache nedostupná: ' + cacheErr);
      cache = null;
    }

    if (!throttled) {
      const sheet = coreSS.getSheetByName(DB_SHEETS.CORE.USERS);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const uidIdx = headers.indexOf('user_id');
      const actIdx = headers.indexOf('last_active');
      if (uidIdx === -1 || actIdx === -1) return { success: false, version: deployedVersion };

      // Řádek z už načtené tabulky; ověřit, že na něm opravdu je tento uživatel
      let row = allUsers.indexOf(user) + 2;
      if (row < 2 || String(sheet.getRange(row, uidIdx + 1).getValue()) !== String(user.user_id)) {
        const ids = sheet.getRange(2, uidIdx + 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
        row = ids.findIndex(function(r) { return String(r[0]) === String(user.user_id); }) + 2;
      }
      if (row >= 2) {
        // Apostrof = uložit jako text (Sheets by ISO řetězec převedl na datum)
        sheet.getRange(row, actIdx + 1).setValue("'" + now);
        if (cache) {
          try { cache.put(LAST_ACTIVE_WRITE_PREFIX_ + user.user_id, '1', LAST_ACTIVE_WRITE_INTERVAL_S_); } catch (e) { /* další heartbeat zapíše znovu */ }
        }
      }
    }

    const online = _getOnlineUserIds_(allUsers);
    if (online.indexOf(user.user_id) === -1) online.push(user.user_id);
    return { success: true, version: deployedVersion, online: online };
  } catch (e) {
    return { success: false, error: _clientError_(e), version: deployedVersion };
  }
}

/**
 * Získá statistiky pro daný den.
 */
function getDailyStats(dateStr) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };

    const coreSS = DB.getCore();
    const transSS = DB.getTransaction();
    
    const date = dateStr ? new Date(dateStr) : new Date();
    const isoDate = _toPfx(date, transSS);
    
    const allUsers = DB.getTable(coreSS, DB_SHEETS.CORE.USERS);
    const allAttendance = DB.getTable(transSS, DB_SHEETS.TRANSACTION.ATTENDANCE);
    const statuses = Privacy.ensureFallbackMaskStatus(DB.getTable(coreSS, DB_SHEETS.CORE.ATTENDANCE_STATUSES));
    const positions = DB.getTable(coreSS, DB_SHEETS.CORE.POSITIONS);
    const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};
    const privacyCtx = Privacy.createContext({
      viewer: currentUser,
      positions: positions,
      statuses: statuses,
      rbacConfig: rbacConfig
    });
    
    const dayAttendance = allAttendance.filter(a => {
        if (_isRejectedAttendance(a)) return false;
        const dStr = _toPfx(a.date, transSS);
        return dStr === isoDate;
    });

    const activeUsers = allUsers.filter(function(u) {
      if (u.active === 'false') return false;
      return Auth.canAccessUserData(u, rbacConfig);
    });
    const now = new Date();
    const onlineThresholdMinutes = 10;

    // Statusy do mapy pro O(1) lookup
    const statusMap = {};
    statuses.forEach(s => statusMap[s.status_id] = s);

    // Docházka dne do mapy user_id → záznamy pro O(1) lookup místo O(n×m)
    const attByUser = {};
    dayAttendance.forEach(a => {
      if (!attByUser[a.user_id]) attByUser[a.user_id] = [];
      attByUser[a.user_id].push(a);
    });
    
    const stats = {
      date: isoDate,
      namedDay: CalendarData.getNamedDay(date),
      online: [],
      totalCount: activeUsers.length,
      unfilled: [],
      kancelar: [],
      homeoffice: [],
      dovolena: [],
      ostatni: []
    };
    
    const lastActiveMap = _getLastActiveMap_(allUsers);
    activeUsers.forEach(u => {
      // Online status (last_active v posledních 10 min; čas z cache, USERS se zapisuje řidčeji)
      if (lastActiveMap[u.user_id]) {
        const lastActive = new Date(lastActiveMap[u.user_id]);
        // Srovnání ISO řetězců nebo Date objektů - zajistíme robustnost
        const diffMs = now.getTime() - lastActive.getTime();
        if (diffMs > 0 && diffMs / 1000 / 60 < onlineThresholdMinutes) {
          stats.online.push(u.first_name + " " + u.last_name);
        }
      }
      
      const userAtt = attByUser[u.user_id] || [];
      if (userAtt.length === 0) {
        stats.unfilled.push(u.first_name + " " + u.last_name);
        return;
      }
      
      const primaryRaw = userAtt.find(a => a.slot === 'ALL_DAY') || userAtt.find(a => a.slot === 'AM') || userAtt[0];
      const primary = Privacy.prepareAttendanceEntry(primaryRaw, u, privacyCtx);
      const status = statusMap[primary.status_id];
      if (!status) {
        stats.unfilled.push(u.first_name + " " + u.last_name);
        return;
      }
      
      const fullName = u.first_name + " " + u.last_name;
      const sKind = String(status.status_kind || "NORMAL").toUpperCase();
      const isVacation = String(status.is_vacation) === "true";
      const isDeskOffice = String(status.allows_desk_reservation) === "true";
      const sCat = (status.category || "").trim();
      const color = status.color || "#94a3b8";

      const item = { name: fullName, status: status.name, color: color, category: status.category || "Ostatní" };

      if (sKind === "MASK") {
        stats.ostatni.push(item);
      } else if (isDeskOffice) {
        stats.kancelar.push(item);
      } else if (isVacation) {
        stats.dovolena.push(item);
      } else if (sCat === "Práce") {
        stats.homeoffice.push(item);
      } else {
        stats.ostatni.push(item);
      }
    });
    
    return { success: true, stats: stats };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Uloží nebo aktualizuje událost v plánovači s kontrolou oprávnění.
 */
function savePlannerEvent(event) {
  try {
    const user = Auth.getCurrentUser();
    if (!user) throw new Error("Uživatel nenalezen.");

    const coreSS = DB.getCore();
    const transSS = DB.getTransaction();
    const memberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    
    const membership = memberships.find(m => String(m.group_id) === String(event.group_id) && String(m.user_id) === String(user.user_id));
    if (!membership) throw new Error("Nemáte přístup k této plánovací skupině.");
    
    if (membership.permission === 'VIEW') throw new Error("K této skupině máte pouze právo náhledu.");

    const sheetName = DB_SHEETS.TRANSACTION.PLANNER_EVENTS;
    
    // Záchrana DB: oprava hlaviček pro události
    const evSheet = transSS.getSheetByName(sheetName);
    if (evSheet) {
      let lc = Math.max(1, evSheet.getLastColumn());
      let heads = evSheet.getRange(1, 1, 1, lc).getValues()[0];
      if (heads.indexOf("description") === -1 || heads.indexOf("group_id") === -1) {
        if (typeof Setup !== 'undefined' && Setup.setHeaders) {
          Setup.setHeaders(evSheet, sheetName);
        }
      }
    }
    
    if (!event.event_id) {
       // Vytvoření nové události
       event.user_id = user.user_id;
       event.event_id = Utilities.getUuid();
       DB.insertRow(transSS, sheetName, event);
    } else {
       // Aktualizace stávající
       const all = DB.getTable(transSS, sheetName);
       const idx = all.findIndex(e => e.event_id === event.event_id);
       if (idx === -1) throw new Error("Událost nenalezena.");
       
       const existing = all[idx];
       
       // Oprávnění se posuzuje podle skupiny, do které událost skutečně patří,
       // ne podle group_id poslaného klientem.
       const exMembership = memberships.find(m => String(m.group_id) === String(existing.group_id) && String(m.user_id) === String(user.user_id));
       if (!exMembership || exMembership.permission === 'VIEW') throw new Error("Nemáte přístup k této plánovací skupině.");
       
       // Kontrola oprávnění pro editaci
       // WRITE: může editovat jen své události
       // ADMIN: může editovat vše
       if (exMembership.permission === 'WRITE' && String(existing.user_id) !== String(user.user_id)) {
          throw new Error("Nemáte oprávnění upravovat cizí události.");
       }
       
       // Skupinu, autora ani ID události nelze úpravou změnit
       event.group_id = existing.group_id;
       event.user_id = existing.user_id;
       event.event_id = existing.event_id;
       const fixed = { event_id: existing.event_id, user_id: existing.user_id, group_id: existing.group_id };
       const sheet = transSS.getSheetByName(sheetName);
       const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
       const rowValues = headers.map(h => fixed[h] !== undefined ? fixed[h] : (event[h] || ""));
       // Řádek se hledá podle event_id až pod zámkem – jiný request mohl mezitím mazat řádky
       _withScriptLock_(function() {
         const idCol = headers.indexOf('event_id') + 1;
         const ids = sheet.getRange(2, idCol, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
         const r = ids.findIndex(x => String(x[0]) === String(existing.event_id));
         if (r === -1) throw new Error("Událost nenalezena.");
         sheet.getRange(r + 2, 1, 1, headers.length).setValues([rowValues]);
       });
    }
    // --- CALENDAR SYNC ---
    try {
      if (typeof CalendarSync !== 'undefined') {
        var groups = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUPS);
        var grp = groups.find(function(g) { return String(g.group_id) === String(event.group_id); });
        CalendarSync.syncPlannerEvent(
          event.event_id,
          event.group_id,
          event.date,
          event.description || '',
          grp ? grp.name : ''
        );
      }
    } catch (calErr) {
      console.error('CALENDAR PLANNER SYNC ERROR: ' + calErr.toString());
    }
    // -------------------------------------------------

    // Klient si událost aktualizuje lokálně – nemusí znovu načítat celou aplikaci
    return { success: true, event_id: event.event_id, event: event };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Smaže událost z plánovače s kontrolou oprávnění.
 */
function deletePlannerEvent(eventId) {
  try {
    const user = Auth.getCurrentUser();
    if (!user) throw new Error("Neautorizováno.");
    const transSS = DB.getTransaction();
    const coreSS = DB.getCore();
    const sheetName = DB_SHEETS.TRANSACTION.PLANNER_EVENTS;
    const all = DB.getTable(transSS, sheetName);
    const idx = all.findIndex(e => e.event_id === eventId);
    if (idx === -1) return { success: true };
    
    const existing = all[idx];
    const memberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    const membership = memberships.find(m => String(m.group_id) === String(existing.group_id) && String(m.user_id) === String(user.user_id));
    
    if (!membership || membership.permission === 'VIEW') throw new Error("Nedostatečná oprávnění ke smazání.");
    
    if (membership.permission === 'WRITE' && String(existing.user_id) !== String(user.user_id)) {
       throw new Error("Nemáte oprávnění mazat cizí události.");
    }

    // --- CALENDAR SYNC (před smazáním, dokud existuje existing) ---
    try {
      if (typeof CalendarSync !== 'undefined') {
        CalendarSync.removePlannerEvent(existing.event_id, existing.group_id);
      }
    } catch (calErr) {
      console.error('CALENDAR PLANNER DELETE SYNC ERROR: ' + calErr.toString());
    }
    // -------------------------------------------------

    _withScriptLock_(function() {
      const evSheet = transSS.getSheetByName(sheetName);
      const idCol = evSheet.getRange(1, 1, 1, evSheet.getLastColumn()).getValues()[0].indexOf('event_id');
      _deleteRowsWhere_(evSheet, r => String(r[idCol]) === String(eventId));
    });
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vytvoří novou plánovací skupinu a přidá členy.
 */
function createPlannerGroup(data) {
  try {
    const user = Auth.getCurrentUser();
    if (!user) throw new Error("Uživatel nenalezen.");
    _requireValidName_(data.name, 'Název planneru');

    // Oprávnění k vytvoření (např. ADMIN nebo vedoucí)
    const coreSS = DB.getCore();
    const orgRole = _resolveOrgRole(user, DB.getTable(coreSS, DB_SHEETS.CORE.POSITIONS));
    const isUpdate = !!data.group_id;
    // Úpravu existující skupiny řídí členství s právem ADMIN (níže), ne oprávnění zakládat
    const canCreate = Auth.hasAdminAccess(user) || ['SECTION_LEADER', 'DEPT_LEADER'].includes(orgRole);
    if (!isUpdate && !canCreate) throw new Error("Nemáte oprávnění vytvářet plánovací skupiny.");

    // Barva se vkládá do stylů v klientu – povolit jen #rrggbb (výstup <input type="color">)
    const color = /^#[0-9a-fA-F]{6}$/.test(String(data.color || '')) ? data.color : 'default';
    const groupId = isUpdate ? data.group_id : Utilities.getUuid();

    // Kontrola oprávnění pro update (musí být admin skupiny) – ještě před úpravou kalendáře
    if (isUpdate) {
        const memberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
        const mem = memberships.find(m => String(m.group_id) === String(groupId) && String(m.user_id) === String(user.user_id));
        if (!mem || mem.permission !== 'ADMIN') throw new Error("Ke změně planneru potřebujete práva SPRÁVCE.");
    }
    
    // Záchrana DB: Pokud Google Tabulka fyzicky nemá sloupečky v hlavičce
    const pgSheet = coreSS.getSheetByName(DB_SHEETS.CORE.PLANNER_GROUPS);
    if (pgSheet) {
      let lc = Math.max(1, pgSheet.getLastColumn());
      let heads = pgSheet.getRange(1, 1, 1, lc).getValues()[0];
      if (heads.indexOf("color") === -1) {
        pgSheet.getRange(1, ++lc).setValue("color").setFontWeight("bold");
      }
      if (heads.indexOf("calendar_id") === -1) {
        pgSheet.getRange(1, ++lc).setValue("calendar_id").setFontWeight("bold");
      }
    }

    // Vytvořit/získat Google Kalendář pro skupinu
    const calId = CalendarSync._getOrCreateGroupCalendar(groupId, data.name, color);
    
    if (isUpdate) {
        const allGroups = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUPS);
        const idxGroup = allGroups.findIndex(g => String(g.group_id) === String(groupId));
        if (idxGroup !== -1) {
            const rowNumber = idxGroup + 2;
            const headers = pgSheet.getRange(1, 1, 1, pgSheet.getLastColumn()).getValues()[0];
            const updatedGroup = { ...allGroups[idxGroup], name: data.name, color: color, calendar_id: calId };
            const rowValues = headers.map(h => updatedGroup[h] !== undefined ? updatedGroup[h] : "");
            pgSheet.getRange(rowNumber, 1, 1, headers.length).setValues([rowValues]);
        }
        
    } else {
        // Založení nového
        const group = {
          group_id: groupId,
          name: data.name,
          description: data.description || "",
          active: "true",
          color: color,
          calendar_id: calId
        };
        DB.insertRow(coreSS, DB_SHEETS.CORE.PLANNER_GROUPS, group);
    }
    
    // Záchrana DB: Pokud Google Tabulka fyzicky nemá sloupeček 'permission' v hlavičce, databáze při zápisu hodnotu ignoruje.
    const planMemSheet = coreSS.getSheetByName(DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    if (planMemSheet) {
      let lc = Math.max(1, planMemSheet.getLastColumn());
      let heads = planMemSheet.getRange(1, 1, 1, lc).getValues()[0];
      if (heads.indexOf("permission") === -1) {
        planMemSheet.getRange(1, lc + 1).setValue("permission");
      }
    }

    // Zpracování členů a explicitně vložit/updatovat zakladatele
    const members = data.members || [];
    const hasOtherAdmin = members.some(m => String(m.user_id) !== String(user.user_id) && (m.permission || '').toString().toUpperCase() === 'ADMIN');

    // Smazání starých členů a vložení nových pod jedním zámkem – souběžná úprava jinak
    // vytvoří duplicitní členství a pád mezi kroky nechá skupinu bez správce
    _withScriptLock_(function() {
    if (isUpdate) {
      const memSheet = coreSS.getSheetByName(DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
      _deleteRowsWhere_(memSheet, r => String(r[0]) === String(groupId));
      DB.clearCache(DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    }
    let callerFoundInList = false;

    if (members.length > 0) {
      members.forEach(m => {
        let perm = m.permission || 'VIEW';
        
        // Pokud je to volající
        if (String(m.user_id) === String(user.user_id)) {
            callerFoundInList = true;
            // Pokud není jiný admin, musí tento zůstat ADMINem (aby skupina nezůstala bez správce)
            if (!hasOtherAdmin) {
                perm = 'ADMIN';
            }
        }
        
        DB.insertRow(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS, {
          group_id: groupId,
          user_id: m.user_id,
          permission: perm
        });
      });
    }
    
    // Pokud volající nebyl v seznamu (např. se smazal) a není tam jiný admin, automaticky ho vrátíme jako ADMINa
    if (!callerFoundInList && !hasOtherAdmin) {
      DB.insertRow(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS, {
        group_id: groupId,
        user_id: user.user_id,
        permission: 'ADMIN'
      });
    }
    }, 20000);

    return { success: true, group_id: groupId };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Smaže celou plánovací skupinu (pokud je zakladatel/ADMIN).
 */
function deletePlannerGroup(groupId) {
  try {
    const user = Auth.getCurrentUser();
    if (!user) throw new Error("Neautorizováno.");
    
    const coreSS = DB.getCore();
    const transSS = DB.getTransaction();
    
    // Check permission - pouze ADMIN
    const memberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    const m = memberships.find(m => String(m.group_id) === String(groupId) && String(m.user_id) === String(user.user_id));
    if (!m || m.permission !== 'ADMIN') throw new Error("Ke smazání Planneru potřebujete práva SPRÁVCE.");
    
    // Získat kalendář a smazat ho
    const allGroups = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUPS);
    const targetGroup = allGroups.find(g => String(g.group_id) === String(groupId));
    if (targetGroup && targetGroup.calendar_id) {
        try {
            const cal = CalendarApp.getCalendarById(targetGroup.calendar_id);
            if (cal) cal.deleteCalendar();
        } catch(e) {
            console.warn('deletePlannerGroup – smazání kalendáře selhalo: ' + e);
        }
    }
    
    // Smazat skupinu, členství a události – pod zámkem, po blocích odspodu
    _withScriptLock_(function() {
      const pgSheet = coreSS.getSheetByName(DB_SHEETS.CORE.PLANNER_GROUPS);
      _deleteRowsWhere_(pgSheet, r => String(r[0]) === String(groupId));

      const memSheet = coreSS.getSheetByName(DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
      _deleteRowsWhere_(memSheet, r => String(r[0]) === String(groupId));

      const evSheet = transSS.getSheetByName(DB_SHEETS.TRANSACTION.PLANNER_EVENTS);
      if (evSheet && evSheet.getLastRow() > 0) {
        const gIdIdx = evSheet.getRange(1, 1, 1, evSheet.getLastColumn()).getValues()[0].indexOf("group_id");
        if (gIdIdx !== -1) _deleteRowsWhere_(evSheet, r => String(r[gIdIdx]) === String(groupId));
      }
    });
    DB.clearCache(DB_SHEETS.CORE.PLANNER_GROUPS);
    DB.clearCache(DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    DB.clearCache(DB_SHEETS.TRANSACTION.PLANNER_EVENTS);
    
    return { success: true };
  } catch (e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Získá všechny členy konkrétní plánovací skupiny (pro účely editace zakladatelem).
 */
function getPlannerGroupMembers(groupId) {
  try {
    const user = Auth.getCurrentUser();
    if (!user) throw new Error("Neautorizováno.");
    const coreSS = DB.getCore();
    const memberships = DB.getTable(coreSS, DB_SHEETS.CORE.PLANNER_GROUP_MEMBERS);
    
    // Kontrola - vracet jen když je user ADMIN
    const myMem = memberships.find(m => String(m.group_id) === String(groupId) && String(m.user_id) === String(user.user_id));
    if (!myMem || myMem.permission !== 'ADMIN') throw new Error("Nemáte oprávnění prohlížet tuto skupinu.");
    
    const groupMembers = memberships.filter(m => String(m.group_id) === String(groupId)).map(m => {
        return { user_id: m.user_id, permission: m.permission };
    });
    
    return { success: true, members: groupMembers };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Sestaví kompletní (nestránkovaný) log docházky úseku aktuálního uživatele,
 * seřazený podle created_at DESC. Sdíleno mezi getAttendanceLog a exportem.
 */
function _buildAttendanceLogEntries_(currentUser) {
  const coreDb = DB.getCore();
  const allUsers = DB.getTable(coreDb, DB_SHEETS.CORE.USERS);
  const allStatuses = Privacy.ensureFallbackMaskStatus(DB.getTable(coreDb, DB_SHEETS.CORE.ATTENDANCE_STATUSES));
  const positions = DB.getTable(coreDb, DB_SHEETS.CORE.POSITIONS);
  const rbacConfig = Admin.getRbacConfig ? Admin.getRbacConfig() : {};
  const privacyCtx = Privacy.createContext({
    viewer: currentUser,
    positions: positions,
    statuses: allStatuses,
    rbacConfig: rbacConfig
  });

  // Uživatelé ve stejném úseku - jen reálně aktivní (active='true' a zároveň bez
  // proběhlého date_end, stejná logika jako "neaktivní" badge v administraci uživatelů)
  const sectionId = currentUser.section_id;
  const sectionUserMap = {};
  const sectionUserObjMap = {};
  allUsers.forEach(function(u) {
    // Stejná kontrola oprávnění jako kalendář (view_attendance_scope)
    if (u.section_id === sectionId && _isUserActiveNow(u) && Auth.canAccessUserData(u, rbacConfig)) {
      u.org_role = _resolveOrgRole(u, positions);
      sectionUserMap[u.user_id] = u.first_name + ' ' + u.last_name;
      sectionUserObjMap[u.user_id] = u;
    }
  });

  // Mapa statusů pro enrichment
  const statusMap = {};
  allStatuses.forEach(function(s) {
    statusMap[s.status_id] = { name: s.name || s.status_id, color: s.color || '#94a3b8', icon: s.icon || '' };
  });

  // Načti ATTENDANCE sheet
  const transDB = DB.getTransaction();
  const sheet = transDB.getSheetByName(DB_SHEETS.TRANSACTION.ATTENDANCE);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const aidIdx  = headers.indexOf('attendance_id');
  const uidIdx  = headers.indexOf('user_id');
  const dateIdx = headers.indexOf('date');
  const statIdx = headers.indexOf('status_id');
  const slotIdx = headers.indexOf('slot');
  const catIdx  = headers.indexOf('created_at');
  const noteIdx = headers.indexOf('note');

  const allRows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();

  // Filtruj jen uživatele z úseku a enrichni. Kanonizace + maskování statusu i poznámky
  // jde přes Privacy.prepareAttendanceEntry - stejnou funkci jako getMonthAttendance pro
  // kalendář, aby se log choval naprosto shodně (stejný status maskovaný = stejná poznámka skrytá).
  var logEntries = [];
  allRows.forEach(function(r) {
    var uid = r[uidIdx];
    if (!sectionUserMap[uid]) return;
    var createdAt = catIdx !== -1 ? r[catIdx] : '';
    var prepared = Privacy.prepareAttendanceEntry({
      status_id: r[statIdx],
      note: noteIdx !== -1 ? (r[noteIdx] || '') : ''
    }, sectionUserObjMap[uid], privacyCtx);
    var statusId = prepared.status_id;
    logEntries.push({
      attendance_id: r[aidIdx],
      user_id: uid,
      user_name: sectionUserMap[uid],
      date: _toPfx(r[dateIdx], transDB),
      status_id: statusId,
      status_name: (statusMap[statusId] || {}).name || statusId,
      status_color: (statusMap[statusId] || {}).color || '#94a3b8',
      status_icon: (statusMap[statusId] || {}).icon || '',
      slot: r[slotIdx] || 'ALL_DAY',
      note: prepared.note || '',
      created_at: createdAt ? String(createdAt) : ''
    });
  });

  // Seřaď podle created_at DESC (záznamy bez timestampu na konec)
  logEntries.sort(function(a, b) {
    if (!a.created_at && !b.created_at) return 0;
    if (!a.created_at) return 1;
    if (!b.created_at) return -1;
    return b.created_at.localeCompare(a.created_at);
  });

  return logEntries;
}

/**
 * Vrátí log docházkových záznamů pro celý úsek (section) aktuálního uživatele.
 * Seřazeno podle created_at DESC. Vrací max 500 záznamů.
 * @param {number} offset - kolik záznamů přeskočit (pro stránkování)
 * @return {{ success: boolean, entries: Array, hasMore: boolean }}
 */
function getAttendanceLog(offset) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };

    const logEntries = _buildAttendanceLogEntries_(currentUser);

    // Stránkování
    var startIdx = offset || 0;
    var pageSize = 500;
    var page = logEntries.slice(startIdx, startIdx + pageSize);
    var hasMore = (startIdx + pageSize) < logEntries.length;

    return { success: true, entries: page, hasMore: hasMore, total: logEntries.length };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Aplikuje filtr uživatelů/statusů/data na pole log záznamů. Sdíleno mezi
 * exportAttendanceLogToSheet a getFilteredAttendanceLog, aby obě místa filtrovala shodně.
 */
function _filterLogEntries(entries, filters) {
  filters = filters || {};
  const userIds = Array.isArray(filters.userIds) ? filters.userIds : [];
  const statusIds = Array.isArray(filters.statusIds) ? filters.statusIds : [];
  const dateFrom = filters.dateFrom || '';
  const dateTo = filters.dateTo || '';
  return entries.filter(function(e) {
    if (userIds.length && userIds.indexOf(e.user_id) === -1) return false;
    if (statusIds.length && statusIds.indexOf(e.status_id) === -1) return false;
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo && e.date > dateTo) return false;
    return true;
  });
}

/**
 * Vrátí VŠECHNY záznamy logu docházky odpovídající filtru (nezávisle na stránkování
 * getAttendanceLog) - používá se, když je v Logu docházky aktivní filtr, aby výsledek
 * odpovídal celé databázi, ne jen aktuálně načtené stránce na klientovi.
 */
function getFilteredAttendanceLog(filters) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };

    const filtered = _filterLogEntries(_buildAttendanceLogEntries_(currentUser), filters);
    const displayCap = 1000;
    const truncated = filtered.length > displayCap;
    const entries = truncated ? filtered.slice(0, displayCap) : filtered;

    return { success: true, entries: entries, total: filtered.length, truncated: truncated };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Exportuje log docházky (respektuje aktivní filtry uživatele/statusu/data)
 * do nově vytvořeného Google Sheets a vrátí jeho URL.
 */
function exportAttendanceLogToSheet(filters) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };

    var logEntries = _filterLogEntries(_buildAttendanceLogEntries_(currentUser), filters);

    if (logEntries.length === 0) {
      return { success: false, error: "Žádné záznamy neodpovídají zadaným filtrům." };
    }

    const slotLabels = { 'ALL_DAY': 'Celý den', 'AM': 'Dopoledne', 'PM': 'Odpoledne' };
    const dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd_HH-mm");
    const ss = SpreadsheetApp.create('Log docházky export ' + dateStr);
    const sheet = ss.getSheets()[0];
    sheet.setName('Log docházky');

    const rows = [['Čas uložení', 'Uživatel', 'Datum', 'Status', 'Slot', 'Poznámka']];
    logEntries.forEach(function(e) {
      rows.push([
        e.created_at ? new Date(e.created_at) : '',
        _asSheetText_(e.user_name),
        e.date,
        _asSheetText_(e.status_name),
        slotLabels[e.slot] || e.slot,
        _asSheetText_(e.note)
      ]);
    });
    sheet.getRange(1, 1, rows.length, 6).setValues(rows);
    sheet.getRange(1, 1, 1, 6).setFontWeight('bold');
    sheet.getRange(2, 1, rows.length - 1, 1).setNumberFormat('dd.mm.yyyy hh:mm:ss');
    sheet.autoResizeColumns(1, 6);
    sheet.setFrozenRows(1);

    // 1) Vždy přesunout export do složky vedle core databáze (konzistentně se zálohami
    // v Backup.gs) - jednotné, přehledné místo, kde admin najde historii všech exportů.
    try {
      const coreId = DB.getCore().getId();
      const parentFolder = DriveApp.getFileById(coreId).getParents().next();
      var exportFolder;
      var folders = parentFolder.getFoldersByName("Exporty Docházky");
      if (folders.hasNext()) {
        exportFolder = folders.next();
      } else {
        exportFolder = parentFolder.createFolder("Exporty Docházky");
      }
      const file = DriveApp.getFileById(ss.getId());
      exportFolder.addFile(file);
      DriveApp.getRootFolder().removeFile(file);
    } catch (moveErr) {
      console.warn('exportAttendanceLogToSheet: přesun do složky selhal (export samotný proběhl):', moveErr);
    }

    // 2) Web app běží jako USER_DEPLOYING (appsscript.json), takže soubor vznikne pod účtem
    // nasazujícího admina. Explicitně ho nasdílíme uživateli, který export spustil - rychlejší
    // než převod vlastnictví (samostatné Drive API volání navíc), soubor je pro něj plně
    // editovatelný, jen technicky zůstává pod admin účtem.
    if (currentUser.email) {
      try {
        ss.addEditor(currentUser.email);
      } catch (shareErr) {
        console.warn('exportAttendanceLogToSheet: sdílení s uživatelem selhalo:', shareErr);
      }
    }

    return { success: true, url: ss.getUrl(), count: logEntries.length };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vrátí log aktivity všech uživatelů (last_active).
 * Pouze pro roli SUPERADMIN.
 */
function getUserActivityLog(offset) {
  try {
    const currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: "Neautorizováno." };
    
    // Pouze SUPERADMIN
    if (currentUser.system_role !== ROLES.SYSTEM.SUPERADMIN) {
      return { success: false, error: "Nedostatečná oprávnění. Vyžadována role SUPERADMIN." };
    }

    const coreDb = DB.getCore();
    const allUsers = DB.getTable(coreDb, DB_SHEETS.CORE.USERS);
    const depts = DB.getTable(coreDb, DB_SHEETS.CORE.DEPARTMENTS);
    const deptMap = {};
    depts.forEach(function(d) { deptMap[d.department_id] = d.name; });

    // Filtruj uživatele s aktivitou (čas z cache je přesnější než zápis v USERS)
    var lastActive = _getLastActiveMap_(allUsers);
    var logEntries = [];
    allUsers.forEach(function(u) {
      if (!lastActive[u.user_id]) return;
      logEntries.push({
          user_id: u.user_id,
          user_name: (u.first_name || '') + ' ' + (u.last_name || ''),
          email: u.email,
          dept_name: deptMap[u.department_id] || u.department_id || '—',
          last_active: String(lastActive[u.user_id])
      });
    });

    // Seřaď podle last_active DESC
    logEntries.sort(function(a, b) {
      return b.last_active.localeCompare(a.last_active);
    });

    // Stránkování
    var startIdx = offset || 0;
    var pageSize = 500;
    var page = logEntries.slice(startIdx, startIdx + pageSize);
    var hasMore = (startIdx + pageSize) < logEntries.length;

    return { success: true, entries: page, hasMore: hasMore, total: logEntries.length };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Uloží marketingové kampaně (KT, pondělí, čtvrtek). Pouze ADMIN a SUPERADMIN.
 */
function updateMarketingWeeks(rows) {
  try {
    return Admin.updateMarketingWeeks(rows);
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

// ─── GDPR PURGE ──────────────────────────────────────────────────────────────

function adminRunPurgeAnalysis() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.analyze() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminGetPendingPurge() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.getPending() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminCancelPurge() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.cancelPending() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminExecutePurge(purgeId) {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.execute(purgeId) };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminGetPurgeLog() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.getLog() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminGetAutoPurgeSetting() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.getAutoPurgeSetting() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminSetAutoPurgeSetting(enabled) {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Purge.setAutoPurgeSetting(enabled) };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminGetTriggersStatus() {
  try {
    Auth.requireSystemAdmin_();
    return { success: true, data: Backup.getTriggersStatus() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

function adminSetupSystemTriggers() {
  try {
    Auth.requireSystemAdmin_();
    Backup.setupTriggers();
    return { success: true, data: Backup.getTriggersStatus() };
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}

/**
 * Vyčistí osiřelé kalendáře (existují v Google, ale nemají záznam v DB).
 * Pouze ADMIN a SUPERADMIN.
 */
function cleanupOrphanedCalendars() {
  try {
    var currentUser = Auth.getCurrentUser();
    if (!currentUser) return { success: false, error: 'Neautorizováno.' };
    if (!Auth.isSystemAdmin_(currentUser)) return { success: false, error: 'Tuto akci může provést jen administrátor.' };
    return CalendarSync.cleanupOrphanedCalendars();
  } catch(e) {
    return { success: false, error: _clientError_(e) };
  }
}
