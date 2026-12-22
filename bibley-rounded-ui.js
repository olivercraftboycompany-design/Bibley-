(function () {
  'use strict';

  var STORAGE_KEY = 'bibley.uiShape';
  var VALID = ['pill', 'rounded', 'square'];
  var DEFAULT_SHAPE = 'pill';
  var ROW_ATTR = 'data-brui-shape-row';

  function normalize(shape) {
    var s = String(shape || '').trim().toLowerCase();
    return VALID.indexOf(s) !== -1 ? s : DEFAULT_SHAPE;
  }

  function get() {
    try {
      return normalize(window.localStorage.getItem(STORAGE_KEY));
    } catch (e) {
      return DEFAULT_SHAPE;
    }
  }

  function syncLegacyClasses(shape) {
    var root = document.documentElement;
    var body = document.body;
    [root, body].forEach(function (el) {
      if (!el || !el.classList) return;
      el.classList.remove('bs-r-round', 'bs-r-square');
      if (shape === 'rounded') {
        el.classList.add('bs-r-round');
      } else if (shape === 'square') {
        el.classList.add('bs-r-square');
      }
    });
  }

  function syncButtons(shape) {
    var buttons = document.querySelectorAll('.brui-shape-group button[data-shape]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var active = btn.getAttribute('data-shape') === shape;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  }

  function apply(shape) {
    var next = normalize(shape);
    document.documentElement.setAttribute('data-ui-shape', next);
    syncLegacyClasses(next);
    syncButtons(next);
    return next;
  }

  function set(shape) {
    var next = normalize(shape);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      /* ignore storage errors */
    }
    return apply(next);
  }

  function findSettingsContainer() {
    var selectors = [
      '#settingsModal .st-body',
      '#settingsModal .settings-list',
      '#settingsModal .fx-settings',
      '#settingsModal',
      '.st-body',
      '.fx-settings',
      '.settings-list'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }

  function createShapeRow() {
    var row = document.createElement('div');
    row.setAttribute(ROW_ATTR, 'true');
    row.className = 'brui-shape-row';
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '0.75rem';
    row.style.flexWrap = 'wrap';
    row.style.padding = '0.65rem 0';

    var label = document.createElement('span');
    label.className = 'brui-shape-label';
    label.textContent = 'UI Shape';
    label.style.fontWeight = '600';

    var group = document.createElement('div');
    group.className = 'brui-shape-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'UI Shape');

    var options = [
      { value: 'pill', label: 'Pill' },
      { value: 'rounded', label: 'Rounded' },
      { value: 'square', label: 'Square' }
    ];
    var current = get();

    options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-shape', opt.value);
      btn.textContent = opt.label;
      var active = current === opt.value;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) btn.classList.add('active');
      btn.addEventListener('click', function () {
        set(opt.value);
      });
      group.appendChild(btn);
    });

    row.appendChild(label);
    row.appendChild(group);
    return row;
  }

  function injectSettingsControl() {
    var container = findSettingsContainer();
    if (!container) return;
    if (container.querySelector('[' + ROW_ATTR + ']')) {
      syncButtons(get());
      return;
    }
    container.appendChild(createShapeRow());
  }

  function startObserver() {
    if (typeof MutationObserver === 'undefined' || !document.documentElement) return;
    var scheduled = false;
    var observer = new MutationObserver(function () {
      if (scheduled) return;
      scheduled = true;
      var run = function () {
        scheduled = false;
        injectSettingsControl();
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(run);
      } else {
        window.setTimeout(run, 50);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  window.BibleyUIShape = {
    get: get,
    set: set,
    apply: apply
  };

  // Apply immediately to avoid FOUC
  apply(get());

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      apply(get());
      injectSettingsControl();
      startObserver();
    });
  } else {
    injectSettingsControl();
    startObserver();
  }
})();
