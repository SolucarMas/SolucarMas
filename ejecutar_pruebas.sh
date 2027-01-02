#!/usr/bin/env bash
# SOLUCAR MÁS · Ejecuta las pruebas de regresión del sitio (sin red real ni credenciales).
# Requisitos: Node 20+, Python 3, Google Chrome en /usr/bin/google-chrome y, en tests/navegador,
#   npm i --no-save playwright-core@1 axe-core@4
# La prueba de cotización (cotizacion_compat.js) necesita además Deno y su arnés: ver supabase/tests/cotizacion_compat/.
set -u
cd "$(dirname "$0")/.."
python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -fs http://127.0.0.1:8765/index.html >/dev/null && break; sleep 0.3; done
FALLOS=0
for t in tests/unidad/*.test.js; do node "$t" | tail -1; [ "${PIPESTATUS[0]}" = 0 ] || FALLOS=$((FALLOS+1)); done
for t in revision_20261206 fase1_sesion fase2_portada fase5_asistente fase6_seo_analitica solo_compatibles; do
  echo "== $t"
  if ! (cd tests/navegador && node "$t.js" > "/tmp/sm_$t.log" 2>&1); then FALLOS=$((FALLOS+1)); grep -E "FAIL|Error" "/tmp/sm_$t.log" | head -20; fi
  tail -1 "/tmp/sm_$t.log"
done
echo "Conjuntos con fallos: $FALLOS"
exit $FALLOS
