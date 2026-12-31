# Starts the database, API and website. Ctrl+C stops all three.
param([switch]$SetupOnly)
$ErrorActionPreference = 'Stop'
$cache = "$PSScriptRoot\.cache"
$pg = "$cache\pg\bin"
$data = "$cache\pgdata"
$python = "$PSScriptRoot\.venv\Scripts\python.exe"

function Invoke-Tool($exe, $arguments) {
    $p = Start-Process $exe $arguments -PassThru -WindowStyle Hidden
    $null = $p.Handle
    $p.WaitForExit()
    return $p.ExitCode
}

if (-not (Test-Path "$pg\postgres.exe")) {
    Write-Host 'Downloading Postgres...'
    New-Item -ItemType Directory -Force "$cache\pg" | Out-Null
    $jar = "$cache\pg.jar"
    if (-not (Test-Path $jar)) {
        Invoke-WebRequest 'https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-windows-amd64/17.12.0/embedded-postgres-binaries-windows-amd64-17.12.0.jar' -OutFile $jar
    }
    if ((Get-FileHash $jar).Hash -ne 'BEBADBE868ED53ADB1C12033A381E41005915205EA9FEDAA2349F5467FA7016B') {
        throw "Checksum mismatch. Delete $jar and try again."
    }
    & "$env:SystemRoot\System32\tar.exe" -xf $jar -C $cache postgres-windows-x86_64.txz
    & "$env:SystemRoot\System32\tar.exe" -xf "$cache\postgres-windows-x86_64.txz" -C "$cache\pg"
    if ($LASTEXITCODE) { throw 'Could not unpack Postgres.' }
}

if (-not (Test-Path "$data\PG_VERSION")) {
    if (Invoke-Tool "$pg\initdb.exe" "-D `"$data`" -U postgres -A trust -E UTF8 --no-locale") { throw 'initdb failed.' }
}
if (Invoke-Tool "$pg\pg_ctl.exe" "-D `"$data`" status") {
    $options = "-D `"$data`" -l `"$cache\postgres.log`" -o `"-p 5433 -h 127.0.0.1`" -w start"
    if (Invoke-Tool "$pg\pg_ctl.exe" $options) { throw "Postgres did not start. See $cache\postgres.log" }
}

$api = $null
Push-Location
try {
    & $python "$PSScriptRoot\api\seed.py"
    if ($LASTEXITCODE) { throw 'Seeding the database failed.' }
    if ($SetupOnly) { return }
    $api = Start-Process $python '-m uvicorn main:app --port 8000' -WorkingDirectory "$PSScriptRoot\api" -NoNewWindow -PassThru
    Set-Location "$PSScriptRoot\web"
    npm run dev
}
finally {
    Pop-Location
    if ($api) { taskkill /PID $api.Id /T /F 2>$null | Out-Null }
    if (-not $SetupOnly) { $null = Invoke-Tool "$pg\pg_ctl.exe" "-D `"$data`" -m fast stop" }
}
