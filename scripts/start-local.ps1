param([string]$JavaPath,[string]$FirestoreJar)
$ErrorActionPreference='Stop'
$projectRoot=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ownedProcesses=@()
$runtimeDir=Join-Path $projectRoot '.local'
function Stop-OwnedProcesses {
  foreach($entry in $script:ownedProcesses){
    $process=Get-Process -Id $entry.Id -ErrorAction SilentlyContinue
    if($process -and $process.StartTime.ToUniversalTime().Ticks -eq $entry.StartTicks){Stop-Process -Id $entry.Id -ErrorAction SilentlyContinue}
  }
}
function Start-OwnedProcess($file,$arguments,$name){
  $process=Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeDir "$name.log") -RedirectStandardError (Join-Path $runtimeDir "$name-error.log") -PassThru
  $script:ownedProcesses+=@{Id=$process.Id;StartTicks=$process.StartTime.ToUniversalTime().Ticks}
}
function Wait-LocalPort($port){
  $deadline=[DateTime]::UtcNow.AddSeconds(60)
  while([DateTime]::UtcNow -lt $deadline){
    $client=New-Object System.Net.Sockets.TcpClient
    try{$client.Connect('127.0.0.1',$port);return} catch {Start-Sleep -Milliseconds 250} finally {$client.Dispose()}
    foreach($entry in $script:ownedProcesses){if(!(Get-Process -Id $entry.Id -ErrorAction SilentlyContinue)){throw "A local service stopped. Read logs in $runtimeDir"}}
  }
  throw "Local service on port $port did not start. Read logs in $runtimeDir"
}
try {
  Push-Location $projectRoot
  $workflow=Get-Content -LiteralPath (Join-Path $projectRoot 'config/workflow.json') -Raw | ConvertFrom-Json
  if($workflow.mode -notin @('local-only','development-enabled','development-only','adopted-environments')){throw 'Unsupported workflow mode.'}
  $node=(Get-Command node -ErrorAction Stop).Source
  & $node scripts/check-local-config.mjs
  if($LASTEXITCODE -ne 0){throw 'Local environment check failed.'}
  foreach($port in @(8080,9099,5001,5173)){
    $probe=New-Object System.Net.Sockets.TcpClient
    try{$probe.Connect('127.0.0.1',$port);throw "Port $port is already in use. Stop the existing service first; this launcher will not stop it."} catch [System.Net.Sockets.SocketException] {} finally {$probe.Dispose()}
  }
  if(!(Test-Path -LiteralPath 'node_modules/typescript/bin/tsc')){throw 'Run npm ci first.'}
  if(!$JavaPath){$javaCommand=Get-Command java -ErrorAction SilentlyContinue;if($javaCommand){$JavaPath=$javaCommand.Source}elseif($env:JAVA_HOME){$JavaPath=Join-Path $env:JAVA_HOME 'bin/java.exe'}else{$JavaPath=Join-Path $projectRoot '../../work/runtimes/java21/jdk-21.0.13.0.2+1/bin/java.exe'}}
  if(!(Test-Path -LiteralPath $JavaPath)){throw 'Install Java 21+ or pass -JavaPath with its executable path.'}
  if(!$FirestoreJar){
    $candidates=@((Join-Path $projectRoot '.local/emulators'),(Join-Path $projectRoot '../../work/firebase-emulators'))
    foreach($directory in $candidates){if(Test-Path -LiteralPath $directory){$jar=Get-ChildItem -LiteralPath $directory -Filter 'cloud-firestore-emulator-*.jar' | Sort-Object LastWriteTime -Descending | Select-Object -First 1;if($jar){$FirestoreJar=$jar.FullName;break}}}
  }
  if(!$FirestoreJar -or !(Test-Path -LiteralPath $FirestoreJar)){throw 'Download Firestore emulator first. See docs/local-trial.md or pass -FirestoreJar.'}
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  & $node scripts/game-registry.mjs
  if($LASTEXITCODE -ne 0){throw 'Game registry validation failed.'}
  & $node node_modules/typescript/bin/tsc -p functions
  if($LASTEXITCODE -ne 0){throw 'Functions build failed.'}
  Start-OwnedProcess $JavaPath @('-Duser.language=en','-Duser.country=US','-jar',('"'+$FirestoreJar+'"'),'--host','127.0.0.1','--port','8080','--project_id','demo-laboon-local','--single_project_mode','true','--single_project_mode_error','true','--rules','firestore.rules') 'firestore'
  Wait-LocalPort 8080
  Start-OwnedProcess $node @('scripts/local-services.mjs') 'services'
  Wait-LocalPort 9099
  Wait-LocalPort 5001
  Start-OwnedProcess $node @('node_modules/vite/bin/vite.js','apps/web','--configLoader','native','--mode','emulator','--host','127.0.0.1','--port','5173','--strictPort') 'web'
  Wait-LocalPort 5173
  Write-Host 'Laboon local trial ready: http://127.0.0.1:5173/'
  Write-Host 'DEMO ONLY. No cloud deployment or real Firebase credentials required.'
  Write-Host 'Data is temporary in this launcher and resets after stopping the emulators.'
  Read-Host 'Press Enter to stop these local services' | Out-Null
} finally {Stop-OwnedProcesses;Pop-Location}
