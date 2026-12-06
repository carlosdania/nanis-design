#!/usr/bin/env node
// Copia adaptada de ~/.dania-platform/studio-ui/qa/antimarron.mjs (F7b, 2026-12-06) para Nanis Design:
// en Open Design `:root` es el tema CLARO y `[data-theme="dark"]` el oscuro, y los fondos se llaman
// --bg / --bg-panel / --bg-subtle / --bg-elevated (FONDOS). La lógica de zona y de DOM es la misma.
// Verificador ANTI-MARRÓN de la NaniSuite (orden de Carlos, 2026-12-06: «NADA de marrón ni parecido»).
// Zona marrón = tono HSL 15-40° con luminosidad HSL < 45 % (y saturación ≥ 6 %, para no confundir grises puros).
// Se comprueba el COLOR RESULTANTE: lo translúcido se compone sobre cada fondo del tema y los degradados
// se muestrean entre paradas (un naranja → negro pasa por marrón aunque sus extremos no lo sean).
//
// Uso:
//   node antimarron.mjs --tokens direcciones.css [otro.css…]   tokens por tema (compone alfas sobre --bg/--surface-*)
//   node antimarron.mjs --css [--temas tokens.css] archivos…   literales sueltos (alfa sobre negro y blanco) y, con
//        --temas, cada color-mix() resuelto con los tokens oscuro/claro y compuesto sobre --bg/--surface-1/--surface-2
// Sale con código 1 si algo cae en la zona. En el navegador: escaneo DOM con `escaneoDom` (exportado, ver qa/).
import { readFileSync } from 'node:fs';

export const FONDOS = ['bg', 'bg-app', 'bg-panel', 'bg-subtle', 'bg-muted', 'bg-elevated'];
export const ZONA = { hMin: 15, hMax: 40, lMax: 45, sMin: 6,
  // margen estricto (más allá de la regla de Carlos): tonos oscuros rojizo-anaranjados que el ojo lee como marrón/óxido
  m: { hMin: 8, hMax: 48, lMax: 35, sMin: 15 } };

export function hsl([r, g, b]) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === R ? ((G - B) / d + (G < B ? 6 : 0)) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}
const dentro = (z, h, s, l) => h >= z.hMin && h <= z.hMax && l < z.lMax && s >= z.sMin;
export const enZona = (rgb) => { const [h, s, l] = hsl(rgb); return dentro(ZONA, h, s, l) || dentro(ZONA.m, h, s, l); };

function oklchARgb(L, C, h) {
  if (String(L).endsWith('%')) L = parseFloat(L) / 100;
  L = +L; C = +C; h = +h || 0;
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => { v = Math.min(1, Math.max(0, v)); return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255); });
}
const alfa = (x) => (x == null ? 1 : String(x).endsWith('%') ? parseFloat(x) / 100 : +x);

// Devuelve [{ rgb:[r,g,b], a, txt }] de todos los colores literales de un texto CSS.
export function colores(txt) {
  const out = [];
  const re = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/gi;
  for (const m of txt.matchAll(re)) {
    if (m[1]) {
      let h = m[1]; if (h.length <= 4) h = [...h].map((c) => c + c).join('');
      out.push({ rgb: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1, txt: m[0] });
    } else if (m[2]) out.push({ rgb: [+m[2], +m[3], +m[4]], a: alfa(m[5]), txt: m[0] });
    else out.push({ rgb: oklchARgb(m[6], m[7], m[8]), a: alfa(m[9]), txt: m[0] });
  }
  // hsl()/hsla() y colores con nombre de la familia marrón (revisión F7)
  for (const m of txt.matchAll(/hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)/gi)) {
    const h = +m[1] / 360, sa = +m[2] / 100, l = +m[3] / 100;
    const f = (n) => { const k = (n + h * 12) % 12, a = sa * Math.min(l, 1 - l); return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255); };
    out.push({ rgb: [f(0), f(8), f(4)], a: alfa(m[4]), txt: m[0] });
  }
  const NOMBRES = { brown: [165, 42, 42], saddlebrown: [139, 69, 19], sienna: [160, 82, 45], chocolate: [210, 105, 30], peru: [205, 133, 63], maroon: [128, 0, 0], olive: [128, 128, 0], darkgoldenrod: [184, 134, 11], rosybrown: [188, 143, 143], tan: [210, 180, 140], burlywood: [222, 184, 135] };
  for (const m of txt.matchAll(/(?<![\w-])(brown|saddlebrown|sienna|chocolate|peru|maroon|olive|darkgoldenrod|rosybrown|tan|burlywood)(?![\w-])/gi)) {
    const antes = txt.slice(0, m.index); if (antes.lastIndexOf('/*') > antes.lastIndexOf('*/')) continue   // dentro de un comentario
    if (/:\s*$/.test(txt.slice(0, m.index)) || /[\s,(]$/.test(txt.slice(0, m.index))) out.push({ rgb: NOMBRES[m[1].toLowerCase()], a: 1, txt: m[0] });
  }
  return out;
}
export const componer = (c, fondo) => c.rgb.map((v, i) => Math.round(v * c.a + fondo[i] * (1 - c.a)));

