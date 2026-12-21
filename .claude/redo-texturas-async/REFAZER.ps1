# Refaz a assadura assíncrona de texturas (tela de carregamento, reboco 512): copia as 3 versões guardadas de volta.
$d = $PSScriptRoot; $r = Split-Path (Split-Path $d)
Copy-Item "$d\pbr.ts" "$r\src\materials\pbr.ts" -Force
Copy-Item "$d\library.ts" "$r\src\materials\library.ts" -Force
Copy-Item "$d\main.ts" "$r\src\main.ts" -Force
