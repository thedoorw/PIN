// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  applyObjectTrack,
  clearSnapMagnet,
  cmdInput,
  draftingAppSettings,
  draftingClearTransient,
  log,
  rankSnapCandidates,
  resolveSnapMagnet,
  safeCloneForSave,
  saveCadTrackingSettings,
  snapCandidateId,
  snapMagnetConfig,
  snapMagnetState,
  snapmark,
  toggle,
  wrap
} from '../platform/core/core.js';

(() => {
  'use strict';
  const DP = 'iCAD Drafting Precision v0.1';
  const OSMODE_BITS = {
    ENDPOINT: 1,
    MIDPOINT: 2,
    CENTER: 4,
    NODE: 8,
    QUADRANT: 16,
    INTERSECTION: 32,
    INSERTSNAP: 64,
    PERP: 128,
    TANGENT: 256,
    NEAREST: 512,
    GEOCENTER: 1024,
    APPINT: 2048,
    EXTENSION: 4096,
    PARALLEL: 8192
  };
  const TYPE_TO_SETTING = {
    END: 'ENDPOINT',
    MID: 'MIDPOINT',
    CEN: 'CENTER',
    NODE: 'NODE',
    QUAD: 'QUADRANT',
    INT: 'INTERSECTION',
    INS: 'INSERTSNAP',
    PERP: 'PERP',
    TAN: 'TANGENT',
    NEA: 'NEAREST',
    GCE: 'GEOCENTER',
    APP: 'APPINT',
    EXT: 'EXTENSION',
    PAR: 'PARALLEL'
  };

  function osmodeValue() {
    let n = 0;
    for (const [k, b] of Object.entries(OSMODE_BITS))
      if (S.osnapSettings[k]) n |= b;
    if (!S.flags.OSNAP) n |= 16384;
    return n
  }

  function setOsmode(v) {
    let n = Math.max(0, Math.floor(Number(v) || 0)),
      suppressed = !!(n & 16384);
    n &= ~16384;
    for (const [k, b] of Object.entries(OSMODE_BITS)) S.osnapSettings[k] = !!(n & b);
    S.flags.OSNAP = !suppressed;
    S.osnapMode = 'PERSISTENT';
    saveCadTrackingSettings();
    R.updateStatusToggles();
    clearSnapMagnet('osmode');
    return osmodeValue()
  }

  function setAperture(v) {
    draftingAppSettings.aperturePx = Math.max(1, Math.min(50, Number(v) || 12));
    snapMagnetConfig.acquirePx = draftingAppSettings.aperturePx;
    snapMagnetConfig.releasePx = Math.max(snapMagnetConfig.acquirePx + 4, Math.round(snapMagnetConfig.acquirePx * 1.5));
    saveCadTrackingSettings();
    clearSnapMagnet('aperture');
    return draftingAppSettings.aperturePx
  }

  function setDocSpacing(kind, x, y = x) {
    x = Math.max(1e-9, Number(x) || 20);
    y = Math.max(1e-9, Number(y) || x);
    if (kind === 'SNAP') {
      S.draftingDocumentSettings.snapX = x;
      S.draftingDocumentSettings.snapY = y;
      S.grid = x
    } else {
      S.draftingDocumentSettings.gridX = x;
      S.draftingDocumentSettings.gridY = y
    }
    window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-' + kind.toLowerCase() + '-spacing');
    R.draw();
    return {
      x,
      y
    }
  }

  function draftingGridCommand(args = []) {
    const a = args.map(x => String(x).toUpperCase());
    if (!a.length) {
      log(`GRID ${S.flags.GRID?'ON':'OFF'} · ${S.draftingDocumentSettings.gridX},${S.draftingDocumentSettings.gridY}`);
      return true
    }
    if (['ON', 'OFF'].includes(a[0])) {
      if (S.flags.GRID !== (a[0] === 'ON')) toggle('GRID');
      return true
    }
    if (a[0] === 'ASPECT' && args.length >= 3) {
      setDocSpacing('GRID', args[1], args[2]);
      S.flags.GRID = true;
      R.updateStatusToggles();
      return true
    }
    const n = Number(args[0]);
    if (n > 0) {
      setDocSpacing('GRID', n, n);
      S.flags.GRID = true;
      R.updateStatusToggles();
      return true
    }
    log('GRID: ON / OFF / spacing / Aspect X Y');
    return true
  }
  G.draftingGridCommand = draftingGridCommand;

  function setToggle(name, on) {
    const k = String(name).toUpperCase();
    if (typeof on === 'boolean' && S.flags[k] === on) return true;
    toggle(k);
    return true
  }

  function parseOnOff(arg, current) {
    const a = String(arg || '').toUpperCase();
    if (a === 'ON' || a === '1') return true;
    if (a === 'OFF' || a === '0') return false;
    return !current
  }

  function osnapCommand(args = []) {
    if (!args.length) {
      R.renderOsnapPanel?.();
      log(`OSNAP running modes: ${Object.keys(S.osnapSettings).filter(k=>S.osnapSettings[k]).join(', ')||'None'}`);
      return true
    }
    const text = args.join(' ').toUpperCase();
    if (['ON', 'OFF'].includes(text)) {
      setToggle('OSNAP', text === 'ON');
      return true
    }
    const tokens = text.split(/[,\s]+/).filter(Boolean);
    const map = {
      END: 'ENDPOINT',
      ENDPOINT: 'ENDPOINT',
      MID: 'MIDPOINT',
      MIDPOINT: 'MIDPOINT',
      CEN: 'CENTER',
      CENTER: 'CENTER',
      NODE: 'NODE',
      QUAD: 'QUADRANT',
      QUADRANT: 'QUADRANT',
      INT: 'INTERSECTION',
      INTERSECTION: 'INTERSECTION',
      EXT: 'EXTENSION',
      EXTENSION: 'EXTENSION',
      INS: 'INSERTSNAP',
      INSERTION: 'INSERTSNAP',
      PER: 'PERP',
      PERP: 'PERP',
      PERPENDICULAR: 'PERP',
      TAN: 'TANGENT',
      TANGENT: 'TANGENT',
      NEA: 'NEAREST',
      NEAREST: 'NEAREST',
      APP: 'APPINT',
      APPARENT: 'APPINT',
      PAR: 'PARALLEL',
      PARALLEL: 'PARALLEL',
      GCE: 'GEOCENTER',
      GEOCENTER: 'GEOCENTER'
    };
    Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = false);
    for (const t of tokens)
      if (map[t]) S.osnapSettings[map[t]] = true;
    S.flags.OSNAP = true;
    S.osnapMode = 'PERSISTENT';
    saveCadTrackingSettings();
    R.updateStatusToggles();
    clearSnapMagnet('osnap-command');
    return true
  }

  function snapCommand(args = []) {
    const a = String(args[0] || '').toUpperCase();
    if (!a) {
      log(`SNAP ${S.flags.SNAP?'ON':'OFF'} · ${S.draftingDocumentSettings.snapX},${S.draftingDocumentSettings.snapY} · ${draftingAppSettings.snapType}`);
      return true
    }
    if (['ON', 'OFF'].includes(a)) {
      setToggle('SNAP', a === 'ON');
      return true
    }
    if (a === 'ASPECT' && args.length >= 3) {
      setDocSpacing('SNAP', args[1], args[2]);
      S.flags.SNAP = true;
      R.updateStatusToggles();
      return true
    }
    if (a === 'TYPE') {
      const v = String(args[1] || 'GRID').toUpperCase();
      draftingAppSettings.snapType = v.startsWith('POL') ? 'POLAR' : 'GRID';
      saveCadTrackingSettings();
      log('SNAP Type: ' + draftingAppSettings.snapType);
      return true
    }
    const n = Number(args[0]);
    if (n > 0) {
      setDocSpacing('SNAP', n, n);
      S.flags.SNAP = true;
      R.updateStatusToggles();
      return true
    }
    return true
  }

  function orthoCommand(args = []) {
    const on = parseOnOff(args[0], S.flags.ORTHO);
    if (S.flags.ORTHO !== on) toggle('ORTHO');
    return true
  }

  function polarCommand(args = []) {
    const a = String(args[0] || '').toUpperCase();
    if (a && Number(args[0]) > 0) {
      S.polarSettings.angle = Number(args[0]);
      draftingAppSettings.polarAngle = S.polarSettings.angle;
      S.flags.POLAR = true;
      S.flags.ORTHO = false;
      saveCadTrackingSettings();
      R.updateStatusToggles();
      return true
    }
    const on = parseOnOff(a, S.flags.POLAR);
    if (S.flags.POLAR !== on) toggle('POLAR');
    return true
  }

  function dpCommand(raw) {
    const p = String(raw || '').trim().split(/\s+/),
      h = (p.shift() || '').toUpperCase();
    if (!h) return __ICAD_CMD_PASS;
    if (h === 'OSNAP') return osnapCommand(p);
    if (h === 'OSMODE') {
      if (p.length) setOsmode(p[0]);
      else log('OSMODE = ' + osmodeValue());
      return true
    }
    if (h === 'AUTOSNAP') {
      if (p.length) {
        draftingAppSettings.autosnapBits = Math.max(0, Math.floor(Number(p[0]) || 0));
        saveCadTrackingSettings()
      } else log('AUTOSNAP = ' + draftingAppSettings.autosnapBits);
      return true
    }
    if (h === 'APERTURE') {
      if (p.length) setAperture(p[0]);
      else log('APERTURE = ' + draftingAppSettings.aperturePx);
      return true
    }
    if (h === 'ORTHO') return orthoCommand(p);
    if (h === 'ORTHOMODE') {
      if (p.length) {
        const on = Number(p[0]) !== 0;
        if (S.flags.ORTHO !== on) toggle('ORTHO')
      } else log('ORTHOMODE = ' + (S.flags.ORTHO ? 1 : 0));
      return true
    }
    if (h === 'POLAR') return polarCommand(p);
    if (h === 'POLARANG') {
      if (p.length && Number(p[0]) > 0) {
        S.polarSettings.angle = Number(p[0]);
        draftingAppSettings.polarAngle = S.polarSettings.angle;
        saveCadTrackingSettings()
      } else log('POLARANG = ' + S.polarSettings.angle);
      return true
    }
    if (h === 'POLARMODE') {
      if (p.length) {
        draftingAppSettings.polarMode = Math.max(0, Math.floor(Number(p[0]) || 0));
        saveCadTrackingSettings()
      } else log('POLARMODE = ' + draftingAppSettings.polarMode);
      return true
    }
    if (h === 'OTRACK') {
      const on = parseOnOff(p[0], S.flags.OTRACK);
      if (S.flags.OTRACK !== on) toggle('OTRACK');
      return true
    }
    if (h === 'SNAP') return snapCommand(p);
    if (h === 'SNAPMODE') {
      if (p.length) {
        const on = Number(p[0]) !== 0;
        if (S.flags.SNAP !== on) toggle('SNAP')
      } else log('SNAPMODE = ' + (S.flags.SNAP ? 1 : 0));
      return true
    }
    if (h === 'SNAPTYPE') {
      if (p.length) {
        draftingAppSettings.snapType = Number(p[0]) === 1 ? 'POLAR' : 'GRID';
        saveCadTrackingSettings()
      } else log('SNAPTYPE = ' + (draftingAppSettings.snapType === 'POLAR' ? 1 : 0));
      return true
    }
    if (h === 'GRIDMODE') {
      if (p.length) {
        const on = Number(p[0]) !== 0;
        if (S.flags.GRID !== on) toggle('GRID')
      } else log('GRIDMODE = ' + (S.flags.GRID ? 1 : 0));
      return true
    }
    if (h === 'GRIDUNIT') {
      if (p.length) setDocSpacing('GRID', p[0], p[1] ?? p[0]);
      else log(`GRIDUNIT = ${S.draftingDocumentSettings.gridX},${S.draftingDocumentSettings.gridY}`);
      return true
    }
    if (h === 'SNAPUNIT') {
      if (p.length) setDocSpacing('SNAP', p[0], p[1] ?? p[0]);
      else log(`SNAPUNIT = ${S.draftingDocumentSettings.snapX},${S.draftingDocumentSettings.snapY}`);
      return true
    }
    return __ICAD_CMD_PASS
  }
  __iCADRegisterCommandModule?.('drafting-precision-v01-command', dpCommand);
  __iCADInputRouter?.register('drafting-precision-v01-fkeys', e => {
    const k = e.key;
    if (e.target?.closest?.('[aria-modal="true"]')) return false;
    // Tab candidate cycling must not hijack focus movement out of fields.
    if (k === 'Tab' && e.target !== cmdInput && !e.target?.closest?.('input, textarea, select, [contenteditable]') && typeof G.v312PointInputPhase === 'function' && G.v312PointInputPhase() && G.draftingCycleCandidate(e.shiftKey ? -1 : 1)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return true
    }
    const map = {
      F3: 'OSNAP',
      F7: 'GRID',
      F8: 'ORTHO',
      F9: 'SNAP',
      F10: 'POLAR'
    };
    if (!map[k]) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle(map[k]);
    return true
  }, 'capture', 2750);

  function markerClass(type) {
    const t = String(type || '').toUpperCase();
    return t === 'END' ? 'dp-end' : t === 'MID' ? 'dp-mid' : t === 'INT' || t === 'APP' ? 'dp-int' : t === 'NODE' ? 'dp-node' : t === 'QUAD' ? 'dp-quad' : t === 'PERP' ? 'dp-perp' : t === 'TAN' ? 'dp-tan' : ''
  }
  const ui18 = window.__iCAD_UI_POLISH_V18__;
  if (ui18) {
    const oldSetHint = ui18.setHint;
    ui18.draftingPrecision = DP
  }
  /* The existing UI18 cursor remains the visual endpoint; normalize its marker class after acquisition. */
  wrap.addEventListener('mousemove', () => {
    if (!snapmark || snapmark.style.display === 'none') return;
    const t = S.draftingTransient.lastResolved?.snap?.type || '';
    for (const c of ['dp-end', 'dp-mid', 'dp-int', 'dp-node', 'dp-quad', 'dp-perp', 'dp-tan']) snapmark.classList.remove(c);
    const c = markerClass(t);
    if (c) snapmark.classList.add(c);
    if (c === 'dp-perp') snapmark.textContent = ''
  }, false);

  function dpState() {
    return {
      flags: {
        GRID: S.flags.GRID,
        SNAP: S.flags.SNAP,
        ORTHO: S.flags.ORTHO,
        POLAR: S.flags.POLAR,
        OSNAP: S.flags.OSNAP,
        OTRACK: S.flags.OTRACK
      },
      osmode: osmodeValue(),
      osnapSettings: {
        ...S.osnapSettings
      },
      app: {
        ...draftingAppSettings
      },
      document: {
        ...S.draftingDocumentSettings
      },
      trackPoints: S.osnapTrackPoints.map(x => ({
        ...x
      })),
      transient: {
        cycleOffset: S.draftingTransient.cycleOffset,
        extensionSources: S.draftingTransient.extensionSources.length
      },
      lastResolved: S.draftingTransient.lastResolved ? safeCloneForSave(S.draftingTransient.lastResolved) : null
    }
  }

  function withQaState(fn) {
    const q = {
      objects: safeCloneForSave(S.objects),
      flags: {
        ...S.flags
      },
      osnapSettings: {
        ...S.osnapSettings
      },
      mode: S.osnapMode,
      app: {
        ...draftingAppSettings
      },
      doc: {
        ...S.draftingDocumentSettings
      },
      base: S.basePoint ? {
        ...S.basePoint
      } : null,
      op: S.opBase ? {
        ...S.opBase
      } : null,
      view: {
        ...S.view
      },
      space: S.currentSpace,
      viewportEdit: S.viewportEdit,
      track: safeCloneForSave(S.osnapTrackPoints),
      trans: safeCloneForSave(S.draftingTransient)
    };
    try {
      return fn()
    } finally {
      S.objects = q.objects;
      Object.assign(S.flags, q.flags);
      S.osnapSettings = {
        ...q.osnapSettings
      };
      S.osnapMode = q.mode;
      Object.assign(draftingAppSettings, q.app);
      S.draftingDocumentSettings = {
        ...q.doc
      };
      S.basePoint = q.base;
      S.opBase = q.op;
      Object.assign(S.view, q.view);
      S.currentSpace = q.space;
      S.viewportEdit = q.viewportEdit;
      S.osnapTrackPoints = q.track;
      S.draftingTransient = q.trans;
      clearSnapMagnet('qa-restore');
      R.updateStatusToggles?.();
      R.draw?.()
    }
  }

  function near(a, b, t = 1e-5) {
    return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) <= t
  }

  function runCoreQa() {
    return withQaState(() => {
      const tests = [],
        T = (name, fn) => {
          let pass = false,
            error = '';
          try {
            pass = !!fn()
          } catch (e) {
            error = e.message
          }
          tests.push({
            name,
            pass,
            error
          })
        };
      S.flags.OSNAP = true;
      S.osnapMode = 'PERSISTENT';
      Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = true);
      draftingAppSettings.aperturePx = 20;
      S.view.s = 1;
      S.objects = [{
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 0
        }
      }, {
        type: 'circle',
        c: {
          x: 50,
          y: 50
        },
        r: 20
      }, {
        type: 'point',
        p: {
          x: 20,
          y: 20
        }
      }, {
        type: 'line',
        a: {
          x: 50,
          y: -50
        },
        b: {
          x: 50,
          y: 100
        }
      }, {
        type: 'block',
        p: {
          x: 80,
          y: 80
        },
        name: 'B'
      }, {
        type: 'arc',
        a: {
          x: 100,
          y: 50
        },
        m: {
          x: 85.355,
          y: 85.355
        },
        b: {
          x: 50,
          y: 100
        }
      }, {
        type: 'pline',
        pts: [{
          x: 0,
          y: 100
        }, {
          x: 50,
          y: 100
        }, {
          x: 100,
          y: 100
        }]
      }, {
        type: 'ellipse',
        c: {
          x: 150,
          y: 50
        },
        rx: 30,
        ry: 15,
        rotation: 0
      }];
      T('LINE Endpoint', () => R.snapCandidateProvider({
        x: 1,
        y: 0
      }, 20).some(c => c.type === 'END' && near(c.pt, {
        x: 0,
        y: 0
      })));
      T('LINE Midpoint', () => R.snapCandidateProvider({
        x: 50,
        y: 1
      }, 20).some(c => c.type === 'MID' && near(c.pt, {
        x: 50,
        y: 0
      })));
      T('CIRCLE Center', () => R.snapCandidateProvider({
        x: 50,
        y: 50
      }, 20).some(c => c.type === 'CEN'));
      T('CIRCLE Quadrant', () => R.snapCandidateProvider({
        x: 70,
        y: 50
      }, 20).some(c => c.type === 'QUAD' && near(c.pt, {
        x: 70,
        y: 50
      })));
      T('POINT Node', () => R.snapCandidateProvider({
        x: 20,
        y: 20
      }, 20).some(c => c.type === 'NODE'));
      T('LINE×LINE Intersection', () => R.snapCandidateProvider({
        x: 50,
        y: 0
      }, 20).some(c => c.type === 'INT' && near(c.pt, {
        x: 50,
        y: 0
      })));
      T('INSERT Insertion', () => R.snapCandidateProvider({
        x: 80,
        y: 80
      }, 20).some(c => c.type === 'INS'));
      S.basePoint = {
        x: 25,
        y: 30
      };
      T('LINE Perpendicular contextual', () => R.snapCandidateProvider({
        x: 25,
        y: 1
      }, 20, {
        referencePoint: S.basePoint
      }).some(c => c.type === 'PERP' && near(c.pt, {
        x: 25,
        y: 0
      })));
      S.basePoint = {
        x: 100,
        y: 50
      };
      T('CIRCLE Tangent analytic', () => R.snapCandidateProvider({
        x: 60,
        y: 31
      }, 25, {
        referencePoint: S.basePoint
      }).some(c => c.type === 'TAN' && c.metadata?.analytic));
      T('ARC Nearest', () => R.snapCandidateProvider({
        x: 85,
        y: 85
      }, 20).some(c => c.type === 'NEA'));
      T('PLINE Endpoint/Midpoint', () => {
        const c = R.snapCandidateProvider({
          x: 25,
          y: 100
        }, 20);
        return c.some(x => x.type === 'MID' && near(x.pt, {
          x: 25,
          y: 100
        }))
      });
      T('Ellipse snaps', () => {
        const c = R.snapCandidateProvider({
          x: 180,
          y: 50
        }, 20);
        return c.some(x => x.type === 'QUAD') && c.some(x => x.type === 'NEA')
      });
      const old = {
        ...S.osnapSettings
      };
      Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = false);
      S.osnapSettings.ENDPOINT = true;
      T('disabled mode rejected', () => !R.snapCandidateProvider({
        x: 50,
        y: 0
      }, 20).some(c => c.type === 'MID'));
      S.osnapSettings = {
        ...old
      };
      draftingAppSettings.aperturePx = 3;
      T('aperture outside no snap', () => !resolveSnapMagnet({
        x: 10,
        y: 10
      }));
      draftingAppSettings.aperturePx = 20;
      T('deterministic ranking', () => {
        const a = rankSnapCandidates(R.snapCandidateProvider({
            x: 50,
            y: 0
          }, 20)).map(snapCandidateId).join('|'),
          b = rankSnapCandidates(R.snapCandidateProvider({
            x: 50,
            y: 0
          }, 20)).map(snapCandidateId).join('|');
        return a === b
      });
      const raw = {
          x: 50.2,
          y: .2
        },
        r1 = G.draftingResolveCoordinate(raw, {
          referencePoint: null
        }),
        r2 = G.draftingResolveCoordinate(raw, {
          referencePoint: null
        });
      T('preview/commit same coordinate', () => near(r1.pt, r2.pt));
      draftingClearTransient('qa');
      T('Esc cleanup equivalent', () => !snapMagnetState.locked && !S.osnapTrackPoints.length && !S.draftingTransient.extensionSources.length);
      const passed = tests.filter(x => x.pass).length;
      return {
        pass: passed === tests.length,
        passed,
        total: tests.length,
        tests
      }
    })
  }

  function runConstraintQa() {
    return withQaState(() => {
      const tests = [],
        T = (name, fn) => {
          let pass = false,
            error = '';
          try {
            pass = !!fn()
          } catch (e) {
            error = e.message
          }
          tests.push({
            name,
            pass,
            error
          })
        };
      S.flags.OSNAP = false;
      S.flags.SNAP = false;
      const saveU = safeCloneForSave(S.navigationState.ucs);
      S.navigationState.ucs = {
        origin: {
          x: 0,
          y: 0
        },
        xAxis: {
          x: 1,
          y: 0
        },
        yAxis: {
          x: 0,
          y: 1
        },
        name: 'WORLD'
      };
      S.basePoint = {
        x: 0,
        y: 0
      };
      S.flags.ORTHO = true;
      S.flags.POLAR = false;
      T('ORTHO world horizontal', () => near(G.draftingResolveCoordinate({
        x: 10,
        y: 3
      }).pt, {
        x: 10,
        y: 0
      }));
      T('ORTHO world vertical', () => near(G.draftingResolveCoordinate({
        x: 3,
        y: 10
      }).pt, {
        x: 0,
        y: 10
      }));
      S.navigationState.ucs = {
        origin: {
          x: 0,
          y: 0
        },
        xAxis: {
          x: Math.SQRT1_2,
          y: Math.SQRT1_2
        },
        yAxis: {
          x: -Math.SQRT1_2,
          y: Math.SQRT1_2
        },
        name: 'ROT'
      };
      T('ORTHO rotated UCS', () => {
        const q = G.draftingResolveCoordinate({
            x: 10,
            y: 8
          }).pt,
          u = G.navWorldToUcs(q);
        return Math.abs(u.x) < 1e-6 || Math.abs(u.y) < 1e-6
      });
      S.flags.ORTHO = false;
      S.flags.POLAR = true;
      S.polarSettings.angle = 45;
      S.navigationState.ucs = saveU;
      T('POLAR 45', () => {
        const q = G.draftingResolveCoordinate({
            x: 10,
            y: 9
          }).pt,
          u = G.navWorldToUcs(q);
        const a = Math.atan2(u.y, u.x) * 180 / Math.PI;
        return Math.abs(Math.abs(a) - 45) < 1e-6
      });
      S.flags.POLAR = false;
      S.flags.SNAP = true;
      S.draftingDocumentSettings.snapX = 10;
      S.draftingDocumentSettings.snapY = 5;
      S.navigationState.ucs = saveU;
      T('SNAP XY', () => near(G.draftingResolveCoordinate({
        x: 14,
        y: -7
      }).pt, {
        x: 10,
        y: -5
      }));
      const before = S.undoStack.length;
      S.flags.GRID = !S.flags.GRID;
      R.draw();
      T('GRID no geometry history', () => S.undoStack.length === before);
      S.flags.OTRACK = true;
      S.osnapTrackPoints = [{
        key: '0,0',
        p: {
          x: 0,
          y: 0
        },
        type: 'END',
        at: Date.now()
      }];
      T('OTRACK acquire/derive', () => near(applyObjectTrack({
        x: .2,
        y: 12
      }).pt, {
        x: 0,
        y: 12
      }));
      draftingClearTransient('qa-switch');
      T('OTRACK clear', () => S.osnapTrackPoints.length === 0);
      const passed = tests.filter(x => x.pass).length;
      return {
        pass: passed === tests.length,
        passed,
        total: tests.length,
        tests
      }
    })
  }

  function performanceProbe(count = 1000) {
    return withQaState(() => {
      const n = Math.max(1, Math.min(5000, Number(count) || 1000));
      S.objects = [];
      for (let i = 0; i < n; i++) S.objects.push({
        type: 'line',
        a: {
          x: i * 2,
          y: 0
        },
        b: {
          x: i * 2,
          y: 100
        }
      });
      S.flags.OSNAP = true;
      Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = false);
      S.osnapSettings.ENDPOINT = true;
      const t0 = performance.now();
      const c = R.snapCandidateProvider({
          x: 10,
          y: 1
        }, 12),
        ms = performance.now() - t0;
      return {
        pass: Number.isFinite(ms) && c.length <= snapMagnetConfig.maxCandidates,
        count: n,
        scannedMax: snapMagnetConfig.maxEntities,
        candidates: c.length,
        ms
      }
    })
  }
  window.__iCAD_DRAFTING_PRECISION_V01__ = {
    version: '0.1',
    state: dpState,
    osmode: {
      get: osmodeValue,
      set: setOsmode
    },
    aperture: {
      get: () => draftingAppSettings.aperturePx,
      set: setAperture
    },
    spacing: {
      set: setDocSpacing
    },
    resolve: (p, opts) => G.draftingResolveCoordinate(p, opts || {}),
    candidates: (p, opts) => R.snapCandidateProvider(p, snapMagnetConfig.releasePx, opts || {}),
    cycle: G.draftingCycleCandidate,
    clear: draftingClearTransient,
    commands: {
      grid: draftingGridCommand,
      osnap: osnapCommand,
      snap: snapCommand,
      ortho: orthoCommand,
      polar: polarCommand
    },
    qa: {
      core: runCoreQa,
      constraints: runConstraintQa,
      performance: performanceProbe
    }
  };
  log(DP + ' ready · one AutoSnap authority · contextual PERP/TAN · ORTHO/POLAR/OTRACK/SNAP/GRID');
})();
