(function() {
  var langSelect = document.getElementById('custom-lang-select');
  if (!langSelect) return;

  var defaultLang = langSelect.getAttribute('data-default-lang') || 'de';
  var curLang = localStorage.getItem('ga_lang') || defaultLang;
  if (Array.prototype.some.call(langSelect.options, function(o) { return o.value === curLang; })) {
    langSelect.value = curLang;
  }

  var csrfToken = '';
  function ensureToken() {
    if (csrfToken) return Promise.resolve(csrfToken);
    return fetch('/gen-lang.php?action=token', { cache: 'no-store', credentials: 'same-origin' })
      .then(function(r) { return r.json().then(function(d) { return { status: r.status, data: d }; }); })
      .then(function(res) {
        if (res.status === 200 && res.data && res.data.ok && res.data.csrf_token) {
          csrfToken = res.data.csrf_token;
          return csrfToken;
        }
        var err = new Error((res.data && res.data.error) || ('HTTP ' + res.status));
        err.status = res.status;
        throw err;
      });
  }

  function showOverlayError(overlay, bar, sub, err) {
    if (bar) {
      bar.style.width = '100%';
      bar.style.background = '#f85149';
    }
    if (!sub) return;

    var msg = (err && err.message) ? err.message : 'Request failed';
    var isAuthError = (err && err.status === 401) || /session/i.test(msg);

    sub.innerHTML = '';
    var text = document.createElement('div');
    text.style.color = '#ffa198';
    text.style.marginTop = '4px';
    text.textContent = isAuthError
      ? 'Bitte zuerst im KeyHelp-Panel einloggen, um die Sprache zu wechseln.'
      : ('Fehler: ' + msg);
    sub.appendChild(text);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Schließen';
    closeBtn.style.cssText = 'margin-top:12px;padding:5px 14px;border-radius:6px;border:1px solid #30363d;background:#21262d;color:#c9d1d9;font-size:12px;cursor:pointer;';
    closeBtn.onclick = function() {
      if (overlay) overlay.style.display = 'none';
      if (bar) {
        bar.style.background = '';
        bar.style.width = '0%';
      }
    };
    sub.appendChild(closeBtn);
  }

  langSelect.addEventListener('change', function() {
    var targetLang = langSelect.value;
    localStorage.setItem('ga_lang', targetLang);

    var overlay = document.getElementById('custom-gen-overlay');
    var bar = document.getElementById('custom-gen-ring');
    var sub = document.getElementById('custom-gen-status');
    var currentFile = window.location.pathname.split('/').pop() || 'index.html';
    var baseDomain = currentFile.replace(/\.[a-z]{2}\.html$/i, '').replace(/\.html$/i, '');
    var targetFile = baseDomain + '.html';

    var oldBar = document.getElementById('custom-gen-bar'); if (oldBar) oldBar.style.display = 'none';
    if (overlay) overlay.style.display = 'flex';
    if (bar) bar.style.stroke = '#1f6feb';
    var pct = 0;
    var mb = 0;
    var done = 0;
    var total = 12;
    if (typeof updateGenRing === 'function') updateGenRing(pct, mb, done, total);
    if (sub) sub.textContent = 'Generating all ' + targetLang.toUpperCase() + ' reports...';

    var timer = setInterval(function() {
      fetch('/gen-lang.php?action=status', { cache: 'no-store', credentials: 'same-origin' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(st) {
          if (!st || st.ok === false) return;
          total = Number(st.total || total || 12);
          done = Number(st.done || 0);
          mb = Number(st.mb || 0);
          pct = Number(st.pct || 0);
          if (typeof updateGenRing === 'function') updateGenRing(pct, mb, done, total);
          if (sub && st.domain) sub.textContent = (typeof gaMsg === 'function' ? gaMsg('processing', '').replace(/\.\.\.$/, '') : 'Verarbeite ') + st.domain + '...';
          if (pct >= 100 && st.running === false && !window.__gaReloadScheduled) {
            window.__gaReloadScheduled = true;
            clearInterval(timer);
            if (typeof updateGenRing === 'function') updateGenRing(100, mb, total, total);
            if (sub) sub.textContent = gaMsg('done');
            var _p = window.location.pathname; var dir = _p.slice(0, _p.lastIndexOf('/') + 1);
            setTimeout(function() {
              window.location.href = dir + targetFile + '?t=' + Date.now();
            }, 3000);
          }
        })
        .catch(function() {});
    }, 300);

    ensureToken()
      .then(function(tok) {
        return fetch('/gen-lang.php?lang=' + encodeURIComponent(targetLang) + '&domain=' + encodeURIComponent(baseDomain), {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': tok }
        });
      })
      .then(function(r) { return r.json().then(function(d) { return { status: r.status, data: d }; }); })
      .then(function(res) {
        if (res.status === 200 && res.data && res.data.ok) {
          if (res.data.csrf_token) csrfToken = res.data.csrf_token;
          setTimeout(function() {
            if (!window.__gaReloadScheduled) {
              window.__gaReloadScheduled = true;
              clearInterval(timer);
              if (sub) sub.textContent = gaMsg('done');
              if (typeof updateGenRing === 'function') updateGenRing(100, mb, total, total);
              var _p = window.location.pathname; var dir = _p.slice(0, _p.lastIndexOf('/') + 1);
              setTimeout(function() {
                window.location.href = dir + targetFile + '?t=' + Date.now();
              }, 3000);
            }
          }, 1500);
        } else {
          var err = new Error((res.data && res.data.error) || ('HTTP ' + res.status));
          err.status = res.status;
          showOverlayError(overlay, bar, sub, err);
        }
      })
      .catch(function(err) {
        clearInterval(timer);
        showOverlayError(overlay, bar, sub, err);
      });
  });
})();


(function attachGoAccessLogModal() {
  function isDe() {
    var l = (window.__gaTargetLang || '').toLowerCase();
    if (!l) {
      var sel = document.getElementById('custom-lang-select');
      if (sel && sel.value) l = String(sel.value).toLowerCase();
    }
    if (!l) {
      var nav = (navigator.language || '').toLowerCase();
      return nav.indexOf('de') === 0;
    }
    return l === 'de';
  }

  function ensureModal() {
    var modal = document.getElementById('custom-log-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'custom-log-modal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(5,8,14,0.82);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:20px;';
    modal.innerHTML =
      '<div style="width:min(920px,96vw);max-height:84vh;display:flex;flex-direction:column;background:#121824;border:1px solid #232d42;border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,0.7);overflow:hidden;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid #232d42;background:#0e131d;">' +
          '<div>' +
            '<div id="custom-log-title" style="font-size:14px;font-weight:600;color:#e6edf3;"></div>' +
            '<div id="custom-log-source" style="font-size:11.5px;color:#8b949e;margin-top:2px;"></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
            '<button type="button" id="custom-log-refresh" style="padding:6px 10px;border-radius:7px;background:#1b2538;border:1px solid #2c3b57;color:#dbeafe;font-size:12px;font-weight:600;cursor:pointer;"></button>' +
            '<button type="button" id="custom-log-close" style="padding:6px 10px;border-radius:7px;background:#261820;border:1px solid #522836;color:#fca5a5;font-size:12px;font-weight:600;cursor:pointer;"></button>' +
          '</div>' +
        '</div>' +
        '<pre id="custom-log-pre" style="margin:0;padding:14px 16px;min-height:240px;overflow:auto;flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:1.45;color:#d6dee8;background:#090d14;white-space:pre-wrap;word-break:break-word;"></pre>' +
      '</div>';
    document.body.appendChild(modal);

    modal.addEventListener('click', function(ev) {
      if (ev.target === modal) modal.style.display = 'none';
    });
    document.getElementById('custom-log-close').addEventListener('click', function() {
      modal.style.display = 'none';
    });
    document.getElementById('custom-log-refresh').addEventListener('click', function() {
      loadLog();
    });
    document.addEventListener('keydown', function(ev) {
      if (ev.key === 'Escape' && modal.style.display === 'flex') modal.style.display = 'none';
    });
    return modal;
  }

  function loadLog() {
    var de = isDe();
    var titleEl = document.getElementById('custom-log-title');
    var refreshBtn = document.getElementById('custom-log-refresh');
    var closeBtn = document.getElementById('custom-log-close');
    var sourceEl = document.getElementById('custom-log-source');
    var preEl = document.getElementById('custom-log-pre');
    if (titleEl) titleEl.textContent = de ? 'Log-Ansicht (letzte 200 Zeilen)' : 'Log Viewer (last 200 lines)';
    if (refreshBtn) refreshBtn.textContent = de ? 'Aktualisieren' : 'Refresh';
    if (closeBtn) closeBtn.textContent = de ? 'Schließen' : 'Close';
    if (preEl) preEl.textContent = de ? 'Lade Log...' : 'Loading log...';

    fetch('log-view.php?t=' + Date.now(), { cache: 'no-store' })
      .then(function(res) { return res.json().then(function(d) { return { ok: res.ok, status: res.status, data: d }; }); })
      .then(function(info) {
        if (!info.ok || !info.data || info.data.ok === false) {
          if (preEl) preEl.textContent = (info.data && info.data.error) ? info.data.error : ('HTTP ' + info.status);
          return;
        }
        if (sourceEl) sourceEl.textContent = info.data.source || '';
        if (preEl) {
          preEl.textContent = info.data.content || '';
          preEl.scrollTop = preEl.scrollHeight;
        }
      })
      .catch(function(err) {
        if (preEl) preEl.textContent = String(err);
      });
  }

  document.addEventListener('click', function(e) {
    var btn = e.target && e.target.closest ? e.target.closest('#custom-log-btn') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    var modal = ensureModal();
    modal.style.display = 'flex';
    loadLog();
  }, true);
})();

(function fixGoAccessLayout() {
  if (document.getElementById('custom-ga-layout-fix')) return;

  const style = document.createElement('style');
  style.id = 'custom-ga-layout-fix';
  style.textContent = `
    @media (min-width: 992px) {
      body > .container-fluid {
        width: auto !important;
        max-width: calc(100vw - var(--ga-nav-offset, 265px)) !important;
        margin-left: var(--ga-nav-offset, 265px) !important;
        padding-left: 18px !important;
        padding-right: 18px !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
        transition: margin-left 0.15s ease, max-width 0.15s ease;
      }
      body > .container-fluid .row,
      body > .container-fluid [class*="col-"] {
        max-width: 100% !important;
        min-width: 0 !important;
      }
      body > .container .col-md-12 {
        float: none !important;
        width: 100% !important;
      }
    }
  `;
  document.head.appendChild(style);

  function syncNavOffset() {
    if (window.innerWidth < 992) {
      document.documentElement.style.setProperty('--ga-nav-offset', '0px');
      return;
    }
    const baseOffset = 265;
    const nav = document.querySelector('body > nav');
    if (!nav) {
      document.documentElement.style.setProperty('--ga-nav-offset', baseOffset + 'px');
      return;
    }
    const rect = nav.getBoundingClientRect();
    const rightPos = rect.width > 0 ? Math.round(rect.right) : baseOffset;
    const offset = Math.max(baseOffset, rightPos);
    document.documentElement.style.setProperty('--ga-nav-offset', offset + 'px');
  }

  syncNavOffset();
  window.addEventListener('resize', syncNavOffset);
  if (typeof ResizeObserver !== 'undefined') {
    const nav = document.querySelector('body > nav');
    if (nav) {
      const ro = new ResizeObserver(syncNavOffset);
      ro.observe(nav);
    }
  }
})();

(function initVersionCheck() {
  const box = document.getElementById('custom-version-box');
  if (!box) return;

  const isGerman = (navigator.language || '').toLowerCase().startsWith('de');
  const currentVer = (box.getAttribute('data-current-version') || '1.0.0').trim();
  const repoUrl = 'https://github.com/NicoMSH-plugins/KeyHelp-GoAccess-Multi-Language';
  const rawUrl = 'https://raw.githubusercontent.com/NicoMSH-plugins/KeyHelp-GoAccess-Multi-Language/main/VERSION';
  const cacheKey = 'ga_git_version_cache_v1';
  const ttlMs = 5 * 60 * 1000;

  function parseVer(v) {
    return String(v || '0.0.0')
      .replace(/^v/i, '')
      .split('.')
      .map(n => Number.parseInt(n, 10) || 0);
  }

  function isNewer(remoteVer, localVer) {
    const a = parseVer(remoteVer);
    const b = parseVer(localVer);
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x > y) return true;
      if (x < y) return false;
    }
    return false;
  }

function waitForRunnerFinish(sub, maxWaitMs) {
    const limit = maxWaitMs || 180000;
    const startedAt = Date.now();
    let sawRunning = false;

    return new Promise((resolve) => {
      function check() {
        fetch('/gen-lang.php?action=status', { cache: 'no-store', credentials: 'same-origin' })
          .then(r => (r.ok ? r.json() : null))
          .then(st => {
            if (st && st.ok !== false) {
              const pct = Number(st.pct || 0);
              const mb = Number(st.mb || 0);
              const done = Number(st.done || 0);
              const total = Number(st.total || 1);
              if (st.running === true || pct < 100) sawRunning = true;
              if (typeof updateGenRing === 'function') {
                updateGenRing(pct, mb, done, total || 1);
              }
              if (sub && st.domain) {
                sub.textContent = String(st.domain);
              }
              const elapsed = Date.now() - startedAt;
              if (st.running === false && pct >= 100 && (sawRunning || elapsed >= 1200)) {
                if (typeof updateGenRing === 'function') updateGenRing(100, mb, total || 1, total || 1);
                resolve();
                return;
              }
            }
            if ((Date.now() - startedAt) >= limit) {
              resolve();
              return;
            }
            setTimeout(check, 600);
          })
          .catch(() => {
            if ((Date.now() - startedAt) >= limit) {
              resolve();
              return;
            }
            setTimeout(check, 1000);
          });
      }
      setTimeout(check, 500);
    });
  }

  function triggerSelfUpdate(btn, targetVer) {
    if (!btn || btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    btn.disabled = true;
    const origText = btn.textContent;
    btn.textContent = isGerman ? 'Update läuft...' : 'Updating...';

    const overlay = document.getElementById('custom-gen-overlay');
    const bar = document.getElementById('custom-gen-ring');
    const sub = document.getElementById('custom-gen-status');
    const oldBar = document.getElementById('custom-gen-bar');
    if (oldBar) oldBar.style.display = 'none';
    if (overlay) {
      overlay.classList.add('active');
      overlay.style.display = 'flex';
    }
    if (bar) bar.style.stroke = '#1f6feb';
    if (typeof updateGenRing === 'function') updateGenRing(5, 0, 0, 1);
    if (sub) sub.textContent = isGerman ? 'Starte Update auf v' + targetVer + '...' : 'Starting update to v' + targetVer + '...';

    fetch('/gen-lang.php?action=token', { credentials: 'same-origin' })
      .then(r => r.json())
      .then(tok => {
        const headers = { 'X-Requested-With': 'XMLHttpRequest' };
        if (tok && tok.csrf_token) headers['X-CSRF-Token'] = tok.csrf_token;
        return fetch('/gen-lang.php?action=update', {
          method: 'POST',
          credentials: 'same-origin',
          headers
        });
      })
      .then(r => r.json())
      .then(res => {
        if (res && res.ok) {
          try { localStorage.removeItem(cacheKey); } catch (_) {}
          void waitForRunnerFinish(sub, 180000).then(() => {
            if (sub) sub.textContent = isGerman ? 'Fertig! Lade neu...' : 'Done! Reloading...';
            setTimeout(() => {
              const p = window.location.pathname;
              const currentFile = p.slice(p.lastIndexOf('/') + 1) || 'index.html';
              const dir = p.slice(0, p.lastIndexOf('/') + 1);
              window.location.href = dir + currentFile + '?t=' + Date.now();
            }, 800);
          });
        } else {
          throw new Error((res && res.error) || 'Update failed');
        }
      })
      .catch(err => {
        if (overlay) {
          overlay.classList.remove('active');
          overlay.style.display = 'none';
        }
        btn.disabled = false;
        btn.dataset.busy = '0';
        btn.textContent = origText;
        alert((isGerman ? 'Update fehlgeschlagen: ' : 'Update failed: ') + err.message);
      });
  }

  const readmeRawUrl = 'https://raw.githubusercontent.com/NicoMSH-plugins/KeyHelp-GoAccess-Multi-Language/main/README.md';
  let latestChangelog = [];
  let activeTooltipEl = null;

  function stripMdLinks(text) {
    let out = '';
    let i = 0;
    while (i < text.length) {
      if (text[i] === '[') {
        const closeBracket = text.indexOf(']', i + 1);
        if (closeBracket > i + 1 && text[closeBracket + 1] === '(') {
          const closeParen = text.indexOf(')', closeBracket + 2);
          if (closeParen > closeBracket + 2) {
            out += text.slice(i + 1, closeBracket);
            i = closeParen + 1;
            continue;
          }
        }
      }
      out += text[i];
      i += 1;
    }
    return out;
  }

  function cleanInlineMd(str) {
    const normalized = stripMdLinks(String(str || ''));
    return normalized
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();
  }

  function parseReadmeChangelog(mdText) {
    const entries = [];
    if (!mdText) return entries;
    const sectionMatch = mdText.match(/##\s+Changelog\b[^\n]*\n([\s\S]*?)(?=\n##\s+|\n<details>|$)/i);
    const scope = sectionMatch ? (sectionMatch[1] || sectionMatch[0]) : mdText;
    const lines = scope.split(/\r?\n/);
    let current = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const hdr = line.match(/^###\s+v?([0-9]+(?:\.[0-9]+)+)(?:\s*\(([^)]+)\))?/i);
      if (hdr) {
        if (current) entries.push(current);
        current = {
          version: hdr[1].trim(),
          date: (hdr[2] || '').trim(),
          items: []
        };
        continue;
      }
      if (!current) continue;
      if (/^##+\s+/.test(line) || line === '<details>' || line === '</details>' || line === '---') {
        entries.push(current);
        current = null;
        continue;
      }
      const bullet = line.match(/^[-*]\s+(.+)/);
      if (bullet) {
        const rawItem = bullet[1].trim();
        const boldColon = rawItem.match(/^\*\*([^*]+)\*\*:\s*(\S.*)$/);
        const cleaned = cleanInlineMd(rawItem);
        const plainColon = !boldColon ? cleaned.match(/^([^:\r\n]{2,80}):\s+(\S.*)$/) : null;
        if (boldColon) {
          current.items.push({
            title: cleanInlineMd(boldColon[1]),
            detail: cleanInlineMd(boldColon[2])
          });
        } else if (plainColon) {
          current.items.push({
            title: plainColon[1].trim(),
            detail: plainColon[2].trim()
          });
        } else {
          current.items.push({
            title: '',
            detail: cleaned
          });
        }
      }
    }
    if (current) entries.push(current);
    return entries.sort((a, b) => (isNewer(a.version, b.version) ? -1 : isNewer(b.version, a.version) ? 1 : 0));
  }

  function hideUpdateTooltip() {
    if (activeTooltipEl && activeTooltipEl.parentNode) {
      activeTooltipEl.parentNode.removeChild(activeTooltipEl);
    }
    activeTooltipEl = null;
  }

  function showUpdateTooltip(anchorBtn, targetVer) {
    hideUpdateTooltip();
    if (!anchorBtn) return;

    const match = latestChangelog.find(e => e.version === targetVer) || latestChangelog[0] || null;
    const tip = document.createElement('div');
    tip.id = 'custom-update-tooltip';
    tip.style.cssText = [
      'position:fixed',
      'z-index:100000',
      'width:310px',
      'max-width:calc(100vw - 24px)',
      'background:#0f172a',
      'border:1px solid rgba(56,189,248,0.45)',
      'border-radius:10px',
      'padding:10px 12px',
      'box-shadow:0 12px 30px rgba(0,0,0,0.55)',
      'color:#e2e8f0',
      'font-size:12px',
      'line-height:1.45',
      'pointer-events:none'
    ].join(';');

    const title = document.createElement('div');
    title.style.cssText = 'font-weight:700;color:#7dd3fc;margin-bottom:6px;display:flex;justify-content:space-between;gap:8px;';
    const headingVer = match ? `v${match.version}` : `v${targetVer}`;
    title.textContent = isGerman ? `Neu in ${headingVer}` : `New in ${headingVer}`;
    if (match && match.date) {
      const dt = document.createElement('span');
      dt.style.cssText = 'font-weight:500;color:#94a3b8;font-size:11px;';
      dt.textContent = match.date;
      title.appendChild(dt);
    }
    tip.appendChild(title);

    if (match && match.items.length > 0) {
      const ul = document.createElement('ul');
      ul.style.cssText = 'margin:0;padding-left:15px;display:flex;flex-direction:column;gap:5px;';
      match.items.forEach(it => {
        const li = document.createElement('li');
        if (it.title) {
          const b = document.createElement('strong');
          b.style.color = '#f8fafc';
          b.textContent = it.title + ': ';
          li.appendChild(b);
        }
        li.appendChild(document.createTextNode(it.detail));
        ul.appendChild(li);
      });
      tip.appendChild(ul);
    } else {
      const empty = document.createElement('div');
      empty.style.color = '#94a3b8';
      empty.textContent = isGerman
        ? 'Details folgen im Changelog der README.'
        : 'Details will appear in the README changelog.';
      tip.appendChild(empty);
    }

    document.body.appendChild(tip);
    activeTooltipEl = tip;

    const rect = anchorBtn.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = rect.right + 10;
    if (left + tipRect.width > window.innerWidth - 12) {
      left = Math.max(12, rect.left - tipRect.width - 10);
    }
    if (rect.left + tipRect.width <= window.innerWidth - 12 && rect.right + tipRect.width > window.innerWidth - 12) {
      left = Math.max(12, Math.min(rect.left, window.innerWidth - tipRect.width - 12));
    }
    let top = rect.top + (rect.height / 2) - (tipRect.height / 2);
    if (top < 12) top = 12;
    if (top + tipRect.height > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - tipRect.height - 12);
    }
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function openHistoryModal() {
    const existing = document.getElementById('custom-changelog-modal');
    if (existing) existing.remove();
    hideUpdateTooltip();

    const backdrop = document.createElement('div');
    backdrop.id = 'custom-changelog-modal';
    backdrop.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:100001',
      'background:rgba(2,6,23,0.76)',
      'backdrop-filter:blur(3px)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px'
    ].join(';');

    const dialog = document.createElement('div');
    dialog.style.cssText = [
      'width:100%',
      'max-width:660px',
      'max-height:82vh',
      'background:#0f172a',
      'border:1px solid #24324a',
      'border-radius:12px',
      'box-shadow:0 24px 60px rgba(0,0,0,0.65)',
      'display:flex',
      'flex-direction:column',
      'overflow:hidden',
      'color:#e2e8f0'
    ].join(';');

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #1e293b;background:#111c33;';

    const hTitle = document.createElement('div');
    hTitle.style.cssText = 'font-size:15px;font-weight:700;color:#f8fafc;';
    hTitle.textContent = isGerman ? 'Versionshistorie & Changelog' : 'Version History & Changelog';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', isGerman ? 'Schließen' : 'Close');
    closeBtn.style.cssText = 'background:transparent;border:1px solid #334155;color:#cbd5e1;width:30px;height:30px;border-radius:8px;font-size:18px;line-height:1;cursor:pointer;';

    function closeModal() {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    }
    function onKey(ev) {
      if (ev.key === 'Escape') closeModal();
    }
    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', onKey);

    header.appendChild(hTitle);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.style.cssText = 'padding:16px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;';

    if (!latestChangelog || latestChangelog.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.style.cssText = 'padding:18px;border-radius:10px;background:#162036;color:#94a3b8;font-size:13px;text-align:center;';
      emptyBox.textContent = isGerman
        ? 'Keine Changelog-Einträge gefunden.'
        : 'No changelog entries found.';
      body.appendChild(emptyBox);
    } else {
      latestChangelog.forEach(entry => {
        const isCurrent = parseVer(entry.version).join('.') === parseVer(currentVer).join('.');
        const card = document.createElement('div');
        card.style.cssText = [
          'padding:12px 14px',
          'border-radius:10px',
          'background:#131d33',
          isCurrent ? 'border:1px solid rgba(56,189,248,0.5)' : 'border:1px solid #1e293b'
        ].join(';');

        const topRow = document.createElement('div');
        topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;';

        const leftMeta = document.createElement('div');
        leftMeta.style.cssText = 'display:flex;align-items:center;gap:8px;';

        const vTag = document.createElement('span');
        vTag.style.cssText = 'font-weight:700;font-size:13.5px;color:#7dd3fc;';
        vTag.textContent = 'v' + entry.version;
        leftMeta.appendChild(vTag);

        if (isCurrent) {
          const badge = document.createElement('span');
          badge.style.cssText = 'font-size:11px;font-weight:600;padding:2px 7px;border-radius:999px;background:rgba(56,189,248,0.16);color:#7dd3fc;border:1px solid rgba(56,189,248,0.35);';
          badge.textContent = isGerman ? 'Installiert' : 'Installed';
          leftMeta.appendChild(badge);
        }

        topRow.appendChild(leftMeta);

        if (entry.date) {
          const dTag = document.createElement('span');
          dTag.style.cssText = 'font-size:12px;color:#94a3b8;';
          dTag.textContent = entry.date;
          topRow.appendChild(dTag);
        }
        card.appendChild(topRow);

        const list = document.createElement('ul');
        list.style.cssText = 'margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px;font-size:12.5px;line-height:1.45;color:#cbd5e1;';
        entry.items.forEach(it => {
          const li = document.createElement('li');
          if (it.title) {
            const strong = document.createElement('strong');
            strong.style.color = '#f8fafc';
            strong.textContent = it.title + ': ';
            li.appendChild(strong);
          }
          li.appendChild(document.createTextNode(it.detail));
          list.appendChild(li);
        });
        card.appendChild(list);
        body.appendChild(card);
      });
    }

    dialog.appendChild(header);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
  }

  function makeVersionTrigger() {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.title = isGerman ? 'Versionshistorie anzeigen' : 'Show version history';
    trigger.style.cssText = [
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'gap:5px',
      'width:100%',
      'background:transparent',
      'border:none',
      'color:#94a3b8',
      'font-size:11.5px',
      'line-height:1.35',
      'padding:2px 4px',
      'border-radius:6px',
      'cursor:pointer'
    ].join(';');
    trigger.addEventListener('mouseenter', () => { trigger.style.color = '#e2e8f0'; });
    trigger.addEventListener('mouseleave', () => { trigger.style.color = '#94a3b8'; });
    trigger.addEventListener('click', openHistoryModal);
    return trigger;
  }

  function renderVersion(remoteVer) {
    const cleanRemote = String(remoteVer || '').trim().replace(/^v/i, '');
    box.textContent = '';

    if (cleanRemote && isNewer(cleanRemote, currentVer)) {
      const btnText = isGerman
        ? `Update auf v${cleanRemote}`
        : `Update to v${cleanRemote}`;

      const verLabel = makeVersionTrigger();
      verLabel.style.marginBottom = '4px';
      verLabel.textContent = `v${currentVer} → v${cleanRemote}`;

      const updBtn = document.createElement('button');
      updBtn.type = 'button';
      updBtn.id = 'custom-update-btn';
      updBtn.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:7px 10px;border-radius:8px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;font-size:12px;font-weight:600;cursor:pointer;';
      updBtn.textContent = btnText;
      updBtn.addEventListener('mouseenter', () => showUpdateTooltip(updBtn, cleanRemote));
      updBtn.addEventListener('focus', () => showUpdateTooltip(updBtn, cleanRemote));
      updBtn.addEventListener('mouseleave', hideUpdateTooltip);
      updBtn.addEventListener('blur', hideUpdateTooltip);
      updBtn.addEventListener('click', () => {
        hideUpdateTooltip();
        triggerSelfUpdate(updBtn, cleanRemote);
      });

      box.appendChild(verLabel);
      box.appendChild(updBtn);
    } else {
      const statusTrigger = makeVersionTrigger();
      statusTrigger.textContent = isGerman ? `v${currentVer} · Aktuell` : `v${currentVer} · Up to date`;
      box.appendChild(statusTrigger);
    }
  }

  function saveCache(ver, changelog) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), ver, changelog }));
    } catch (_) {}
  }

  function fetchReadmeAndApply(ver) {
    return fetch(readmeRawUrl, { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(md => {
        const parsed = parseReadmeChangelog(md);
        if (parsed.length > 0) {
          latestChangelog = parsed;
        }
        saveCache(ver, latestChangelog);
      })
      .catch(() => {
        saveCache(ver, latestChangelog);
      });
  }

  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && cached.ts && (Date.now() - cached.ts) < ttlMs && cached.ver) {
        if (Array.isArray(cached.changelog) && cached.changelog.length > 0) {
          latestChangelog = cached.changelog;
          renderVersion(cached.ver);
          return;
        }
        renderVersion(cached.ver);
        void fetchReadmeAndApply(cached.ver);
        return;
      }
    }
  } catch (_) {}

  fetch(rawUrl, { cache: 'no-store' })
    .then(r => r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status)))
    .then(txt => {
      const ver = txt.trim().replace(/^v/i, '');
      if (!ver) return;
      renderVersion(ver);
      void fetchReadmeAndApply(ver);
    })
    .catch(() => {
      const statusTrigger = makeVersionTrigger();
      statusTrigger.textContent = `v${currentVer}`;
      box.textContent = '';
      box.appendChild(statusTrigger);
      void fetchReadmeAndApply(currentVer);
    });
})();
