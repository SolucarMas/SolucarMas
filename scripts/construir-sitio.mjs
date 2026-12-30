// SOLUCAR MÁS · Construye la carpeta pública del sitio (V3.0 fase 1, 07-12-2026)
// Uso: node scripts/construir-sitio.mjs [carpeta-destino]   (por defecto: _site)
// Copia SOLO los archivos públicos. Nunca publica documentación interna, SQL, Edge Functions,
// pruebas, respaldos ni herramientas. Después valida el resultado y falla si encuentra:
//   - archivos con extensiones internas (.sql, .ts, .md, .patch, .toml, .sh, .csv)
//   - textos que parezcan secretos (service_role, claves secretas de Supabase/Resend/Transbank)
//   - enlaces locales rotos en las páginas HTML (src/href a archivos que no se publican)
//   - plantillas de correo de Supabase ({{ .ConfirmationURL }}…) que hayan llegado a la carpeta pública
// Sin dependencias: solo Node 18+.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = resolve(root, process.argv[2] || '_site');
const EXCLUDED_DIRS = new Set(['.git', '.github', 'docs', 'supabase', 'tests', 'scripts', 'herramientas', 'node_modules', '_site', 'css-extraido', 'parciales']);
const PUBLIC_EXT = new Set(['.html', '.css', '.js', '.json', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.xml', '.webmanifest', '.woff2']);
const PUBLIC_NAMES = new Set(['CNAME', 'robots.txt', '.nojekyll']);
// Plantillas de correo de Supabase Auth: se pegan en el panel de Supabase (Authentication → Emails), no son páginas
// del sitio. Usan variables como {{ .ConfirmationURL }} que solo Supabase reemplaza, así que nunca se publican.
// Su lugar es supabase/plantillas-correo/; si quedaron copias antiguas en la raíz, también se excluyen.
const EMAIL_TEMPLATE = /^correo-[a-z0-9-]+\.html$/i;
const SUPABASE_TEMPLATE_VAR = /\{\{\s*\.(?:ConfirmationURL|Token|TokenHash|SiteURL|RedirectTo|Email|NewEmail|Data(?:\.[A-Za-z0-9_]+)*)\s*\}\}/;
const excludedTemplates = [];
const FORBIDDEN = [
  [/sb_secret_[A-Za-z0-9_-]{10,}/, 'clave secreta de Supabase'],
  [/\bre_[A-Za-z0-9]{20,}/, 'clave de Resend'],
  [/Tbk-Api-Key-Secret['"]?\s*[:=]\s*['"][^'"]{8,}/i, 'llave de Transbank'],
];

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(root, p);
    if (statSync(p).isDirectory()) { if (!EXCLUDED_DIRS.has(name)) walk(p, files); continue; }
    if (EMAIL_TEMPLATE.test(name) && SUPABASE_TEMPLATE_VAR.test(readFileSync(p, 'utf8'))) { excludedTemplates.push(rel); continue; }
    if (PUBLIC_NAMES.has(name) || PUBLIC_EXT.has(extname(name).toLowerCase())) files.push(rel);
  }
  return files;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = walk(root);
for (const rel of files) { mkdirSync(join(out, rel, '..'), { recursive: true }); cpSync(join(root, rel), join(out, rel)); }
// Sin procesamiento Jekyll: se publica tal cual.
writeFileSync(join(out, '.nojekyll'), '');

const problems = [];
const published = new Set(files.map((f) => f.split('\\').join('/')));
for (const rel of published) {
  const ext = extname(rel).toLowerCase();
  if (['.sql', '.ts', '.md', '.patch', '.toml', '.sh', '.csv', '.txt'].includes(ext) && rel !== 'robots.txt') problems.push(`${rel}: extensión interna`);
  if (!['.html', '.css', '.js', '.json', '.xml', '.svg'].includes(ext)) continue;
  const text = readFileSync(join(out, rel), 'utf8');
  for (const [re, why] of FORBIDDEN) if (re.test(text)) problems.push(`${rel}: ${why}`);
  // Claves antiguas en formato JWT: se acepta la «anon» (pública), nunca la «service_role».
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{20,})\.[A-Za-z0-9_-]{10,}/g)) {
    try { if (JSON.parse(Buffer.from(m[1], 'base64url').toString()).role === 'service_role') problems.push(`${rel}: clave service_role incrustada`); } catch { /* no es JWT */ }
  }
  if (ext === '.html') {
    for (const m of text.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
      const target = decodeURI(m[1]);
      // Una variable de plantilla de Supabase en una página publicada es un error: esa página no debía publicarse.
      if (SUPABASE_TEMPLATE_VAR.test(target)) { problems.push(`${rel}: plantilla de correo de Supabase publicada por error → ${target}`); continue; }
      if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/)/i.test(target) || target === '' || target === '/') continue;
      const clean = target.replace(/^\.?\//, '');
      if (!published.has(clean)) problems.push(`${rel}: enlace local roto → ${target}`);
    }
  }
}
if (problems.length) {
  console.error('La carpeta pública NO es segura o tiene enlaces rotos:\n- ' + problems.join('\n- '));
  process.exit(1);
}
if (excludedTemplates.length) console.log('Plantillas de correo de Supabase excluidas (no son páginas públicas): ' + excludedTemplates.join(', '));
console.log(`Sitio público listo en ${relative(root, out) || '.'}: ${published.size} archivos.`);
