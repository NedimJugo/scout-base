param(
  [string]$BackupDir = ".\backups"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "scout_base_$timestamp.sql"

$dockerRunning = docker ps --format "{{.Names}}" 2>$null | Select-String -Pattern "^scout-base-db$"
if ($dockerRunning) {
  Write-Host "Running backup from the scout-base-db Docker container..."
  $pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "scoutbase" }
  $pgDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "scout_base" }
  docker exec scout-base-db pg_dump -U $pgUser -d $pgDb --clean --if-exists > $outFile
} else {
  if (-not $env:DATABASE_URL) {
    Write-Error "DATABASE_URL is not set and the scout-base-db Docker container is not running."
    exit 1
  }
  Write-Host "Running backup with pg_dump..."
  pg_dump $env:DATABASE_URL --clean --if-exists -f $outFile
}

Write-Host "Backup saved: $outFile"
