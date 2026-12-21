# Refaz a construção preguiçosa dos móveis e o cache de caixas arredondadas.
$d = $PSScriptRoot; $r = Split-Path (Split-Path $d)
Copy-Item "$d\editor.ts" "$r\src\editor\editor.ts" -Force
Copy-Item "$d\parts.ts" "$r\src\furniture\parts.ts" -Force
