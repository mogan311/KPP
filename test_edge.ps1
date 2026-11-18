$edgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$url = "file:///c:/Users/mogan/OneDrive/Desktop/KPP/kpp-silks-admin/index.html"
$userDir = "$env:TEMP\edge_test_profile"

$proc = Start-Process -FilePath $edgePath -ArgumentList "--remote-debugging-port=9223", "--user-data-dir=$userDir", "--headless=new", $url -PassThru

Start-Sleep -Seconds 2

try {
    $pages = Invoke-RestMethod -Uri "http://127.0.0.1:9223/json"
    $page = $pages | Where-Object { $_.url -like "*index.html*" }
    Write-Output "Found target page: $($page.title)"
} catch {
    Write-Output "CDP Error: $_"
}

if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
}
Remove-Item -Recurse -Force $userDir -ErrorAction SilentlyContinue
