$Host.UI.RawUI.WindowTitle = "E-Electrical Safety Inspection System - SCML"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeBin = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
$nodeExe = Join-Path $nodeBin "node.exe"

if (-not (Test-Path $nodeExe)) {
    $found = Get-Command node -ErrorAction SilentlyContinue
    if ($found) { $nodeExe = $found.Source }
}

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "  ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือนผ่านเว็บแอปพลิเคชัน" -ForegroundColor Green
Write-Host "            (E-Electrical Safety Inspection System)" -ForegroundColor Yellow
Write-Host "                  SCML (Thailand) Co., Ltd." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

$backendDir = Join-Path $rootDir "backend"
$frontendDir = Join-Path $rootDir "frontend"
$viteScript = Join-Path $frontendDir "node_modules\vite\bin\vite.js"

Write-Host "[1/3] กำลังเริ่มต้น Backend API Server (Port 5000)..." -ForegroundColor White
$backendProc = Start-Process -FilePath $nodeExe -ArgumentList "server.js" -WorkingDirectory $backendDir -PassThru

Start-Sleep -Seconds 3

Write-Host "[2/3] กำลังเริ่มต้น Frontend Web (Port 5173)..." -ForegroundColor White
$frontendProc = Start-Process -FilePath $nodeExe -ArgumentList "`"$viteScript`"", "--host" -WorkingDirectory $frontendDir -PassThru

Start-Sleep -Seconds 2

Write-Host "[3/3] เปิดเว็บเบราว์เซอร์ไปยัง http://localhost:5173 ..." -ForegroundColor Green
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "  ระบบพร้อมใช้งานแล้วที่: http://localhost:5173" -ForegroundColor Yellow
Write-Host ""
Write-Host "  บัญชีผู้ใช้สำหรับการทดสอบ:" -ForegroundColor White
Write-Host "    - Admin (ผู้ดูแลระบบ) : admin    / admin1234" -ForegroundColor Cyan
Write-Host "    - SHE (เจ้าหน้าที่ SHE) : she      / she1234" -ForegroundColor Cyan
Write-Host "    - ตัวแทน ฝ่ายผลิต (PD) : rep_pd   / rep1234" -ForegroundColor Cyan
Write-Host "    - ตัวแทน แผนกอื่นๆ     : rep_hr, rep_mt1, rep_ut, rep_mt2," -ForegroundColor Gray
Write-Host "                             rep_qaqc, rep_scwh (รหัส: rep1234)" -ForegroundColor Gray
Write-Host ""
Write-Host "  (กด Enter หรือปิดหน้าต่างนี้เมื่อต้องการหยุดระบบ)" -ForegroundColor DarkGray
Write-Host "======================================================================" -ForegroundColor Green

Read-Host "กด Enter เพื่อปิดระบบ..."
Stop-Process -Id $backendProc.Id, $frontendProc.Id -ErrorAction SilentlyContinue -Force
