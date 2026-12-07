(function () {
  const rootDb = window.BL4_LOOT_DB;
  if (!rootDb) {
    alert("Не найдена база данных js/loot_db.js");
    return;
  }

  let activeMapKey = "kairos";
  let db = rootDb;
  let MAP_W = db.meta.map_width;
  let MAP_H = db.meta.map_height;
  const STORAGE_KEY = "bl4_farmed_items_v1";

  const CATEGORY_LABELS = {
    shotgun: "Дробовик",
    smg: "ПП",
    ar: "Штурмовая",
    pistol: "Пистолет",
    sniper: "Снайперка",
    heavy: "Тяжёлое",
    shield: "Щит",
    grenade: "Граната",
    repkit: "Репкит",
    classmod: "Класс-мод",
    enh: "Улучшение",
  };

  let state = {
    query: "",
    category: "all",
    bossType: "all",
    onlyRafa: false,
    onlyPearl: false,
    selectedBossId: null,
    farmed: loadFarmed(),
  };

  function loadFarmed() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveFarmed() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.farmed));
    } catch {}
    updateFarmedCounter();
  }

  function updateFarmedCounter() {
    const count = Object.values(state.farmed).filter(Boolean).length;
    document.getElementById("farmedCounter").textContent = `Выбито: ${count}`;
  }

  // Convert [px_x, px_y] (top-left origin) to Leaflet CRS.Simple [lat, lng]
  function pxToLatLng(px) {
    return [MAP_H - px[1], px[0]];
  }

  const ICON_PATHS = {
    story_boss: "assets/icons/story_boss.png",
    auger_mine: "assets/icons/auger_mine.png",
    order_bunker: "assets/icons/order_bunker.png",
    drill_site: "assets/icons/drill_site.png",
    vault_boss: "assets/icons/vault_boss.png",
    raid_boss: "assets/icons/raid_boss.png",
    dlc_boss: "assets/icons/raid_boss.png",
    encore: "assets/icons/encore.png",
    fast_travel: "assets/icons/fast_travel.png",
  };

  // Init Leaflet Map
  const map = L.map("map", {
    crs: L.CRS.Simple,
    minZoom: -2,
    maxZoom: 3.5,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    attributionControl: true,
  });

  const tileLayer = L.layerGroup().addTo(map);
  const regionLayer = L.layerGroup().addTo(map);
  const bossLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const encoreLayer = L.layerGroup();
  const ftLayer = L.layerGroup();

  function renderMapBaseAndOverlays() {
    tileLayer.clearLayers();
    regionLayer.clearLayers();
    encoreLayer.clearLayers();
    ftLayer.clearLayers();
    routeLayer.clearLayers();

    MAP_W = db.meta.map_width;
    MAP_H = db.meta.map_height;
    const bounds = [[0, 0], [MAP_H, MAP_W]];
    L.imageOverlay(db.meta.image, bounds).addTo(tileLayer);

    if (activeMapKey === "kairos") {
      const cw = MAP_W / 4;
      const ch = MAP_H / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const chunkBounds = [
            [MAP_H - (r + 1) * ch, c * cw],
            [MAP_H - r * ch, (c + 1) * cw],
          ];
          L.imageOverlay(`assets/chunks/r${r}_c${c}.jpg`, chunkBounds).addTo(tileLayer);
        }
      }
    }
    const mapTitles = {
      kairos: "Borderlands 4 · Кайрос",
      glacier: "Borderlands 4 · DLC 1: Шепчущий ледник",
      providence: "Borderlands 4 · DLC 2: Остров Провиденс",
      zanes_arcade: "Borderlands 4 · BP 3: Аркада Зейна",
      harp: "Borderlands 4 · BP 4: Токсичный оскал",
      viola: "Borderlands 4 · BP 5: Тёмная сторона Элписа",
      raid2: "Borderlands 4 · Рейд: Логово Подчинителей",
      tuba: "Borderlands 4 · Тейкдаун: Бездна Адрона",
    };
    map.attributionControl.setPrefix(mapTitles[activeMapKey] || "Borderlands 4");

    map.fitBounds(bounds);

    (db.regions || []).forEach((reg) => {
      if (reg.rings && reg.rings.length) {
        const latLngRings = reg.rings.map((ring) => ring.map((pt) => pxToLatLng(pt)));
        const baseWeight = reg.is_parent ? 2.0 : 1.4;
        const baseOpacity = reg.is_parent ? 0.8 : 0.65;
        L.polygon(latLngRings, {
          color: reg.is_parent ? "#c084fc" : "#9333ea",
          weight: baseWeight,
          opacity: baseOpacity,
          fill: false,
          interactive: false,
        }).addTo(regionLayer);
      }
      if (reg.center_px) {
        const label = (reg.ru || reg.en || "").toUpperCase();
        L.marker(pxToLatLng(reg.center_px), {
          interactive: false,
          icon: L.divIcon({
            className: "region-label-wrap",
            html: `<div class="region-label ${reg.is_parent ? "is-parent" : ""}">${escapeHtml(label)}</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(regionLayer);
      }
    });

    (db.encores || []).forEach((e) => {
      L.marker(pxToLatLng(e.px), {
        icon: L.divIcon({
          className: "",
          html: `<div class="mg-encore-pin"><img src="${ICON_PATHS.encore}" alt="" /></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
      })
        .bindTooltip(`${e.ru}`, { className: "boss-tooltip", offset: [0, -10] })
        .addTo(encoreLayer);
    });

    (db.fast_travels || []).forEach((ft) => {
      L.marker(pxToLatLng(ft.px), {
        icon: L.divIcon({
          className: "",
          html: `<div class="mg-ft-pin"><img src="${ICON_PATHS.fast_travel}" alt="" /></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
      })
        .bindTooltip(`Телепорт: ${ft.ru || ft.en}`, { className: "boss-tooltip", offset: [0, -8] })
        .addTo(ftLayer);
    });

    const encLbl = document.querySelector("#toggleEncores + span");
    if (encLbl) encLbl.textContent = `Бис-машины (${(db.encores || []).length})`;
    const ftLbl = document.querySelector("#toggleFastTravels + span");
    if (ftLbl) ftLbl.textContent = `Телепорты (${(db.fast_travels || []).length})`;
  }

  function switchWorldMap(key, shouldSync = true) {
    if (key !== "kairos" && rootDb[key] && rootDb[key].bosses) {
      activeMapKey = key;
      db = rootDb[key];
    } else {
      activeMapKey = "kairos";
      db = rootDb;
    }
    state.selectedBossId = null;
    document.getElementById("detailsPanel").classList.add("hidden");
    const worldSel = document.getElementById("worldSelect");
    if (worldSel) worldSel.value = activeMapKey;
    renderMapBaseAndOverlays();
    renderMarkers();
    if (shouldSync) syncUrl();
  }

  renderMapBaseAndOverlays();

  const bossMarkers = new Map();

  function bossHasRafa(boss) {
    return boss.drops.some((d) => d.rafa_bis);
  }

  function bossHasPearl(boss) {
    return boss.drops.some((d) => d.rarity === "pearlescent");
  }

  function bossMatchesFilters(boss) {
    if (state.onlyRafa && !bossHasRafa(boss)) return false;
    if (state.onlyPearl && !bossHasPearl(boss)) return false;
    if (state.bossType !== "all") {
      if (state.bossType === "raid_dlc") {
        if (boss.type !== "raid_boss" && boss.type !== "dlc_boss") return false;
      } else if (boss.type !== state.bossType) {
        return false;
      }
    }
    if (state.category !== "all") {
      if (!boss.drops.some((d) => d.category === state.category)) return false;
    }
    if (state.query.trim()) {
      const q = state.query.trim().toLowerCase();
      const hay = [
        boss.ru,
        boss.en,
        boss.region_ru,
        boss.region_en,
        boss.subzone_ru,
        boss.subzone_en,
        boss.type_ru,
        boss.dlc || "",
        boss.quest || "",
        ...boss.drops.flatMap((d) => [
          d.ru,
          d.en,
          d.manufacturer,
          d.perk,
          d.rarity === "pearlescent" ? "перламутр перламутровый перламутровая pearlescent" : "легендарный legendary",
        ]),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function createBossIcon(boss, isMatch, isSelected) {
    const rafa = bossHasRafa(boss);
    const iconUrl = ICON_PATHS[boss.type] || ICON_PATHS.story_boss;
    const cls = [
      "mg-pin",
      `pin-${boss.type}`,
      rafa ? "is-rafa" : "",
      isSelected ? "is-selected" : "",
      !isMatch ? "dimmed" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const rafaStar = rafa ? `<span class="rafa-badge">★</span>` : "";

    return L.divIcon({
      className: "",
      html: `<div class="${cls}"><img src="${iconUrl}" alt="" />${rafaStar}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
  }

  function renderMarkers() {
    bossLayer.clearLayers();
    bossMarkers.clear();

    let matchCount = 0;
    db.bosses.forEach((boss) => {
      const isMatch = bossMatchesFilters(boss);
      if (isMatch) matchCount++;
      const isSelected = state.selectedBossId === boss.id;

      const marker = L.marker(pxToLatLng(boss.px), {
        icon: createBossIcon(boss, isMatch, isSelected),
        zIndexOffset: isSelected ? 1000 : isMatch ? 200 : -100,
      });

      const titleText = boss.ru && boss.ru !== boss.en ? `${boss.ru} (${boss.en})` : boss.en;
      const dropSummary = boss.drops.slice(0, 3).map((d) => d.ru || d.en).join(", ");
      marker.bindTooltip(`${titleText}<br><small>${dropSummary}</small>`, {
        direction: "top",
        offset: [0, -12],
        className: "boss-tooltip",
      });

      marker.on("click", () => selectBoss(boss.id, true));
      marker.addTo(bossLayer);
      bossMarkers.set(boss.id, marker);
    });

    document.getElementById("statsBadge").textContent = `Показано боссов: ${matchCount}/${db.bosses.length} · ${db.meta.total_drops} вещей`;
  }

  // Optional layers already rendered inside renderMapBaseAndOverlays()

  function selectBoss(bossId, fly = true) {
    const boss = db.bosses.find((b) => b.id === bossId);
    if (!boss) return;

    state.selectedBossId = bossId;
    renderMarkers();

    if (fly) {
      map.flyTo(pxToLatLng(boss.px), Math.max(map.getZoom(), 0.5), { duration: 0.45 });
    }

    const panel = document.getElementById("detailsPanel");
    panel.classList.remove("hidden");

    document.getElementById("panelTypeBadge").textContent = boss.type_ru;
    document.getElementById("panelTitleRu").textContent = boss.ru || boss.en;
    document.getElementById("panelTitleEn").textContent = boss.ru !== boss.en ? boss.en : "";

    const locParts = [boss.region_ru || boss.region_en];
    if (boss.subzone_ru || boss.subzone_en) {
      locParts.push(boss.subzone_ru || boss.subzone_en);
    }
    document.getElementById("panelLocation").textContent = locParts.join(" · ");
    document.getElementById("panelEncore").textContent = boss.big_encore ? "Да (рядом)" : "Уточняйте по сюжету";

    const dlcRow = document.getElementById("panelDlcRow");
    const questRow = document.getElementById("panelQuestRow");
    if (boss.dlc) {
      document.getElementById("panelDlc").textContent = boss.dlc;
      dlcRow.classList.remove("hidden");
    } else {
      dlcRow.classList.add("hidden");
    }
    if (boss.quest) {
      document.getElementById("panelQuest").textContent = boss.quest;
      questRow.classList.remove("hidden");
    } else {
      questRow.classList.add("hidden");
    }

    // Access guide & nearest Fast Travel route
    const accessEl = document.getElementById("panelAccessText");
    const showFtBtn = document.getElementById("showFtBtn");
    accessEl.textContent = boss.access || "Ориентируйтесь по маркеру на карте.";
    routeLayer.clearLayers();
    if (boss.nearest_ft) {
      const ftLatLng = pxToLatLng(boss.nearest_ft.px);
      const bossLatLng = pxToLatLng(boss.px);
      L.polyline([ftLatLng, bossLatLng], {
        color: "#38bdf8",
        weight: 2.5,
        dashArray: "6, 6",
        opacity: 0.85,
      }).addTo(routeLayer);
      L.marker(ftLatLng, {
        icon: L.divIcon({ className: "", html: `<div class="ft-pin"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] }),
      })
        .bindTooltip(`Телепорт: ${boss.nearest_ft.ru || boss.nearest_ft.en}`, { className: "boss-tooltip" })
        .addTo(routeLayer);

      showFtBtn.classList.remove("hidden");
      showFtBtn.onclick = () => {
        map.fitBounds(L.latLngBounds([ftLatLng, bossLatLng]).pad(0.35), { maxZoom: 2 });
      };
    } else {
      showFtBtn.classList.add("hidden");
    }

    const dropsEl = document.getElementById("panelDrops");
    dropsEl.innerHTML = "";
    boss.drops.forEach((d) => {
      const itemKey = `${boss.id}::${d.en}`;
      const isFarmed = !!state.farmed[itemKey];

      const card = document.createElement("div");
      card.className = `drop-card rarity-${d.rarity} ${isFarmed ? "is-farmed" : ""}`;

      const nameRu = d.ru || d.en;
      const nameEn = d.ru && d.ru !== d.en ? d.en : "";
      const catLabel = CATEGORY_LABELS[d.category] || d.category;

      card.innerHTML = `
        <div class="drop-top">
          <div>
            <div class="drop-name-ru">${escapeHtml(nameRu)}</div>
            ${nameEn ? `<div class="drop-name-en">${escapeHtml(nameEn)}</div>` : ""}
          </div>
          <label class="farmed-label">
            <input type="checkbox" ${isFarmed ? "checked" : ""} />
            <span>Выбито</span>
          </label>
        </div>
        <div class="drop-badges">
          <span class="badge-mini">${escapeHtml(catLabel)}</span>
          <span class="badge-mini">${escapeHtml(d.manufacturer)}</span>
          ${d.dlc || boss.dlc ? `<span class="badge-mini badge-dlc">${escapeHtml(d.dlc || boss.dlc)}</span>` : ""}
          ${d.rarity === "pearlescent" ? `<span class="badge-mini badge-pearl">💎 Перламутр</span>` : ""}
          ${d.phase ? `<span class="badge-mini badge-phase">${escapeHtml(d.phase)}</span>` : ""}
          ${d.world_drop ? `<span class="badge-mini badge-world-drop">Мировой дроп</span>` : ""}
          ${d.rafa_bis ? `<span class="badge-mini badge-rafa">★ Топ для Рафы</span>` : ""}
        </div>
        <div class="drop-perk">${escapeHtml(d.perk)}</div>
      `;

      const cb = card.querySelector("input[type='checkbox']");
      cb.addEventListener("change", () => {
        state.farmed[itemKey] = cb.checked;
        card.classList.toggle("is-farmed", cb.checked);
        saveFarmed();
      });

      dropsEl.appendChild(card);
    });

    syncUrl();
  }

  function closePanel() {
    state.selectedBossId = null;
    routeLayer.clearLayers();
    document.getElementById("detailsPanel").classList.add("hidden");
    renderMarkers();
    syncUrl();
  }

  // Search Dropdown
  const searchInput = document.getElementById("searchInput");
  const dropdown = document.getElementById("searchDropdown");
  const clearBtn = document.getElementById("clearSearchBtn");

  function buildSearchResults(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      dropdown.classList.add("hidden");
      return;
    }

    const hits = [];
    const worldEntries = [
      { mapKey: "kairos", label: "", bosses: rootDb.bosses || [] },
      ...(rootDb.glacier ? [{ mapKey: "glacier", label: " [DLC 1]", bosses: rootDb.glacier.bosses || [] }] : []),
      ...(rootDb.providence ? [{ mapKey: "providence", label: " [DLC 2]", bosses: rootDb.providence.bosses || [] }] : []),
      ...(rootDb.zanes_arcade ? [{ mapKey: "zanes_arcade", label: " [BP 3]", bosses: rootDb.zanes_arcade.bosses || [] }] : []),
      ...(rootDb.harp ? [{ mapKey: "harp", label: " [BP 4]", bosses: rootDb.harp.bosses || [] }] : []),
      ...(rootDb.viola ? [{ mapKey: "viola", label: " [BP 5]", bosses: rootDb.viola.bosses || [] }] : []),
      ...(rootDb.raid2 ? [{ mapKey: "raid2", label: " [Рейд 2]", bosses: rootDb.raid2.bosses || [] }] : []),
      ...(rootDb.tuba ? [{ mapKey: "tuba", label: " [Тейкдаун]", bosses: rootDb.tuba.bosses || [] }] : []),
    ];

    // 1. Match drops across Kairos & DLC 1
    worldEntries.forEach(({ mapKey, label, bosses }) => {
      bosses.forEach((b) => {
        b.drops.forEach((d) => {
          const rarWords = d.rarity === "pearlescent" ? "перламутр перламутровый перламутровая pearlescent" : "легендарный legendary";
          const hay = `${d.ru} ${d.en} ${d.manufacturer} ${d.perk} ${rarWords}`.toLowerCase();
          if (hay.includes(q)) {
            hits.push({
              kind: d.rarity === "pearlescent" ? "pearl" : "item",
              tag: d.rarity === "pearlescent" ? "Перламутр" : CATEGORY_LABELS[d.category] || "Лут",
              title: d.ru && d.ru !== d.en ? `${d.ru} (${d.en})` : d.en,
              sub: `Босс: ${b.ru || b.en} · ${b.region_ru || b.region_en}${label}`,
              bossId: b.id,
              mapKey,
            });
          }
        });
      });
    });

    // 2. Match bosses & locations across Kairos & DLC 1
    worldEntries.forEach(({ mapKey, label, bosses }) => {
      bosses.forEach((b) => {
        const hayBoss = `${b.ru} ${b.en}`.toLowerCase();
        const hayReg = `${b.region_ru} ${b.region_en} ${b.subzone_ru} ${b.subzone_en}`.toLowerCase();
        if (hayBoss.includes(q)) {
          hits.push({
            kind: "boss",
            tag: "Босс",
            title: b.ru && b.ru !== b.en ? `${b.ru} (${b.en})` : b.en,
            sub: `${b.region_ru || b.region_en}${b.subzone_ru ? " · " + b.subzone_ru : ""}${label}`,
            bossId: b.id,
            mapKey,
          });
        } else if (hayReg.includes(q)) {
          hits.push({
            kind: "region",
            tag: "Локация",
            title: `${b.region_ru || b.region_en}${b.subzone_ru ? " · " + b.subzone_ru : ""}`,
            sub: `Босс: ${b.ru || b.en}${label}`,
            bossId: b.id,
            mapKey,
          });
        }
      });
    });

    dropdown.innerHTML = "";
    if (!hits.length) {
      dropdown.innerHTML = `<div class="search-item"><div class="search-item-sub">Ничего не найдено</div></div>`;
    } else {
      hits.slice(0, 25).forEach((h) => {
        const row = document.createElement("div");
        row.className = "search-item";
        row.innerHTML = `
          <div class="search-item-main">
            <div class="search-item-title">${escapeHtml(h.title)}</div>
            <div class="search-item-sub">${escapeHtml(h.sub)}</div>
          </div>
          <span class="search-tag tag-${h.kind}">${escapeHtml(h.tag)}</span>
        `;
        row.addEventListener("click", () => {
          dropdown.classList.add("hidden");
          if (h.mapKey && h.mapKey !== activeMapKey) {
            switchWorldMap(h.mapKey);
          }
          selectBoss(h.bossId, true);
        });
        dropdown.appendChild(row);
      });
    }
    dropdown.classList.remove("hidden");
  }

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    clearBtn.classList.toggle("hidden", !state.query);
    buildSearchResults(state.query);
    renderMarkers();
    syncUrl();
  });

  searchInput.addEventListener("focus", () => {
    if (state.query.trim()) buildSearchResults(state.query);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      dropdown.classList.add("hidden");
    }
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.query = "";
    clearBtn.classList.add("hidden");
    dropdown.classList.add("hidden");
    renderMarkers();
    syncUrl();
  });

  // Category chips
  document.querySelectorAll("#categoryFilters .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#categoryFilters .chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.cat;
      renderMarkers();
      syncUrl();
    });
  });

  // World Switcher & Pearl / Rafa toggles & Clickable Legend
  const worldSelect = document.getElementById("worldSelect");
  if (worldSelect) {
    worldSelect.addEventListener("change", () => {
      switchWorldMap(worldSelect.value);
    });
  }

  const pearlBtn = document.getElementById("pearlFilterBtn");
  if (pearlBtn) {
    pearlBtn.addEventListener("click", () => {
      state.onlyPearl = !state.onlyPearl;
      pearlBtn.classList.toggle("active", state.onlyPearl);
      renderMarkers();
      syncUrl();
    });
  }

  const pearlModal = document.getElementById("pearlModal");
  const pearlCatalogBtn = document.getElementById("pearlCatalogBtn");
  const closePearlModalBtn = document.getElementById("closePearlModalBtn");
  const pearlCatalogList = document.getElementById("pearlCatalogList");

  function openPearlCatalog() {
    const items = rootDb.pearlescent_catalog || [];
    pearlCatalogList.innerHTML = "";
    items.forEach((p) => {
      const el = document.createElement("div");
      el.className = `pearl-cat-item ${p.boss_id ? "is-clickable" : ""}`;
      const catLabel = CATEGORY_LABELS[p.category] || p.category;
      el.innerHTML = `
        <div class="pearl-cat-title">${escapeHtml(p.ru || p.en)}</div>
        <div class="drop-badges">
          <span class="badge-mini">${escapeHtml(catLabel)}</span>
          <span class="badge-mini">${escapeHtml(p.manufacturer)}</span>
          ${p.dlc ? `<span class="badge-mini badge-dlc">${escapeHtml(p.dlc)}</span>` : ""}
          ${p.world_drop ? `<span class="badge-mini badge-world-drop">Мировой дроп</span>` : ""}
          ${p.boss_id ? `<span class="badge-mini badge-pearl">На карте →</span>` : `<span class="badge-mini">Вне карты</span>`}
        </div>
        <div class="pearl-cat-source">Источник: ${escapeHtml(p.source_ru)}</div>
        <div class="pearl-cat-perk">${escapeHtml(p.perk)}</div>
      `;
      if (p.boss_id) {
        el.addEventListener("click", () => {
          pearlModal.classList.add("hidden");
          if (p.map_key && p.map_key !== activeMapKey) {
            switchWorldMap(p.map_key);
          }
          selectBoss(p.boss_id, true);
        });
      }
      pearlCatalogList.appendChild(el);
    });
    pearlModal.classList.remove("hidden");
  }

  if (pearlCatalogBtn && pearlModal) {
    pearlCatalogBtn.addEventListener("click", openPearlCatalog);
    closePearlModalBtn.addEventListener("click", () => pearlModal.classList.add("hidden"));
    pearlModal.addEventListener("click", (e) => {
      if (e.target === pearlModal) pearlModal.classList.add("hidden");
    });
  }

  const bpModal = document.getElementById("bpModal");
  const bpCatalogBtn = document.getElementById("bpCatalogBtn");
  const closeBpModalBtn = document.getElementById("closeBpModalBtn");
  const bpCatalogList = document.getElementById("bpCatalogList");

  function openBpCatalog() {
    const bosses = rootDb.bounty_packs_extra || [];
    bpCatalogList.innerHTML = "";
    bosses.forEach((b) => {
      const el = document.createElement("div");
      el.className = "pearl-cat-item";
      const dropsHtml = (b.drops || [])
        .map((d) => {
          const catLabel = CATEGORY_LABELS[d.category] || d.category;
          const isPearl = d.rarity === "pearlescent";
          return `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08)">
            <div style="font-weight:700;color:${isPearl ? "#67e8f9" : "#ffba5a"}">${escapeHtml(d.ru || d.en)}</div>
            <div class="drop-badges" style="margin-top:3px">
              <span class="badge-mini">${escapeHtml(catLabel)}</span>
              <span class="badge-mini">${escapeHtml(d.manufacturer)}</span>
              ${isPearl ? `<span class="badge-mini badge-pearl">💎 Перламутр</span>` : ""}
              ${d.rafa_bis ? `<span class="badge-mini badge-rafa">★ Топ для Рафы</span>` : ""}
            </div>
            <div class="pearl-cat-perk" style="margin-top:4px">${escapeHtml(d.perk)}</div>
          </div>`;
        })
        .join("");

      el.innerHTML = `
        <div class="pearl-cat-title">${escapeHtml(b.ru || b.en)}</div>
        <div class="drop-badges">
          <span class="badge-mini badge-dlc">${escapeHtml(b.dlc)}</span>
          <span class="badge-mini">${escapeHtml(b.region_ru || "")}</span>
        </div>
        <div class="pearl-cat-source">Задание: ${escapeHtml(b.quest || b.access)}</div>
        ${dropsHtml}
      `;
      bpCatalogList.appendChild(el);
    });
    bpModal.classList.remove("hidden");
  }

  if (bpCatalogBtn && bpModal) {
    bpCatalogBtn.addEventListener("click", openBpCatalog);
    closeBpModalBtn.addEventListener("click", () => bpModal.classList.add("hidden"));
    bpModal.addEventListener("click", (e) => {
      if (e.target === bpModal) bpModal.classList.add("hidden");
    });
  }

  const rafaBtn = document.getElementById("rafaFilterBtn");
  const legendResetBtn = document.getElementById("legendResetBtn");

  function updateLegendUi() {
    const hasTypeFilter = state.bossType !== "all";
    document.querySelectorAll(".legend-row[data-type]").forEach((row) => {
      const t = row.dataset.type;
      if (t === "rafa") {
        row.classList.toggle("active", state.onlyRafa);
        row.classList.remove("dimmed");
      } else {
        row.classList.toggle("active", hasTypeFilter && state.bossType === t);
        row.classList.toggle("dimmed", hasTypeFilter && state.bossType !== t);
      }
    });
    legendResetBtn.classList.toggle("hidden", !hasTypeFilter && !state.onlyRafa);
  }

  rafaBtn.addEventListener("click", () => {
    state.onlyRafa = !state.onlyRafa;
    rafaBtn.classList.toggle("active", state.onlyRafa);
    updateLegendUi();
    renderMarkers();
    syncUrl();
  });

  document.querySelectorAll(".legend-row[data-type]").forEach((row) => {
    row.addEventListener("click", () => {
      const t = row.dataset.type;
      if (t === "rafa") {
        state.onlyRafa = !state.onlyRafa;
        rafaBtn.classList.toggle("active", state.onlyRafa);
      } else {
        state.bossType = state.bossType === t ? "all" : t;
      }
      updateLegendUi();
      renderMarkers();
      syncUrl();
    });
  });

  legendResetBtn.addEventListener("click", () => {
    state.bossType = "all";
    state.onlyRafa = false;
    rafaBtn.classList.remove("active");
    updateLegendUi();
    renderMarkers();
    syncUrl();
  });

  // Optional map layers
  document.getElementById("toggleRegions").addEventListener("change", (e) => {
    if (e.target.checked) regionLayer.addTo(map);
    else map.removeLayer(regionLayer);
  });

  document.getElementById("toggleEncores").addEventListener("change", (e) => {
    if (e.target.checked) encoreLayer.addTo(map);
    else map.removeLayer(encoreLayer);
  });

  document.getElementById("toggleFastTravels").addEventListener("change", (e) => {
    if (e.target.checked) ftLayer.addTo(map);
    else map.removeLayer(ftLayer);
  });

  document.getElementById("closePanelBtn").addEventListener("click", closePanel);
  document.getElementById("centerBossBtn").addEventListener("click", () => {
    if (state.selectedBossId) selectBoss(state.selectedBossId, true);
  });

  // Share via URL
  function syncUrl() {
    try {
      const params = new URLSearchParams();
      if (activeMapKey !== "kairos") params.set("dlc", activeMapKey);
      if (state.selectedBossId) params.set("boss", state.selectedBossId);
      if (state.query.trim()) params.set("q", state.query.trim());
      if (state.category !== "all") params.set("cat", state.category);
      if (state.bossType !== "all") params.set("type", state.bossType);
      if (state.onlyPearl) params.set("pearl", "1");
      if (state.onlyRafa) params.set("rafa", "1");
      const qs = params.toString();
      const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", newUrl);
    } catch {}
  }

  function copyShareLink() {
    syncUrl();
    const url = window.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Ссылка скопирована в буфер обмена!"));
    } else {
      prompt("Скопируй ссылку:", url);
    }
  }

  document.getElementById("shareMapBtn").addEventListener("click", copyShareLink);
  document.getElementById("shareBossBtn").addEventListener("click", copyShareLink);

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 2400);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Restore state from URL on load
  function initFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const dlc = params.get("dlc");
    if (dlc && rootDb[dlc] && rootDb[dlc].bosses) {
      switchWorldMap(dlc, false);
    }
    const q = params.get("q");
    const cat = params.get("cat");
    const type = params.get("type");
    const pearl = params.get("pearl");
    const rafa = params.get("rafa");
    const boss = params.get("boss");

    if (q) {
      state.query = q;
      searchInput.value = q;
      clearBtn.classList.remove("hidden");
    }
    if (cat) {
      const btn = document.querySelector(`#categoryFilters .chip[data-cat="${cat}"]`);
      if (btn) {
        document.querySelectorAll("#categoryFilters .chip").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.category = cat;
      }
    }
    if (type) {
      state.bossType = type;
    }
    if (pearl === "1") {
      state.onlyPearl = true;
      if (pearlBtn) pearlBtn.classList.add("active");
    }
    if (rafa === "1") {
      state.onlyRafa = true;
      rafaBtn.classList.add("active");
    }

    updateLegendUi();
    updateFarmedCounter();
    renderMarkers();

    if (boss) {
      selectBoss(boss, true);
    }
  }

  function initLegendIcons() {
    const mapDot = {
      "dot-story": ICON_PATHS.story_boss,
      "dot-mine": ICON_PATHS.auger_mine,
      "dot-bunker": ICON_PATHS.order_bunker,
      "dot-drill": ICON_PATHS.drill_site,
      "dot-vault": ICON_PATHS.vault_boss,
      "dot-raid": ICON_PATHS.raid_boss,
    };
    Object.entries(mapDot).forEach(([cls, src]) => {
      const el = document.querySelector(`.${cls}`);
      if (el) {
        el.innerHTML = `<img src="${src}" alt="" />`;
      }
    });
  }

  initLegendIcons();
  initFromUrl();
})();
