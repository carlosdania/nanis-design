#!/usr/bin/env node
/* ============================================================
   scripts/nanis/qa/capturas.mjs — QA visual de Nanis Design con «Brasa v2» (F7b, 2026-12-06).

   Recorre las vistas principales del motor en móvil (390×844, 430×932) y escritorio (1440×900),
   en oscuro y en claro (?theme=, como lo abre la pestaña Diseño de la NaniSuite), y por cada una:
     · escaneo anti-marrón del DOM renderizado (antimarron.mjs · escaneoDom), sin mirar dentro de
       los iframes de previsualización (son el diseño del usuario, no la interfaz);
     · texto blanco sobre naranja (regla dura de la Suite: sobre naranja, tinta negra);
     · contraste AA del texto contra su fondo efectivo (se salta lo que está sobre imagen/degradado);
     · scroll horizontal de la página.
   Guarda una captura por combinación y sale con código 1 si hay marrón, blanco sobre naranja o
   desbordes (el AA se informa; se corrige lo que es de la paleta).

   Uso:  node scripts/nanis/qa/capturas.mjs [url-base] [carpeta] [vistas]
         url-base  http://127.0.0.1:7466   (daemon local: node apps/daemon/dist/cli.js --port 7466)
         carpeta   /tmp/od-qa/capturas
         vistas    inicio,proyectos,sistemas,tareas,plugins,biblioteca,integraciones,proyecto,ajustes
                   (ajustes = las secciones del diálogo de Ajustes; las muestras de color de los
                   sistemas de diseño del usuario, .library-ds-swatch, no cuentan)
   Playwright: se busca como «playwright» o en $PLAYWRIGHT_DIR (por defecto el de la Suite).
   ============================================================ */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { escaneoDom, ZONA } from './antimarron.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  ({ chromium } = require(process.env.PLAYWRIGHT_DIR || join(homedir(), '.dania-platform/studio-ui/node_modules/playwright')));
}

const BASE = (process.argv[2] || 'http://127.0.0.1:7466').replace(/\/$/, '');
const SALIDA = process.argv[3] || '/tmp/od-qa/capturas';
const RUTAS = {
  inicio: '/', proyectos: '/projects', sistemas: '/design-systems', tareas: '/tasks', plugins: '/plugins',
  biblioteca: '/library', integraciones: '/integrations', proyecto: '/projects/qa-brasa',
};
const VISTAS = (process.argv[4] || Object.keys(RUTAS).join(',')).split(',').filter((v) => RUTAS[v]);
const AJUSTES = !process.argv[4] || process.argv[4].split(',').includes('ajustes');
const TAMANOS = [
  { id: 'm390', width: 390, height: 844, movil: true },
  { id: 'm430', width: 430, height: 932, movil: true },
  { id: 'esc', width: 1440, height: 900, movil: false },
];
mkdirSync(SALIDA, { recursive: true });

const medir = (page) => page.evaluate(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const visible = (el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return false;
    const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  const fondo = (el) => { const capas = []; for (let n = el; n; n = n.parentElement) { const st = getComputedStyle(n); if (st.backgroundImage !== 'none') return null;
      const c = rgba(st.backgroundColor); if (c[3] > 0) { capas.push(c); if (c[3] >= 1) break; } }
    let base = getComputedStyle(document.documentElement).colorScheme.includes('dark') ? [11, 11, 12] : [255, 255, 255];
    for (const c of capas.reverse()) base = base.map((v, i) => c[i] * c[3] + v * (1 - c[3])); return base; };
  const naranja = ([r, g, b]) => r > 200 && g < 150 && b < 110 && r - g > 90;
  const sel = (el) => el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
  const aa = [], blancoNaranja = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('iframe, canvas, svg, .excalidraw, .library-ds-swatch')) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!visible(el)) continue;
    const f = fondo(el); if (!f) continue;
    const c = rgba(getComputedStyle(el).color); const t = c.slice(0, 3).map((v, i) => v * c[3] + f[i] * (1 - c[3]));
    const [a, b] = [L(t), L(f)]; const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const fs = parseFloat(getComputedStyle(el).fontSize), grande = fs >= 18.66 || (fs >= 14 && +getComputedStyle(el).fontWeight >= 700);
    const txt = el.textContent.trim().slice(0, 30);
    if (naranja(f) && Math.min(...t) > 200) blancoNaranja.push(`${sel(el)} «${txt}»`);
    if (ratio < (grande ? 3 : 4.5) && !el.closest('[disabled], [aria-disabled="true"], .is-disabled')) aa.push(`${sel(el)} ${ratio.toFixed(2)}:1 «${txt}»`);
  }
  const d = document.documentElement;
  return { aa, blancoNaranja, desborde: d.scrollWidth > d.clientWidth + 1 ? `${d.scrollWidth}>${d.clientWidth}` : null };
});

