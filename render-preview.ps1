# Renders the flyer to previews/<name>.pdf (default flyer-preview.pdf).
# Usage: powershell -ExecutionPolicy Bypass -File render-preview.ps1 [name] [extra query, e.g. "tag=2&tabs=1"]
param([string]$name = "flyer-preview", [string]$query = "")
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$root = $PSScriptRoot
$url = "file:///" + $root.Replace([char]92, '/').Replace(' ', '%20') + "/public/flyer/index.html?c=SAMPLE&" + $query
$out = "$root\previews\$name.pdf"
Start-Process -FilePath $edge -Wait -RedirectStandardError "$env:TEMP\edge-flyer-err.txt" -ArgumentList `
    "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--user-data-dir=$env:TEMP\edge-flyer",
    "--virtual-time-budget=10000", "`"--print-to-pdf=$out`"", $url
Write-Host "Wrote $out"