// Muestras de un degradado: entre paradas consecutivas (ya compuestas sobre el fondo), 12 pasos.
export function muestrasDegradado(lista, fondo) {
  const ps = lista.map((c) => componer(c, fondo)), out = [];
  for (let i = 0; i < ps.length - 1; i++) for (let k = 0; k <= 12; k++) out.push(ps[i].map((v, j) => Math.round(v + (ps[i + 1][j] - v) * (k / 12))));
  return out;
}


// ---------- Resolución con tokens de tema: var() y color-mix() (modo --css --temas tokens.css) ----------
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v) => Math.round(Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) * 255);
function aOklab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function deOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
function partir(txt) { // comas de primer nivel
  const out = []; let p = 0, i0 = 0;
  for (let i = 0; i < txt.length; i++) { const c = txt[i]; if (c === '(') p++; else if (c === ')') p--; else if (c === ',' && !p) { out.push(txt.slice(i0, i).trim()); i0 = i + 1; } }
  out.push(txt.slice(i0).trim()); return out;
}
function cierre(txt, i) { let p = 0; for (let j = i; j < txt.length; j++) { if (txt[j] === '(') p++; else if (txt[j] === ')' && --p === 0) return j; } return -1; }
// Devuelve {rgb,a} o null si no se puede resolver
export function resolverColor(expr, vars, prof = 0) {
  expr = expr.trim(); if (prof > 8) return null;
  if (/^transparent$/i.test(expr)) return { rgb: [0, 0, 0], a: 0 };
  if (/^currentcolor$/i.test(expr)) return vars.__current ? resolverColor(vars.__current, vars, prof + 1) : null;
  const v = expr.match(/^var\(\s*--([\w-]+)\s*(?:,\s*([\s\S]+))?\)$/);
  if (v) return vars[v[1]] != null ? resolverColor(vars[v[1]], vars, prof + 1) : v[2] ? resolverColor(v[2], vars, prof + 1) : null;
  if (/^color-mix\(/i.test(expr)) {
    const dentro = expr.slice(expr.indexOf('(') + 1, cierre(expr, expr.indexOf('(')));
    const [esp, x, y] = partir(dentro); if (!x || !y) return null;
    const pc = (t) => { let m = t.match(/\s(\d+(?:\.\d+)?)%\s*$/); if (m) return [t.slice(0, m.index).trim(), +m[1]];
      m = t.match(/^\s*(\d+(?:\.\d+)?)%\s+/); return m ? [t.slice(m[0].length).trim(), +m[1]] : [t.trim(), null]; };   // el % puede ir delante
    let [cx, px] = pc(x), [cy, py] = pc(y);
    if (px == null && py == null) px = py = 50; else if (px == null) px = 100 - py; else if (py == null) py = 100 - px;
    const suma = px + py; const A = resolverColor(cx, vars, prof + 1), B = resolverColor(cy, vars, prof + 1); if (!A || !B) return null;
    const wx = px / suma, wy = py / suma;
    const a = A.a * wx + B.a * wy; if (!a) return { rgb: [0, 0, 0], a: 0 };
    // CSS: «in srgb» interpola los valores CON gamma; «in srgb-linear», en luz lineal (F7b: antes todo
    // srgb se mezclaba en lineal y una mezcla con negro salía más clara de lo que pinta el navegador).
    const esp2 = /srgb-linear/i.test(esp) ? 'lin' : /srgb/i.test(esp) ? 'srgb' : 'oklab';
    const ida = esp2 === 'lin' ? (c) => c.map(lin) : esp2 === 'srgb' ? (c) => c : aOklab;
    const vuelta = esp2 === 'lin' ? (m) => m.map(gam) : esp2 === 'srgb' ? (m) => m.map((v) => Math.round(Math.min(255, Math.max(0, v)))) : deOklab;
    const la = ida(A.rgb), lb = ida(B.rgb);
    const mix = la.map((_, i) => (la[i] * A.a * wx + lb[i] * B.a * wy) / a);
    return { rgb: vuelta(mix), a: a * Math.min(1, suma / 100) };
  }
  const c = colores(expr); return c.length === 1 && c[0].txt.length >= expr.length - 2 ? c[0] : null;
}
export function cargarTemas(archivo) {
  const css = readFileSync(archivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const claro = {}, oscuro = {};
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sel = m[1].trim(); if (/data-marca/.test(sel)) continue;
    const vars = {}; for (const v of m[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
    if (/data-theme="dark"|:not\(\[data-theme\]\)/.test(sel)) Object.assign(oscuro, vars);
    else if (/^:root$/.test(sel)) Object.assign(claro, vars);
  }
  return [['oscuro', { ...claro, ...oscuro }], ['claro', claro]];
}
function exprsColor(linea) { // color-mix(...) completos y var(--…) sueltos en valores de color
  const out = []; let i = 0;
  while ((i = linea.indexOf('color-mix(', i)) >= 0) { const j = cierre(linea, i + 9); if (j < 0) break; out.push(linea.slice(i, j + 1)); i = j + 1; }
  return out;
}

const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');

function revisaValor(valor, fondos) {
  const cs = colores(valor), fallos = [];
  if (!cs.length) return fallos;
  const esDeg = /gradient\(/.test(valor);
  for (const [nf, f] of fondos) {
    for (const c of cs) { const r = componer(c, f); if (enZona(r)) fallos.push(`${c.txt} sobre ${nf} → ${hex(r)}`); }
    if (esDeg && cs.length > 1) for (const r of muestrasDegradado(cs, f)) if (enZona(r)) { fallos.push(`degradado sobre ${nf} pasa por ${hex(r)}`); break; }
  }
  return fallos;
}

function modoTokens(archivos) {
  const css = archivos.map((a) => readFileSync(a, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const bloques = [];
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const vars = {};
    for (const v of m[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
    if (Object.keys(vars).length) bloques.push({ sel: m[1].trim().replace(/\s+/g, ' '), vars });
  }
  let n = 0; const fallos = [];
  for (const { sel, vars } of bloques) {
    const res = (v, d = 0) => (d > 5 ? v : v.replace(/var\(--([\w-]+)\)/g, (_, k) => (vars[k] ? res(vars[k], d + 1) : _)));
    const fondos = FONDOS.filter((k) => vars[k]).map((k) => [k, colores(res(vars[k]))[0]?.rgb]).filter(([, r]) => r);
    if (!fondos.length) fondos.push(['negro', [11, 11, 12]], ['blanco', [255, 255, 255]]);
    for (const [k, v] of Object.entries(vars)) {
      const val = res(v); if (!colores(val).length) continue; n++;
      for (const f of revisaValor(val, fondos)) fallos.push(`${sel} · --${k}: ${f}`);
    }
  }
  return { n, fallos };
}

function modoCss(archivos, temas) {
  const fondos = [['negro', [11, 11, 12]], ['blanco', [255, 255, 255]]];
  let n = 0; const fallos = [];
  // Variables LOCALES de componente (p. ej. --comment-accent: #ff5a3c) que no son del tema: se añaden
  // a cada tema para poder resolver sus color-mix (si no, un naranja local aguado pasaría sin mirar).
  if (temas) {
    const locales = {};
    const delTema = new Set(Object.keys(temas[0][1]).concat(Object.keys(temas[1][1])));
    for (const a of archivos) for (const m of readFileSync(a, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;{}]+);/g)) if (!delTema.has(m[1]) && !(m[1] in locales)) locales[m[1]] = m[2].trim();   // las del tema no se pisan (p. ej. --tint-base solo existe en oscuro)
    temas = temas.map(([nt, vars]) => [nt, { ...locales, ...vars }]);
  }
  for (const a of archivos) {
    // Los comentarios se quitan conservando las líneas (en Nanis Design citan «Issue #3216» y similares).
    const crudo = readFileSync(a, 'utf8'), originales = crudo.split('\n');
    const lineas = crudo.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n');
    lineas.forEach((l, i) => {
      if (/antimarron-ok/.test(originales[i])) return; // excepción explícita y comentada (p. ej. miniaturas de vídeo reales)
      const sinMix = exprsColor(l).reduce((acc, e) => acc.replace(e, ''), l);
      const cs = colores(sinMix); n += cs.length;
      if (cs.length) for (const f of revisaValor(sinMix, fondos)) fallos.push(`${a}:${i + 1} · ${f}`);
      if (!temas) return;
      for (const e of exprsColor(l)) {
        n++;
        for (const [nt, vars] of temas) {
          const c = resolverColor(e, vars); if (!c) continue;
          const fs = FONDOS.map((k) => [k, resolverColor(vars[k], vars)?.rgb]).filter(([, r]) => r);
          const malo = fs.find(([, f]) => enZona(componer(c, f)));
          if (malo) { fallos.push(`${a}:${i + 1} · [${nt}] ${e.slice(0, 90)} sobre ${malo[0]} → ${hex(componer(c, malo[1]))}`); break; }
        }
      }
    });
  }
  return { n, fallos };
}

// Escaneo del DOM renderizado (se pasa a page.evaluate). Devuelve [{sel, prop, color}] en zona marrón.
export function escaneoDom(cfg) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (str) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = str; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  // getImageData devuelve premultiplicado-desmultiplicado; para alfa compongo yo con el color sin fondo:
  const parse = (str) => { const [r, g, b, a] = rgba(str); return { rgb: [r, g, b], a }; };
  const zona = ([r, g, b]) => { const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2; if (mx === mn) return false; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === R ? ((G - B) / d + (G < B ? 6 : 0)) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; const z = (q) => h >= q.hMin && h <= q.hMax && l * 100 < q.lMax && s * 100 >= q.sMin; return z(cfg) || z(cfg.m); };
  const comp = (c, f) => c.rgb.map((v, i) => Math.round(v * c.a + f[i] * (1 - c.a)));
  const reColor = /(rgba?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|#[0-9a-f]{3,8}\b)/gi;
  const fondoDe = new Map();
  const fondo = (el) => {
    if (!el || el === document.documentElement.parentNode) return [255, 255, 255];
    if (fondoDe.has(el)) return fondoDe.get(el);
    const pad = el.parentElement ? fondo(el.parentElement) : (getComputedStyle(document.documentElement).colorScheme.includes('dark') ? [11, 11, 12] : [255, 255, 255]);
    const c = parse(getComputedStyle(el).backgroundColor); const r = c.a ? comp(c, pad) : pad;
    fondoDe.set(el, r); return r;
  };
  const sel = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].slice(0, 3).join('.') : '');
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (cfg.ignorar && el.closest(cfg.ignorar)) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) continue;
    const rect = el.getBoundingClientRect(); if (!rect.width || !rect.height) continue;
    const pad = el.parentElement ? fondo(el.parentElement) : [11, 11, 12];
    const f = fondo(el);
    // opacidad acumulada (elemento y ancestros): un botón naranja al 40 % de opacidad sobre negro es marrón
    let opa = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) opa *= +getComputedStyle(n).opacity;
    const mira = (prop, val, base) => { if (!val || val === 'none') return; const cs = val.match(reColor) || []; const ps = cs.map(parse).filter((c) => c.a > 0).map((c) => ({ rgb: c.rgb, a: c.a * opa }));
      for (const c of ps) { const r = comp(c, base); if (zona(r)) { out.push({ sel: sel(el), prop, color: `rgb(${r})`, val: val.slice(0, 120) }); return; } }
      if (/gradient/.test(val) && ps.length > 1) { const pts = ps.map((c) => comp(c, base)); for (let i = 0; i < pts.length - 1; i++) for (let k = 1; k < 12; k++) { const r = pts[i].map((v, j) => Math.round(v + (pts[i + 1][j] - v) * k / 12)); if (zona(r)) { out.push({ sel: sel(el), prop, color: `rgb(${r})`, val: val.slice(0, 120) }); return; } } } };
    mira('background-color', st.backgroundColor, pad);
    // Capas de fondo una a una; una veladura oscura translúcida sobre una capa naranja = marrón seguro.
    if (st.backgroundImage && st.backgroundImage !== 'none') {
      const capas = []; let prof = 0, ini = 0; const bi = st.backgroundImage;
      for (let i = 0; i < bi.length; i++) { const ch = bi[i]; if (ch === '(') prof++; else if (ch === ')') prof--; else if (ch === ',' && !prof) { capas.push(bi.slice(ini, i)); ini = i + 1; } }
      capas.push(bi.slice(ini));
      for (const c of capas) mira('background-image', c, f);
      const neutraOscuraTranslucida = (c) => (c.match(reColor) || []).map(parse).some((x) => x.a > 0.05 && x.a < 0.95 && Math.max(...x.rgb) < 90 && Math.max(...x.rgb) - Math.min(...x.rgb) < 12);
      const naranja = (c) => (c.match(reColor) || []).map(parse).some((x) => { const [r, g, b] = x.rgb; return r > 180 && r > g * 1.6 && g > b; });
      const iv = capas.findIndex(neutraOscuraTranslucida);
      if (iv >= 0 && capas.slice(iv + 1).some(naranja)) out.push({ sel: sel(el), prop: 'background-image', color: 'veladura oscura sobre naranja', val: bi.slice(0, 120) });
    }
    if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) mira('color', st.color, f);
    if (parseFloat(st.borderTopWidth) || parseFloat(st.borderLeftWidth)) mira('border-color', st.borderTopColor + ' ' + st.borderLeftColor, pad);
    mira('box-shadow', st.boxShadow, pad);
    // SVG: relleno y trazo con su opacidad (un área naranja al 12 % sobre negro = marrón)
    if (el instanceof SVGElement && el.tagName !== 'svg') {
      let op = 1; for (let n = el; n && n instanceof SVGElement; n = n.parentNode) op *= +getComputedStyle(n).opacity;
      const base = fondo(el.closest('svg')?.parentElement || el.parentElement);
      for (const [prop, v, o] of [['fill', st.fill, +st.fillOpacity], ['stroke', st.stroke, +st.strokeOpacity]]) {
        if (!v || v === 'none' || v.startsWith('url')) continue;
        const c = parse(v); c.a *= op * o; if (!c.a) continue;
        const r = comp(c, base); if (zona(r)) out.push({ sel: sel(el), prop, color: `rgb(${r})`, val: v });
      }
    }
    if (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth)) mira('outline-color', st.outlineColor, pad);
    // Pseudo-elementos (halos, brillos y veladuras viven a menudo en ::before/::after), visibles o no:
    // se mira el color a opacidad plena, porque se encienden al pasar el ratón o en estados «calientes».
    for (const pe of ['::before', '::after']) {
      const ps = getComputedStyle(el, pe); if (!ps.content || ps.content === 'none') continue;
      const opaGuardada = opa; opa = 1;
      mira('background-color' + pe, ps.backgroundColor, f);
      if (ps.backgroundImage && ps.backgroundImage !== 'none') mira('background-image' + pe, ps.backgroundImage, f);
      mira('box-shadow' + pe, ps.boxShadow, f);
      opa = opaGuardada;
    }
    if (out.length > 200) break;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const modo = args[0];
  const archivos = args.slice(1);
  if (!['--tokens', '--css'].includes(modo) || !archivos.length) { console.error('uso: antimarron.mjs --tokens|--css archivos…'); process.exit(2); }
  const it = archivos.indexOf('--temas'); let temas = null;
  if (it >= 0) { temas = cargarTemas(archivos[it + 1]); archivos.splice(it, 2); }
  const { n, fallos } = modo === '--tokens' ? modoTokens(archivos) : modoCss(archivos, temas);
  for (const f of fallos) console.log('MARRÓN  ' + f);
  console.error(`\nanti-marrón: ${n} colores comprobados · ${fallos.length} en zona marrón (tono ${ZONA.hMin}-${ZONA.hMax}° con L < ${ZONA.lMax} %, y margen ${ZONA.m.hMin}-${ZONA.m.hMax}° con L < ${ZONA.m.lMax} %)`);
  process.exit(fallos.length ? 1 : 0);
}