const navegador = await chromium.launch();
const informe = [];
let malos = 0;
for (const tema of ['dark', 'light']) {
  for (const tam of TAMANOS) {
    const ctx = await navegador.newContext({ viewport: { width: tam.width, height: tam.height }, isMobile: tam.movil, hasTouch: tam.movil, deviceScaleFactor: tam.movil ? 2 : 1 });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e.message).slice(0, 140)));
    const pasos = [];
    for (const v of VISTAS) pasos.push({ v, ir: () => page.goto(`${BASE}${RUTAS[v]}?theme=${tema}`, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {}) });
    // Ajustes: cada sección del diálogo (Execution mode, Apariencia, Mascotas…), que las vistas no abren.
    if (AJUSTES) {
      pasos.push({ v: 'ajustes', ir: async () => {
        await page.goto(`${BASE}/?theme=${tema}`, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
        await page.waitForTimeout(800);
        await page.locator('.settings-icon-btn:visible').first().click({ timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(500);
        if (!(await page.locator('.settings-nav-item').count())) await page.getByRole('menuitem', { name: /settings|ajustes/i }).first().click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(700);
      } });
      for (let i = 0; i < 16; i++) pasos.push({ v: `ajustes${String(i).padStart(2, '0')}`, ir: async () => {
        const items = page.locator('.settings-nav-item');
        if (i >= (await items.count())) return 'fin';
        await items.nth(i).click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(600);
      } });
    }
    for (const { v, ir } of pasos) {
      if ((await ir()) === 'fin') continue;
      await page.waitForTimeout(v.startsWith('ajustes') ? 100 : 1200);
      const marron = await page.evaluate(escaneoDom, { ...ZONA, m: ZONA.m, ignorar: 'iframe, .library-ds-swatch' });
      const m = await medir(page);
      const nombre = `${v}-${tam.id}-${tema === 'dark' ? 'oscuro' : 'claro'}`;
      await page.screenshot({ path: join(SALIDA, nombre + '.png') });
      const fallo = marron.length || m.blancoNaranja.length || m.desborde;
      if (fallo) malos++;
      informe.push({ vista: nombre, marron, blancoNaranja: m.blancoNaranja, desborde: m.desborde, aa: m.aa, errores: [...errores] });
      errores.length = 0;
      console.log(`${fallo ? '✗' : '✓'} ${nombre}: marrón ${marron.length} · blanco/naranja ${m.blancoNaranja.length} · desborde ${m.desborde || 'no'} · AA ${m.aa.length}`);
      for (const x of marron.slice(0, 6)) console.log(`    marrón  ${x.sel} ${x.prop} ${x.color}  ${x.val}`);
      for (const x of m.blancoNaranja.slice(0, 4)) console.log(`    blanco/naranja  ${x}`);
    }
    await ctx.close();
  }
}
await navegador.close();
writeFileSync(join(SALIDA, 'informe.json'), JSON.stringify(informe, null, 2));
const aaTot = informe.reduce((s, x) => s + x.aa.length, 0);
console.log(`\n${informe.length} capturas · ${malos} con fallos (marrón / blanco sobre naranja / desborde) · AA bajo mínimo: ${aaTot} textos · informe en ${SALIDA}/informe.json`);
process.exit(malos ? 1 : 0);
