/* 솔마루 GT — HUD (메뉴, 주행 계기, 결과, 터치 조작) */
(function (global) {
  'use strict';

  var SM = (global.SM = global.SM || {});

  var STORAGE_KEY = 'solmaru_gt_opts_v1';
  var STEER_MAX_PX = 70; /* 최소 조향 거리. 패드가 크면 패드 폭에 맞춰 늘어남 */
  var REDZONE_START = 0.92;

  /* RPM 호 기하 상수 (중심 100,100 / 반지름 84 / 240도 호) */
  var RPM_RADIUS = 84;
  var RPM_CIRC = 2 * Math.PI * RPM_RADIUS;
  var RPM_ARC_LEN = RPM_CIRC * (240 / 360);
  var RPM_RED_LEN = RPM_ARC_LEN * (1 - REDZONE_START);

  var CAR_COLORS = [
    { name: '빨강', hex: '#b3121d', light: false },
    { name: '은색', hex: '#c4c8cc', light: true },
    { name: '검정', hex: '#101215', light: false },
    { name: '파랑', hex: '#0f3d8c', light: false },
    { name: '흰색', hex: '#eceef0', light: true },
    { name: '주황', hex: '#d9580d', light: false }
  ];

  var COURSE_OPTIONS = [
    { value: 'solmaru', label: '솔마루 서킷', detail: '산속 서킷', lengthKm: 3.6 },
    { value: 'wonju', label: '원주 기업도시', detail: '실제 도로 시가지' }
  ];

  var LAP_OPTIONS = [
    { value: 1, label: '1랩' },
    { value: 3, label: '3랩' },
    { value: 5, label: '5랩' }
  ];

  var LEVEL_OPTIONS = [
    { value: 'easy', label: '쉬움' },
    { value: 'normal', label: '보통' },
    { value: 'hard', label: '어려움' }
  ];

  var QUALITY_OPTIONS = [
    { value: 'auto', label: '자동' },
    { value: 'high', label: '높음' },
    { value: 'mid', label: '중간' },
    { value: 'low', label: '낮음' }
  ];

  var CONTROLS_PC = '방향키 또는 WASD 조향·가감속 · Space 핸드브레이크 · C 시점 · R 복귀 · Esc 일시정지';
  var CONTROLS_TOUCH = '왼쪽 패드 좌우 밀기 조향 · 오른쪽 가속 / 브레이크 / 핸드브레이크';

  /* 인라인 SVG 아이콘 정의 */
  var ICON_PAUSE =
    '<svg class="h-act-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';

  var ICON_CAMERA =
    '<svg class="h-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="7" width="13" height="10" rx="1"/><polygon points="16,10 21,7 21,17 16,14"/></svg>';

  var ICON_RESET =
    '<svg class="h-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7"/><polyline points="4,4 4,9 9,9"/></svg>';

  var ICON_WARN =
    '<svg class="h-wrong-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polygon points="12,3 22,20 2,20"/><line x1="12" y1="9" x2="12" y2="14"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';

  var ICON_CHECK =
    '<svg class="h-swatch-dot" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="4,12 10,18 20,6"/></svg>';

  var ICON_RECORD =
    '<svg class="h-record-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<polygon points="12,2 15.1,8.3 22,9.3 17,14.2 18.2,21 12,17.7 5.8,21 7,14.2 2,9.3 8.9,8.3"/></svg>';

  var ICON_ROTATE =
    '<svg class="h-rotate-icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="14" y="6" width="20" height="34" rx="3"/>' +
    '<line x1="21" y1="35" x2="27" y2="35"/>' +
    '<path d="M38 18a14 14 0 0 1 2 14"/>' +
    '<polyline points="43,28 40,33 35,30"/></svg>';

  var ICON_CHEVRON_L =
    '<svg class="h-steer-arrow h-steer-arrow-l" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="15,6 9,12 15,18"/></svg>';

  var ICON_CHEVRON_R =
    '<svg class="h-steer-arrow h-steer-arrow-r" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="9,6 15,12 9,18"/></svg>';

  /** 저장된 메뉴 옵션을 안전하게 불러옵니다. */
  function loadOptions() {
    var defaults = {
      color: '#b3121d',
      course: 'solmaru',
      laps: 3,
      level: 'normal',
      quality: 'auto'
    };
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      var i;
      for (i = 0; i < CAR_COLORS.length; i++) {
        if (CAR_COLORS[i].hex === parsed.color) {
          defaults.color = parsed.color;
          break;
        }
      }
      if (parsed.course === 'wonju') defaults.course = parsed.course;
      if (parsed.laps === 1 || parsed.laps === 3 || parsed.laps === 5) {
        defaults.laps = parsed.laps;
      }
      if (parsed.level === 'easy' || parsed.level === 'normal' || parsed.level === 'hard') {
        defaults.level = parsed.level;
      }
      if (
        parsed.quality === 'auto' ||
        parsed.quality === 'high' ||
        parsed.quality === 'mid' ||
        parsed.quality === 'low'
      ) {
        defaults.quality = parsed.quality;
      }
    } catch (_) {
      /* localStorage 차단 환경 무시 */
    }
    return defaults;
  }

  /** 메뉴 옵션을 localStorage에 저장합니다. */
  function saveOptions(opts) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
    } catch (_) {
      /* 저장 불가 환경 무시 */
    }
  }

  /** 초 단위를 분:초.밀리초 문자열로 변환합니다. */
  function formatMs(totalMs) {
    if (totalMs < 0) return '--:--.---';
    var ms = totalMs % 1000;
    var totalSec = (totalMs - ms) / 1000;
    var sec = totalSec % 60;
    var min = (totalSec - sec) / 60;
    var secStr = sec < 10 ? '0' + sec : '' + sec;
    var msStr = ms < 10 ? '00' + ms : ms < 100 ? '0' + ms : '' + ms;
    return min + ':' + secStr + '.' + msStr;
  }

  /** 초 단위를 정수 밀리초로 변환합니다. 유효하지 않으면 -1을 반환합니다. */
  function toMs(sec) {
    if (typeof sec !== 'number' || !isFinite(sec) || sec < 0) return -1;
    return Math.round(sec * 1000);
  }

  /** 앞차·뒤차 간격(센티초 단위 정수)을 문자열로 변환합니다. */
  function formatGapCs(cs, sign) {
    if (cs < 0) return '--';
    var whole = Math.floor(cs / 100);
    var frac = cs % 100;
    if (whole >= 60) {
      var min = Math.floor(whole / 60);
      var sec = whole % 60;
      var tenths = Math.floor(frac / 10);
      return sign + min + ':' + (sec < 10 ? '0' + sec : '' + sec) + '.' + tenths;
    }
    return sign + whole + '.' + (frac < 10 ? '0' + frac : '' + frac) + 's';
  }

  /** 결과표의 시간 값을 숫자/문자열 모두 안전하게 표시합니다. */
  function formatResultTime(val) {
    if (typeof val === 'string') return val || '--';
    var ms = toMs(val);
    return ms >= 0 ? formatMs(ms) : '--:--.---';
  }

  /** 지정 색상 코드에 해당하는 한국어 색상 이름을 반환합니다. */
  function getColorName(hex) {
    for (var i = 0; i < CAR_COLORS.length; i++) {
      if (CAR_COLORS[i].hex === hex) return CAR_COLORS[i].name;
    }
    return '';
  }

  /** 값을 [min, max] 범위로 제한합니다. */
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /** DOM 요소를 간편하게 생성합니다. */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /**
   * 솔마루 GT HUD 컨트롤러
   * @param {HTMLElement} rootDiv HUD가 부착될 루트 요소
   * @param {Object} callbacks 콜백 모음
   */
  function Hud(rootDiv, callbacks) {
    this._root = rootDiv;
    this._cb = callbacks || {};
    this._opts = loadOptions();
    this._mode = '';
    this._touchMode = false;
    this._msgTimer = 0;

    /* 외부에서 항상 읽을 수 있는 터치 입력 상태 객체 */
    this.input = {
      active: false,
      steer: 0,
      throttle: 0,
      brake: 0,
      handbrake: false
    };

    /* 다중 터치 포인터 ID 상태 */
    this._steerPid = null;
    this._steerOriginX = 0;
    this._gasPid = null;
    this._brakePid = null;
    this._hbPid = null;

    /* 미니맵 트랙 캐시 */
    this._trackPoints = null;
    this._trackBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
    this._mmCssW = 0;
    this._mmCssH = 0;
    this._mmDpr = 1;
    this._mmScale = 1;
    this._mmOffX = 0;
    this._mmOffZ = 0;
    this._trackCache = document.createElement('canvas');
    this._trackCacheCtx = this._trackCache.getContext('2d');

    /* 매 프레임 DOM 변경 최소화용 캐시 */
    this._last = {
      speed: -1,
      gear: '',
      rpmStep: -1,
      redzone: false,
      pos: -1,
      total: -1,
      lap: -1,
      laps: -1,
      lapTimeMs: -2,
      lastLapMs: -2,
      bestLapMs: -2,
      gapAheadCs: -2,
      gapBehindCs: -2,
      wrongWay: false,
      offTrack: false,
      countdown: undefined
    };

    this._buildDom();
    this._syncMenuState();
    this._bindTouchDetection();
    this._bindTouchControls();
    this._bindSafetyResets();
    this.show('menu');
  }

  /** 콜백을 안전하게 호출합니다. */
  Hud.prototype._call = function (name, arg) {
    var fn = this._cb && this._cb[name];
    if (typeof fn === 'function') {
      fn(arg);
    }
  };

  /** 현재 옵션의 사본을 반환합니다. */
  Hud.prototype._cloneOpts = function () {
    return {
      course: this._opts.course,
      color: this._opts.color,
      laps: this._opts.laps,
      level: this._opts.level,
      quality: this._opts.quality
    };
  };

  /** 전체 HUD DOM 구조를 한 번만 생성합니다. */
  Hud.prototype._buildDom = function () {
    var root = this._root;
    root.classList.add('h-root');
    root.innerHTML = '';

    this._buildRaceDom(root);
    this._buildMenuDom(root);
    this._buildPauseDom(root);
    this._buildResultDom(root);
    this._buildLoadingDom(root);
    this._buildRotateDom(root);
  };

  /** 주행 화면 및 터치 조작부 DOM을 생성합니다. */
  Hud.prototype._buildRaceDom = function (root) {
    var self = this;
    var race = el('div', 'h-race h-hidden');
    this._elRace = race;

    /* 왼쪽 위: 순위 및 랩 */
    var tl = el('div', 'h-tl');
    var posCell = el('div', 'h-tl-cell');
    posCell.appendChild(el('span', 'h-label', '순위'));
    var posVal = el('div', 'h-tl-val h-num');
    this._elPos = el('span', 'h-tl-main', '-');
    this._elTotal = el('span', 'h-tl-sub', '/-');
    posVal.appendChild(this._elPos);
    posVal.appendChild(this._elTotal);
    posCell.appendChild(posVal);

    var lapCell = el('div', 'h-tl-cell');
    lapCell.appendChild(el('span', 'h-label', '랩'));
    var lapVal = el('div', 'h-tl-val h-num');
    this._elLap = el('span', 'h-tl-main', '-');
    this._elLaps = el('span', 'h-tl-sub', '/-');
    lapVal.appendChild(this._elLap);
    lapVal.appendChild(this._elLaps);
    lapCell.appendChild(lapVal);

    tl.appendChild(posCell);
    tl.appendChild(lapCell);
    race.appendChild(tl);

    /* 위쪽 작은 버튼: 일시정지, 시점 전환, 차 복귀 */
    var actions = el('div', 'h-top-actions');
    var actDefs = [
      { label: '일시정지', icon: ICON_PAUSE, cb: 'onPause' },
      { label: '시점', icon: ICON_CAMERA, cb: 'onCamera' },
      { label: '복귀', icon: ICON_RESET, cb: 'onReset' }
    ];
    for (var i = 0; i < actDefs.length; i++) {
      (function (def) {
        var btn = el('button', 'h-act-btn');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.setAttribute('aria-label', def.label);
        btn.innerHTML = def.icon + '<span class="h-act-label">' + def.label + '</span>';
        btn.addEventListener('click', function () {
          btn.blur();
          self._call(def.cb);
        });
        actions.appendChild(btn);
      })(actDefs[i]);
    }
    race.appendChild(actions);

    /* 오른쪽 위: 현재/지난/최고 랩 및 앞차·뒤차 간격 */
    var tr = el('div', 'h-tr');
    var rowCur = el('div', 'h-time-row');
    rowCur.appendChild(el('span', 'h-label', '현재'));
    this._elLapTime = el('span', 'h-time-val h-time-cur h-num', '0:00.000');
    rowCur.appendChild(this._elLapTime);

    var rowLast = el('div', 'h-time-row');
    rowLast.appendChild(el('span', 'h-label', '지난'));
    this._elLastLap = el('span', 'h-time-val h-time-dim h-num', '--:--.---');
    rowLast.appendChild(this._elLastLap);

    var rowBest = el('div', 'h-time-row');
    rowBest.appendChild(el('span', 'h-label', '최고'));
    this._elBestLap = el('span', 'h-time-val h-time-dim h-num', '--:--.---');
    rowBest.appendChild(this._elBestLap);

    var gapRow = el('div', 'h-gap-row');
    var gapA = el('span', 'h-gap-item');
    gapA.appendChild(el('span', 'h-label', '앞'));
    this._elGapAhead = el('span', 'h-gap-val h-num', '--');
    gapA.appendChild(this._elGapAhead);

    var gapB = el('span', 'h-gap-item');
    gapB.appendChild(el('span', 'h-label', '뒤'));
    this._elGapBehind = el('span', 'h-gap-val h-num', '--');
    gapB.appendChild(this._elGapBehind);

    gapRow.appendChild(gapA);
    gapRow.appendChild(gapB);

    tr.appendChild(rowCur);
    tr.appendChild(rowLast);
    tr.appendChild(rowBest);
    tr.appendChild(gapRow);
    race.appendChild(tr);

    /* 왼쪽 아래: 미니맵 (터치 기기에서는 위쪽 가운데로 이동) */
    var mmWrap = el('div', 'h-minimap');
    this._elMinimap = el('canvas', 'h-minimap-canvas');
    this._mmCtx = this._elMinimap.getContext('2d');
    if (global.ResizeObserver) {
      this._mmObserver = new global.ResizeObserver(function () {
        self._mmCssW = 0;
      });
      this._mmObserver.observe(this._elMinimap);
    }
    mmWrap.appendChild(this._elMinimap);
    race.appendChild(mmWrap);

    /* 오른쪽 아래: 호 모양 RPM 게이지 + 속도 + 단수 */
    var tacho = el('div', 'h-tacho');
    this._elTacho = tacho;

    var redStartAngle = 150 + 240 * REDZONE_START;
    var ticksDash = '2 ' + (RPM_ARC_LEN / 10 - 2).toFixed(2);
    tacho.innerHTML =
      '<svg class="h-tacho-svg" viewBox="0 0 200 200" aria-hidden="true">' +
      '<circle class="h-rpm-bg" cx="100" cy="100" r="' + RPM_RADIUS + '" ' +
      'transform="rotate(150 100 100)" ' +
      'stroke-dasharray="' + RPM_ARC_LEN.toFixed(2) + ' ' + RPM_CIRC.toFixed(2) + '"/>' +
      '<circle class="h-rpm-redband" cx="100" cy="100" r="' + RPM_RADIUS + '" ' +
      'transform="rotate(' + redStartAngle.toFixed(2) + ' 100 100)" ' +
      'stroke-dasharray="' + RPM_RED_LEN.toFixed(2) + ' ' + RPM_CIRC.toFixed(2) + '"/>' +
      '<circle class="h-rpm-fill" cx="100" cy="100" r="' + RPM_RADIUS + '" ' +
      'transform="rotate(150 100 100)" ' +
      'stroke-dasharray="' + RPM_ARC_LEN.toFixed(2) + ' ' + RPM_CIRC.toFixed(2) + '" ' +
      'stroke-dashoffset="' + RPM_ARC_LEN.toFixed(2) + '"/>' +
      '<circle class="h-rpm-ticks" cx="100" cy="100" r="73" ' +
      'transform="rotate(150 100 100)" ' +
      'stroke-dasharray="' + ticksDash + '" stroke-dashoffset="0"/>' +
      '</svg>';

    this._elRpmFill = tacho.querySelector('.h-rpm-fill');

    var tachoInner = el('div', 'h-tacho-inner');
    this._elSpeed = el('div', 'h-speed h-num', '0');
    tachoInner.appendChild(this._elSpeed);
    tachoInner.appendChild(el('div', 'h-unit', 'km/h'));
    this._elGear = el('div', 'h-gear h-num', 'N');
    tachoInner.appendChild(this._elGear);
    tacho.appendChild(tachoInner);
    race.appendChild(tacho);

    /* 화면 위쪽 알림 메시지 */
    this._elMsg = el('div', 'h-msg');
    race.appendChild(this._elMsg);

    /* 가운데 경고 (역주행 / 코스 이탈) */
    var alerts = el('div', 'h-center-alerts');
    this._elWrongWay = el('div', 'h-wrong-way h-hidden');
    this._elWrongWay.innerHTML = ICON_WARN + '<span>역주행</span>';
    this._elOffTrack = el('div', 'h-off-track h-hidden', '코스 이탈');
    alerts.appendChild(this._elWrongWay);
    alerts.appendChild(this._elOffTrack);
    race.appendChild(alerts);

    /* 가운데 카운트다운 및 출발 */
    this._elCountdown = el('div', 'h-countdown h-num h-hidden');
    this._elCountdownInner = el('span', 'h-countdown-inner', '');
    this._elCountdown.appendChild(this._elCountdownInner);
    race.appendChild(this._elCountdown);

    /* 터치 조작부 */
    var touchWrap = el('div', 'h-touch-controls');

    var steerPad = el('div', 'h-steer-pad');
    steerPad.innerHTML =
      '<div class="h-steer-track"></div>' +
      '<div class="h-steer-center"></div>' +
      '<div class="h-steer-fill"></div>' +
      ICON_CHEVRON_L +
      ICON_CHEVRON_R +
      '<div class="h-steer-knob"></div>' +
      '<div class="h-steer-hint">조향</div>';
    this._elSteerPad = steerPad;
    this._elSteerKnob = steerPad.querySelector('.h-steer-knob');
    this._elSteerFill = steerPad.querySelector('.h-steer-fill');

    var pedals = el('div', 'h-pedals');
    this._elHb = el('div', 'h-pedal h-pedal-hb', '핸드브레이크');
    this._elBrake = el('div', 'h-pedal h-pedal-brake');
    this._elBrake.innerHTML = '<span class="h-pedal-bar"></span><span>브레이크</span>';
    this._elGas = el('div', 'h-pedal h-pedal-gas');
    this._elGas.innerHTML = '<span class="h-pedal-bar"></span><span>가속</span>';

    pedals.appendChild(this._elHb);
    pedals.appendChild(this._elBrake);
    pedals.appendChild(this._elGas);

    touchWrap.appendChild(steerPad);
    touchWrap.appendChild(pedals);
    race.appendChild(touchWrap);

    root.appendChild(race);
  };

  /** 메뉴 화면 DOM을 생성합니다. */
  Hud.prototype._buildMenuDom = function (root) {
    var self = this;
    var menu = el('div', 'h-menu h-hidden');
    this._elMenu = menu;

    var container = el('div', 'h-menu-panel');
    var panel = el('div', 'h-menu-options');
    container.appendChild(panel);

    var head = el('div', 'h-menu-head');
    head.appendChild(el('h1', 'h-menu-title', '솔마루 GT'));
    this._elCourseName = el('div', 'h-menu-sub');
    head.appendChild(this._elCourseName);
    panel.appendChild(head);

    this._courseBtns = this._buildSegmentField(panel, '코스', 'course', COURSE_OPTIONS, 'h-seg-course');

    /* 차 색상 6종 */
    var colorField = el('div', 'h-field');
    var colorHead = el('div', 'h-field-head');
    colorHead.appendChild(el('span', '', '차 색상'));
    this._elColorName = el('span', 'h-field-val', '');
    colorHead.appendChild(this._elColorName);
    colorField.appendChild(colorHead);

    var swatches = el('div', 'h-swatches');
    this._colorBtns = [];
    for (var i = 0; i < CAR_COLORS.length; i++) {
      (function (item) {
        var btn = el('button', item.light ? 'h-swatch h-swatch-light' : 'h-swatch');
        btn.type = 'button';
        btn.style.backgroundColor = item.hex;
        btn.setAttribute('aria-label', '차 색상 ' + item.name);
        btn.title = item.name;
        btn.dataset.value = item.hex;
        btn.innerHTML = ICON_CHECK;
        btn.addEventListener('click', function () {
          self._selectOption('color', item.hex);
        });
        swatches.appendChild(btn);
        self._colorBtns.push(btn);
      })(CAR_COLORS[i]);
    }
    colorField.appendChild(swatches);
    panel.appendChild(colorField);

    /* 랩 수 (1 / 3 / 5) */
    this._lapBtns = this._buildSegmentField(panel, '랩 수', 'laps', LAP_OPTIONS, 'h-seg-3');

    /* 난이도 (쉬움 / 보통 / 어려움) */
    this._levelBtns = this._buildSegmentField(panel, '난이도', 'level', LEVEL_OPTIONS, 'h-seg-3');

    /* 그래픽 (자동 / 높음 / 중간 / 낮음) */
    this._qualityBtns = this._buildSegmentField(panel, '그래픽', 'quality', QUALITY_OPTIONS, 'h-seg-4');

    /* 큰 출발 버튼 */
    var startBtn = el('button', 'h-start-btn', '출발');
    startBtn.type = 'button';
    startBtn.addEventListener('click', function () {
      self._call('onStart', self._cloneOpts());
    });
    container.appendChild(startBtn);

    /* 하단 조작법 한 줄 */
    this._elControlsBar = el('div', 'h-controls-bar', CONTROLS_PC);

    menu.appendChild(container);
    menu.appendChild(this._elControlsBar);
    root.appendChild(menu);
  };

  /** 메뉴의 세그먼트 선택 필드를 생성합니다. */
  Hud.prototype._buildSegmentField = function (panel, title, key, items, gridClass) {
    var self = this;
    var field = el('div', 'h-field');
    var head = el('div', 'h-field-head');
    head.appendChild(el('span', '', title));
    field.appendChild(head);

    var seg = el('div', 'h-seg ' + gridClass);
    var btns = [];
    for (var i = 0; i < items.length; i++) {
      (function (item) {
        var btn = el('button', 'h-seg-btn', item.label);
        if (item.detail) btn.appendChild(el('small', 'h-course-detail', item.detail));
        btn.type = 'button';
        btn.dataset.value = String(item.value);
        btn.addEventListener('click', function () {
          self._selectOption(key, item.value);
        });
        seg.appendChild(btn);
        btns.push(btn);
      })(items[i]);
    }
    field.appendChild(seg);
    panel.appendChild(field);
    return btns;
  };

  /** 일시정지 모달 DOM을 생성합니다. */
  Hud.prototype._buildPauseDom = function (root) {
    var self = this;
    var modal = el('div', 'h-modal h-hidden');
    this._elPause = modal;

    var card = el('div', 'h-card');
    card.appendChild(el('h2', 'h-card-title', '일시정지'));

    var col = el('div', 'h-btn-col');
    var btnResume = el('button', 'h-btn h-btn-primary', '계속');
    btnResume.type = 'button';
    btnResume.addEventListener('click', function () {
      self._call('onResume');
    });

    var btnRestart = el('button', 'h-btn h-btn-secondary', '다시 시작');
    btnRestart.type = 'button';
    btnRestart.addEventListener('click', function () {
      self._call('onRestart');
    });

    var btnQuit = el('button', 'h-btn h-btn-secondary', '메뉴로');
    btnQuit.type = 'button';
    btnQuit.addEventListener('click', function () {
      self._call('onQuit');
    });

    col.appendChild(btnResume);
    col.appendChild(btnRestart);
    col.appendChild(btnQuit);
    card.appendChild(col);
    modal.appendChild(card);
    root.appendChild(modal);
  };

  /** 레이스 결과 모달 DOM을 생성합니다. */
  Hud.prototype._buildResultDom = function (root) {
    var self = this;
    var modal = el('div', 'h-modal h-hidden');
    this._elResult = modal;

    var card = el('div', 'h-card h-card-wide');

    var head = el('div', 'h-card-head');
    head.appendChild(el('h2', 'h-card-title', '레이스 결과'));
    this._elResultCourse = el('span', 'h-result-course');
    head.appendChild(this._elResultCourse);
    this._elRecordBadge = el('span', 'h-record-badge h-hidden');
    this._elRecordBadge.innerHTML = ICON_RECORD + '<span>신기록</span>';
    head.appendChild(this._elRecordBadge);
    card.appendChild(head);

    var summary = el('div', 'h-res-summary');
    var bestWrap = el('div', 'h-res-best-wrap');
    bestWrap.appendChild(el('span', 'h-label', '내 최고 랩'));
    this._elResultBest = el('span', 'h-res-best-val h-num', '--:--.---');
    bestWrap.appendChild(this._elResultBest);
    summary.appendChild(bestWrap);
    card.appendChild(summary);

    var tableWrap = el('div', 'h-res-table-wrap');
    var table = el('table', 'h-res-table');
    table.innerHTML =
      '<thead><tr>' +
      '<th>순위</th><th>드라이버</th><th class="h-col-r">기록</th><th class="h-col-r">최고 랩</th>' +
      '</tr></thead>';
    this._elResultBody = document.createElement('tbody');
    table.appendChild(this._elResultBody);
    tableWrap.appendChild(table);
    card.appendChild(tableWrap);

    var row = el('div', 'h-btn-row');
    var btnRestart = el('button', 'h-btn h-btn-primary', '다시 하기');
    btnRestart.type = 'button';
    btnRestart.addEventListener('click', function () {
      self._call('onRestart');
    });

    var btnQuit = el('button', 'h-btn h-btn-secondary', '메뉴로');
    btnQuit.type = 'button';
    btnQuit.addEventListener('click', function () {
      self._call('onQuit');
    });

    row.appendChild(btnRestart);
    row.appendChild(btnQuit);
    card.appendChild(row);
    modal.appendChild(card);
    root.appendChild(modal);
  };

  /** 로딩 오버레이 DOM을 생성합니다. */
  Hud.prototype._buildLoadingDom = function (root) {
    var loading = el('div', 'h-loading h-loading-done');
    this._elLoading = loading;

    var box = el('div', 'h-loading-box');
    var title = el('div', 'h-loading-title');
    title.appendChild(el('span', 'h-loading-accent'));
    title.appendChild(el('span', '', '솔마루 GT'));
    box.appendChild(title);

    var track = el('div', 'h-loading-track');
    this._elLoadingFill = el('div', 'h-loading-fill');
    track.appendChild(this._elLoadingFill);
    box.appendChild(track);

    var meta = el('div', 'h-loading-meta');
    this._elLoadingText = el('span', '', '불러오는 중');
    this._elLoadingPct = el('span', 'h-loading-pct h-num', '0%');
    meta.appendChild(this._elLoadingText);
    meta.appendChild(this._elLoadingPct);
    box.appendChild(meta);

    loading.appendChild(box);
    root.appendChild(loading);
  };

  /** 세로 화면 회전 안내 DOM을 생성합니다. */
  Hud.prototype._buildRotateDom = function (root) {
    var rot = el('div', 'h-rotate');
    rot.innerHTML =
      ICON_ROTATE +
      '<div class="h-rotate-bar"></div>' +
      '<div class="h-rotate-text">가로로 돌려 주세요</div>';
    root.appendChild(rot);
  };

  /** 메뉴 옵션 변경을 반영하고 저장 및 미리보기 콜백을 호출합니다. */
  Hud.prototype._selectOption = function (key, value) {
    if (key === 'course' && value === this._opts.course) return;
    if (key === 'course') this._courseInfo = null;
    this._opts[key] = value;
    this._syncMenuState();
    saveOptions(this._opts);
    if (key === 'course') {
      this._call('onCourse', value);
      return;
    }
    this._call('onPreview', this._cloneOpts());
  };

  Hud.prototype.setCourse = function (course) {
    this._courseInfo = course;
    this._syncCourses();
  };

  Hud.prototype._syncCourses = function () {
    this._syncSegButtons(this._courseBtns, this._opts.course);
    for (var i = 0; i < COURSE_OPTIONS.length; i++) {
      var item = COURSE_OPTIONS[i];
      var selected = item.value === this._opts.course;
      var info = selected && this._courseInfo ? this._courseInfo : item;
      if (selected) {
        this._elCourseName.textContent = info.name || item.label;
        this._elResultCourse.textContent = this._elCourseName.textContent;
      }
      var km = Number.isFinite(info.lengthKm) ? info.lengthKm : item.lengthKm;
      this._courseBtns[i].lastElementChild.textContent =
        item.detail + (km ? ' ' + km.toFixed(1) + 'km' : '');
    }
  };

  /** 현재 옵션 값을 메뉴 UI의 활성 상태로 동기화합니다. */
  Hud.prototype._syncMenuState = function () {
    this._syncCourses();
    var i, active;
    for (i = 0; i < this._colorBtns.length; i++) {
      active = this._colorBtns[i].dataset.value === this._opts.color;
      this._colorBtns[i].classList.toggle('h-active', active);
      this._colorBtns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    this._elColorName.textContent = getColorName(this._opts.color);

    this._syncSegButtons(this._lapBtns, String(this._opts.laps));
    this._syncSegButtons(this._levelBtns, this._opts.level);
    this._syncSegButtons(this._qualityBtns, this._opts.quality);
  };

  /** 세그먼트 버튼 그룹의 활성 클래스를 갱신합니다. */
  Hud.prototype._syncSegButtons = function (btns, current) {
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].dataset.value === current;
      btns[i].classList.toggle('h-active', active);
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  };

  /** 터치 기기 및 첫 터치 입력을 감지합니다. */
  Hud.prototype._bindTouchDetection = function () {
    var self = this;

    if (global.matchMedia) {
      var mq = global.matchMedia('(pointer: coarse)');
      if (mq.matches) {
        this._setTouchMode(true);
      }
      var onMqChange = function (ev) {
        if (ev.matches) self._setTouchMode(true);
      };
      if (mq.addEventListener) {
        mq.addEventListener('change', onMqChange);
      } else if (mq.addListener) {
        mq.addListener(onMqChange);
      }
    }

    var onFirstPointer = function (e) {
      if (e.pointerType === 'touch') {
        self._setTouchMode(true);
      }
    };
    var onFirstTouch = function () {
      self._setTouchMode(true);
    };

    global.addEventListener('pointerdown', onFirstPointer, { passive: true });
    global.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
  };

  /** 터치 모드 UI 전환을 적용합니다. */
  Hud.prototype._setTouchMode = function (enabled) {
    if (this._touchMode === enabled) return;
    this._touchMode = enabled;
    this._root.classList.toggle('h-touch', enabled);
    this._elControlsBar.textContent = enabled ? CONTROLS_TOUCH : CONTROLS_PC;
    /* 미니맵 크기가 바뀌므로 다음 프레임에 캐시를 다시 그립니다 */
    this._mmCssW = 0;
    this._mmCssH = 0;
  };

  /** 다중 터치 포인터 이벤트(조향 패드 및 페달 3종)를 연결합니다. */
  Hud.prototype._bindTouchControls = function () {
    var self = this;
    var pad = this._elSteerPad;
    var gas = this._elGas;
    var brake = this._elBrake;
    var hb = this._elHb;

    var blockContext = function (e) {
      e.preventDefault();
    };
    pad.addEventListener('contextmenu', blockContext);
    gas.addEventListener('contextmenu', blockContext);
    brake.addEventListener('contextmenu', blockContext);
    hb.addEventListener('contextmenu', blockContext);

    /* 가로 조향 패드: 손가락을 댄 위치가 중심, _steerMax에서 최대, 떼면 0 */
    pad.addEventListener('pointerdown', function (e) {
      if (self._mode !== 'race' || self._steerPid !== null) return;
      e.preventDefault();
      if (e.pointerType === 'touch') self._setTouchMode(true);
      self._steerPid = e.pointerId;
      self._steerOriginX = e.clientX;
      self._steerMax = clamp(pad.clientWidth * 0.27, STEER_MAX_PX, 96);
      self._elSteerFill.style.width = self._steerMax + 'px';
      try {
        pad.setPointerCapture(e.pointerId);
      } catch (_) {}
      pad.classList.add('h-pressed');
      self.input.steer = 0;
      self._updateSteerVisual(0);
      self._syncTouchActive();
    });

    pad.addEventListener('pointermove', function (e) {
      if (e.pointerId !== self._steerPid) return;
      e.preventDefault();
      var dx = e.clientX - self._steerOriginX;
      var steer = clamp(dx / self._steerMax, -1, 1);
      if (steer === self.input.steer) return;
      self.input.steer = steer;
      self._updateSteerVisual(steer);
    });

    var endSteer = function (e) {
      if (e.pointerId !== self._steerPid) return;
      self._steerPid = null;
      self.input.steer = 0;
      pad.classList.remove('h-pressed');
      self._updateSteerVisual(0);
      self._syncTouchActive();
    };
    /* 포인터 캡처 실패 시에도 패드 밖에서 끝난 입력을 해제합니다. */
    global.addEventListener('pointerup', endSteer, true);
    global.addEventListener('pointercancel', endSteer, true);
    pad.addEventListener('lostpointercapture', endSteer);

    /* 페달 버튼 공통 바인딩 (가속 / 브레이크 / 핸드브레이크) */
    this._bindPedal(gas, '_gasPid', 'throttle', 1, 0);
    this._bindPedal(brake, '_brakePid', 'brake', 1, 0);
    this._bindPedal(hb, '_hbPid', 'handbrake', true, false);
  };

  /** 개별 터치 페달의 포인터 캡처 및 해제 이벤트를 연결합니다. */
  Hud.prototype._bindPedal = function (node, pidProp, inputProp, downVal, upVal) {
    var self = this;

    node.addEventListener('pointerdown', function (e) {
      if (self._mode !== 'race' || self[pidProp] !== null) return;
      e.preventDefault();
      if (e.pointerType === 'touch') self._setTouchMode(true);
      self[pidProp] = e.pointerId;
      try {
        node.setPointerCapture(e.pointerId);
      } catch (_) {}
      node.classList.add('h-pressed');
      self.input[inputProp] = downVal;
      self._syncTouchActive();
    });

    var release = function (e) {
      if (e.pointerId !== self[pidProp]) return;
      self[pidProp] = null;
      node.classList.remove('h-pressed');
      self.input[inputProp] = upVal;
      self._syncTouchActive();
    };
    global.addEventListener('pointerup', release, true);
    global.addEventListener('pointercancel', release, true);
    node.addEventListener('lostpointercapture', release);
  };

  /** 조향 패드 노브와 채움 바의 시각 위치를 갱신합니다. */
  Hud.prototype._updateSteerVisual = function (steer) {
    var px = steer * (this._steerMax || STEER_MAX_PX);
    this._elSteerKnob.style.transform = 'translate3d(' + px.toFixed(1) + 'px, 0, 0)';
    this._elSteerFill.style.transform = 'scaleX(' + steer.toFixed(3) + ')';
  };

  /** 현재 눌린 터치 입력 유무에 따라 hud.input.active를 갱신합니다. */
  Hud.prototype._syncTouchActive = function () {
    this.input.active =
      this._steerPid !== null ||
      this._gasPid !== null ||
      this._brakePid !== null ||
      this._hbPid !== null;
  };

  /** 모든 터치 입력을 안전하게 0으로 초기화합니다. */
  Hud.prototype._resetTouchInput = function () {
    this._steerPid = null;
    this._gasPid = null;
    this._brakePid = null;
    this._hbPid = null;

    this.input.active = false;
    this.input.steer = 0;
    this.input.throttle = 0;
    this.input.brake = 0;
    this.input.handbrake = false;

    this._elSteerPad.classList.remove('h-pressed');
    this._elGas.classList.remove('h-pressed');
    this._elBrake.classList.remove('h-pressed');
    this._elHb.classList.remove('h-pressed');
    this._updateSteerVisual(0);
  };

  /** 창 전환·비활성화·화면 회전 시 눌린 터치 입력이 남지 않게 해제합니다. */
  Hud.prototype._bindSafetyResets = function () {
    var self = this;
    var clear = function () {
      self._resetTouchInput();
    };
    global.addEventListener('blur', clear);
    global.addEventListener('pagehide', clear);
    global.addEventListener('orientationchange', clear);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) clear();
    });
    global.addEventListener('resize', function () {
      if (global.innerHeight > global.innerWidth) {
        clear();
      }
      self._mmCssW = 0;
      self._mmCssH = 0;
    });
  };

  /* =========================================================
     공개 API (DESIGN.md SM.Hud 약속)
     ========================================================= */

  /**
   * 미니맵용 닫힌 트랙 좌표를 설정합니다.
   * @param {Array<{x:number, z:number}>} points x는 오른쪽, z는 아래쪽
   */
  Hud.prototype.setTrack = function (points) {
    if (!points || points.length < 2) {
      this._trackPoints = null;
      this._mmCssW = 0;
      return;
    }
    var minX = Infinity;
    var maxX = -Infinity;
    var minZ = Infinity;
    var maxZ = -Infinity;
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
        this.setTrack(null);
        return;
      }
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    this._trackPoints = points;
    this._trackBounds.minX = minX;
    this._trackBounds.maxX = maxX;
    this._trackBounds.minZ = minZ;
    this._trackBounds.maxZ = maxZ;
    this._mmCssW = 0;
    this._rebuildTrackCache();
  };

  /** 미니맵 캔버스 크기 변화에 맞춰 트랙 선 캐시를 다시 그립니다. */
  Hud.prototype._rebuildTrackCache = function () {
    var canvas = this._elMinimap;
    var cssW = canvas.clientWidth;
    var cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return;

    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    if (cssW === this._mmCssW && cssH === this._mmCssH && dpr === this._mmDpr) {
      return;
    }

    this._mmCssW = cssW;
    this._mmCssH = cssH;
    this._mmDpr = dpr;

    var pxW = Math.round(cssW * dpr);
    var pxH = Math.round(cssH * dpr);
    canvas.width = pxW;
    canvas.height = pxH;
    this._trackCache.width = pxW;
    this._trackCache.height = pxH;

    var ctx = this._trackCacheCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var pts = this._trackPoints;
    if (!pts || pts.length < 2) return;

    var pad = 10;
    var b = this._trackBounds;
    var spanX = Math.max(b.maxX - b.minX, 1);
    var spanZ = Math.max(b.maxZ - b.minZ, 1);
    var scale = Math.min((cssW - pad * 2) / spanX, (cssH - pad * 2) / spanZ);
    var offX = (cssW - spanX * scale) * 0.5 - b.minX * scale;
    var offZ = (cssH - spanZ * scale) * 0.5 - b.minZ * scale;

    this._mmScale = scale;
    this._mmOffX = offX;
    this._mmOffZ = offZ;

    /* 닫힌 코스 선 (외곽 어두운 선 + 밝은 코스 선) */
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale + offX, pts[0].z * scale + offZ);
    for (var i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x * scale + offX, pts[i].z * scale + offZ);
    }
    ctx.closePath();

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.stroke();

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.stroke();

    /* 출발/결승선 표시 (0번 점 수직 막대) */
    var p0 = pts[0];
    var p1 = pts[1];
    var dx = p1.x - p0.x;
    var dz = p1.z - p0.z;
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    var nx = -dz / len;
    var nz = dx / len;
    var sx = p0.x * scale + offX;
    var sz = p0.z * scale + offZ;

    ctx.beginPath();
    ctx.moveTo(sx - nx * 4.5, sz - nz * 4.5);
    ctx.lineTo(sx + nx * 4.5, sz + nz * 4.5);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#e5261f';
    ctx.stroke();
  };

  /**
   * 로딩 화면 진행률과 설명을 갱신합니다. 1 이상이면 사라집니다.
   * @param {number} progress 0..1
   * @param {string} desc 설명 문구
   */
  Hud.prototype.setLoading = function (progress, desc) {
    var p = typeof progress === 'number' && isFinite(progress) ? clamp(progress, 0, 1) : 0;
    this._elLoadingFill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    this._elLoadingPct.textContent = Math.round(p * 100) + '%';
    if (typeof desc === 'string') {
      this._elLoadingText.textContent = desc;
    }
    if (p >= 1) {
      this._elLoading.classList.add('h-loading-done');
    } else {
      this._elLoading.classList.remove('h-loading-done');
    }
  };

  /**
   * 화면 상태를 전환합니다.
   * @param {'menu'|'race'|'pause'|'result'} mode
   */
  Hud.prototype.show = function (mode) {
    this._mode = mode;

    var isMenu = mode === 'menu';
    var isRace = mode === 'race';
    var isPause = mode === 'pause';
    var isResult = mode === 'result';

    this._elMenu.classList.toggle('h-hidden', !isMenu);
    this._elRace.classList.toggle('h-hidden', !(isRace || isPause));
    this._elPause.classList.toggle('h-hidden', !isPause);
    this._elResult.classList.toggle('h-hidden', !isResult);

    if (!isRace) {
      this._resetTouchInput();
      if (isMenu || isResult) {
        this.message('', 0);
      }
    } else {
      /* 주행 진입 시 기존 메뉴 버튼 포커스를 해제해 Space 입력 충돌 방지 */
      if (document.activeElement && this._root.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      this._last.countdown = undefined;
      this._rebuildTrackCache();
    }
  };

  /** 온라인 경기는 멈추거나 혼자 다시 시작할 수 없으므로 버튼을 바꿉니다. */
  Hud.prototype.setOnline = function (on) {
    var p = this._elPause.querySelectorAll('button');
    this._elPause.querySelector('.h-card-title').textContent = on ? '경기는 계속되고 있어요' : '일시정지';
    p[1].classList.toggle('h-hidden', on);
    p[2].textContent = on ? '방 나가기' : '메뉴로';
    var r = this._elResult.querySelectorAll('button');
    r[0].textContent = on ? '방으로' : '다시 하기';
    r[1].textContent = on ? '방 나가기' : '메뉴로';
  };

  /**
   * 주행 중 매 프레임 계기판과 미니맵을 갱신합니다.
   * 할당을 최소화하고 값이 바뀐 DOM 요소만 수정합니다.
   * @param {Object} state
   */
  Hud.prototype.update = function (state) {
    if (!state) return;
    this._drawMinimap(state.cars);
    var last = this._last;

    /* 순위 */
    var pos = typeof state.pos === 'number' ? state.pos | 0 : 0;
    if (pos !== last.pos) {
      last.pos = pos;
      this._elPos.textContent = pos > 0 ? '' + pos : '-';
    }
    var total = typeof state.total === 'number' ? state.total | 0 : 0;
    if (total !== last.total) {
      last.total = total;
      this._elTotal.textContent = total > 0 ? '/' + total : '/-';
    }

    /* 랩 */
    var lap = typeof state.lap === 'number' ? state.lap | 0 : 0;
    if (lap !== last.lap) {
      last.lap = lap;
      this._elLap.textContent = lap > 0 ? '' + lap : '-';
    }
    var laps = typeof state.laps === 'number' ? state.laps | 0 : 0;
    if (laps !== last.laps) {
      last.laps = laps;
      this._elLaps.textContent = laps > 0 ? '/' + laps : '/-';
    }

    /* 랩 타임 (밀리초 단위 변경 시에만 갱신) */
    var lapMs = toMs(state.lapTime);
    if (lapMs !== last.lapTimeMs) {
      last.lapTimeMs = lapMs;
      this._elLapTime.textContent = formatMs(lapMs);
    }

    var lastMs = toMs(state.lastLap);
    if (lastMs !== last.lastLapMs) {
      last.lastLapMs = lastMs;
      this._elLastLap.textContent = formatMs(lastMs);
    }

    var bestMs = toMs(state.bestLap);
    if (bestMs !== last.bestLapMs) {
      last.bestLapMs = bestMs;
      this._elBestLap.textContent = formatMs(bestMs);
    }

    /* 앞차·뒤차 간격 (0.01초 단위 변경 시에만 갱신) */
    var gapACs =
      typeof state.gapAhead === 'number' && isFinite(state.gapAhead)
        ? Math.round(Math.abs(state.gapAhead) * 100)
        : -1;
    if (gapACs !== last.gapAheadCs) {
      last.gapAheadCs = gapACs;
      this._elGapAhead.textContent = formatGapCs(gapACs, '-');
    }

    var gapBCs =
      typeof state.gapBehind === 'number' && isFinite(state.gapBehind)
        ? Math.round(Math.abs(state.gapBehind) * 100)
        : -1;
    if (gapBCs !== last.gapBehindCs) {
      last.gapBehindCs = gapBCs;
      this._elGapBehind.textContent = formatGapCs(gapBCs, '+');
    }

    /* 속도 */
    var spd = typeof state.speed === 'number' && isFinite(state.speed) ? Math.round(Math.max(0, state.speed)) : 0;
    if (spd !== last.speed) {
      last.speed = spd;
      this._elSpeed.textContent = '' + spd;
    }

    /* 단수 */
    var gear = state.gear == null ? 'N' : state.gear;
    if (gear !== last.gear) {
      last.gear = gear;
      this._elGear.textContent = gear;
    }

    /* RPM 호 및 레드존 번쩍임 */
    var rpm = typeof state.rpm === 'number' && isFinite(state.rpm) ? clamp(state.rpm, 0, 1) : 0;
    var rpmStep = Math.round(rpm * 500);
    if (rpmStep !== last.rpmStep) {
      last.rpmStep = rpmStep;
      var offset = RPM_ARC_LEN * (1 - rpmStep / 500);
      this._elRpmFill.style.strokeDashoffset = offset.toFixed(2);
    }

    var redzone = rpm >= REDZONE_START;
    if (redzone !== last.redzone) {
      last.redzone = redzone;
      this._elTacho.classList.toggle('h-redzone', redzone);
    }

    /* 역주행 / 코스 이탈 경고 */
    var wrongWay = !!state.wrongWay;
    if (wrongWay !== last.wrongWay) {
      last.wrongWay = wrongWay;
      this._elWrongWay.classList.toggle('h-hidden', !wrongWay);
    }

    var offTrack = !!state.offTrack && !wrongWay;
    if (offTrack !== last.offTrack) {
      last.offTrack = offTrack;
      this._elOffTrack.classList.toggle('h-hidden', !offTrack);
    }

    /* 카운트다운 및 출발 */
    var cd = state.countdown === undefined ? null : state.countdown;
    if (cd !== last.countdown) {
      last.countdown = cd;
      if (cd === null) {
        this._elCountdown.classList.add('h-hidden');
        this._elCountdown.classList.remove('h-countdown-go');
      } else {
        this._elCountdown.classList.remove('h-hidden');
        var isGo = cd === 0;
        this._elCountdown.classList.toggle('h-countdown-go', isGo);
        this._elCountdownInner.textContent = isGo ? '출발' : '' + cd;
        this._elCountdownInner.classList.remove('h-countdown-pop');
        void this._elCountdownInner.offsetWidth;
        this._elCountdownInner.classList.add('h-countdown-pop');
      }
    }
  };

  /** 캐시된 트랙 위에 차량 위치 점을 그립니다. */
  Hud.prototype._drawMinimap = function (cars) {
    var canvas = this._elMinimap;
    if (!this._mmObserver || !this._mmCssW ||
        this._mmDpr !== Math.min(global.devicePixelRatio || 1, 2)) {
      this._rebuildTrackCache();
    }
    if (!this._mmCssW) return;

    var ctx = this._mmCtx;
    var dpr = this._mmDpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this._trackPoints) {
      ctx.drawImage(this._trackCache, 0, 0);
    }

    if (!cars || !cars.length || !this._trackPoints) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var scale = this._mmScale;
    var offX = this._mmOffX;
    var offZ = this._mmOffZ;
    var meIdx = -1;
    var i, c, cx, cz;

    /* AI 차량 점 먼저 그리기 */
    for (i = 0; i < cars.length; i++) {
      c = cars[i];
      if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
      if (c.me) {
        meIdx = i;
        continue;
      }
      cx = c.x * scale + offX;
      cz = c.z * scale + offZ;
      ctx.beginPath();
      ctx.arc(cx, cz, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = c.color || '#c8ccd0';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.stroke();
    }

    /* 내 차는 항상 최상단에 크게 표시 */
    if (meIdx >= 0) {
      c = cars[meIdx];
      cx = c.x * scale + offX;
      cz = c.z * scale + offZ;

      ctx.beginPath();
      ctx.arc(cx, cz, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(229, 38, 31, 0.32)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cz, 5.0, 0, Math.PI * 2);
      ctx.fillStyle = '#e5261f';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  };

  /**
   * 레이스 결과 화면 데이터를 반영합니다.
   * @param {{rows:Array<{pos:number,name:string,time:number|string,best:number|string,me:boolean}>, best:number, record:boolean}} data
   */
  Hud.prototype.setResult = function (data) {
    if (!data) return;

    this._elResultBest.textContent = formatResultTime(data.best);
    this._elRecordBadge.classList.toggle('h-hidden', !data.record);

    var tbody = this._elResultBody;
    tbody.innerHTML = '';

    var rows = data.rows || [];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r) continue;
      var tr = document.createElement('tr');
      if (r.me) tr.className = 'h-res-me';

      tr.appendChild(el('td', 'h-num', r.pos != null ? '' + r.pos : '-'));
      tr.appendChild(el('td', '', r.name || '-'));
      tr.appendChild(el('td', 'h-col-r h-num', formatResultTime(r.time)));
      tr.appendChild(el('td', 'h-col-r h-num', formatResultTime(r.best)));
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
  };

  /**
   * 화면 위쪽에 짧은 알림 메시지를 표시합니다.
   * @param {string} text 메시지 내용
   * @param {number} seconds 표시 시간(초)
   */
  Hud.prototype.message = function (text, seconds) {
    var self = this;
    if (this._msgTimer) {
      global.clearTimeout(this._msgTimer);
      this._msgTimer = 0;
    }

    if (!text) {
      this._elMsg.classList.remove('h-msg-show');
      return;
    }

    this._elMsg.textContent = '' + text;
    this._elMsg.classList.add('h-msg-show');

    var ms = typeof seconds === 'number' && isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2500;
    this._msgTimer = global.setTimeout(function () {
      self._msgTimer = 0;
      self._elMsg.classList.remove('h-msg-show');
    }, ms);
  };

  SM.Hud = Hud;
})(window);
