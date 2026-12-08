param(
  [ValidateSet('fixture-omega','fixture-n3','fixture-n1r','simulated-n3h','simulated-n1r','off')][string]$Mode = 'simulated-n3h',
  [ValidateSet('normal','read-only','feedback-only','no-expression')][string]$Operation = 'normal',
  [int]$Port = 19284,
  [int]$ApiPort = 19283
)

$ErrorActionPreference = 'Stop'
$env:JIUXIAO_NARRATIVE_N3 = $Mode
$env:JIUXIAO_OMEGA_OPERATION = $Operation
$env:N3_PLAY_PORT = [string]$Port
$env:N3_API_PORT = [string]$ApiPort
if (!$env:N3_TEST_DATABASE_URL) {
  $env:N3_TEST_DATABASE_URL = if ($Mode -eq 'fixture-omega') { 'postgresql://postgres@127.0.0.1:15586/jiuxiao_n3_test' } else { 'postgresql://postgres:n3local@127.0.0.1:15574/jiuxiao_n3_test' }
}
if (([uri]$env:N3_TEST_DATABASE_URL).Port -eq 15574 -and ([uri]$env:N3_TEST_DATABASE_URL).Host -eq '127.0.0.1') {
  docker info --format '{{.ServerVersion}}' *> $null
  if ($LASTEXITCODE -ne 0) {
    docker desktop start
    if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop must be running to open the isolated save database.' }
  }
  $db = (docker inspect jx-n3h-isolated-pg | ConvertFrom-Json)[0]
  $databaseBindings = @($db.HostConfig.PortBindings.'5432/tcp')
  if ($db.Config.Image -ne 'postgres:17-alpine' -or $databaseBindings.Count -ne 1 -or $databaseBindings[0].HostIp -ne '127.0.0.1' -or $databaseBindings[0].HostPort -ne '15574') {
    throw 'Unexpected isolated database container binding.'
  }
  if (!$db.State.Running) {
    docker start jx-n3h-isolated-pg | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not start jx-n3h-isolated-pg.' }
  }
  $ready = $false
  for ($attempt = 0; $attempt -lt 40; $attempt++) {
    docker exec jx-n3h-isolated-pg pg_isready -q -U postgres -d jiuxiao_n3_test
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 250
  }
  if (!$ready) { throw 'Isolated PostgreSQL did not become ready.' }
}
$root = Resolve-Path (Join-Path $PSScriptRoot '../..')
if ($Mode -eq 'fixture-omega' -and $env:N3_TEST_DATABASE_URL -eq 'postgresql://postgres@127.0.0.1:15586/jiuxiao_n3_test') {
  docker info --format '{{.ServerVersion}}' *> $null
  if ($LASTEXITCODE -ne 0) {
    docker desktop start
    if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is unavailable.' }
  }
  $name = 'jx-omega-20261206-pg'
  $existing = docker container ls -a --filter "name=^${name}$" --format '{{.Names}}'
  if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect isolated containers.' }
  if (@($existing) -notcontains $name) {
    docker run -d --name $name --tmpfs /var/lib/postgresql/data -p 127.0.0.1:15586:5432 -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=jiuxiao_n3_test postgres:17-alpine
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create isolated Omega test database.' }
  }
  $info = docker container inspect $name --format '{{json .HostConfig.PortBindings}}'
  if ($LASTEXITCODE -ne 0) { throw 'Expected isolated Omega PostgreSQL container is absent.' }
  $bindings = @(($info | ConvertFrom-Json).'5432/tcp')
  if ($bindings.Count -ne 1 -or $bindings[0].HostIp -ne '127.0.0.1' -or $bindings[0].HostPort -ne '15586' -or
      (docker inspect $name --format '{{.Config.Image}}') -ne 'postgres:17-alpine') { throw 'Unexpected Omega database binding.' }
  if ((docker inspect $name --format '{{.State.Running}}') -ne 'true') {
    docker start $name
    if ($LASTEXITCODE -ne 0) { throw 'Isolated PostgreSQL did not start.' }
  }
  $ready = $false
  for ($i=0; $i -lt 50; $i++) {
    docker exec $name pg_isready -q -U postgres -h 127.0.0.1 -d jiuxiao_n3_test
    if ($LASTEXITCODE -eq 0) { $ready=$true; break }
    Start-Sleep -Milliseconds 250
  }
  if (!$ready) { throw 'Isolated PostgreSQL is unavailable.' }
  $databaseExists = docker exec $name psql -At -U postgres -d postgres -c "SELECT 1 FROM pg_database WHERE datname='jiuxiao_n3_test'"
  if ($LASTEXITCODE -ne 0) { throw 'Isolated database catalog unavailable.' }
  if ($databaseExists -ne '1') {
    docker exec $name createdb -U postgres jiuxiao_n3_test
    if ($LASTEXITCODE -ne 0) { throw 'Could not create isolated game test database.' }
  }
  # A fresh tmpfs data directory needs host tables before the private writer schema.
  $previousDatabase = $env:DATABASE_URL
  Push-Location $root
  try {
    $env:DATABASE_URL = $env:N3_TEST_DATABASE_URL
    corepack pnpm --filter @jiuxiao/db db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Isolated database migration failed.' }
  } finally { $env:DATABASE_URL=$previousDatabase; Pop-Location }
}
if (!(Test-Path (Join-Path $root 'apps/api/dist/index.js'))) {
  throw 'Build @jiuxiao/api before starting the isolated host.'
}
if ($Mode -eq 'fixture-omega' -and !(Test-Path (Join-Path $root 'apps/web/dist/index.html'))) {
  Push-Location $root
  try {
    corepack pnpm --filter @jiuxiao/web build
    if ($LASTEXITCODE -ne 0) { throw 'Isolated game web build failed.' }
  } finally { Pop-Location }
}
node (Join-Path $PSScriptRoot 'play.mjs')
exit $LASTEXITCODE
