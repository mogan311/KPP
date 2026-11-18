$edgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$url = "http://127.0.0.1:5501/"
$userDir = "$env:TEMP\edge_test_profile2"

$proc = Start-Process -FilePath $edgePath -ArgumentList "--remote-debugging-port=9224", "--user-data-dir=$userDir", "--headless=new", $url -PassThru

Start-Sleep -Seconds 3

try {
    $pages = Invoke-RestMethod -Uri "http://127.0.0.1:9224/json"
    $page = $pages[0]
    $wsUrl = $page.webSocketDebuggerUrl
    Write-Output "WS URL: $wsUrl"

    # Use .NET ClientWebSocket
    Add-Type -AssemblyName System.Net.WebSockets
    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $ct = [System.Threading.CancellationToken]::None
    $ws.ConnectAsync([uri]$wsUrl, $ct).Wait()

    # Enable Runtime and Log
    $cmd = '{"id":1,"method":"Runtime.enable"}'
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($cmd)
    $segment = New-Object System.ArraySegment[byte] -ArgumentList @(,$bytes)
    $ws.SendAsync($segment, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $ct).Wait()

    # Evaluate JavaScript
    $evalCmd = '{"id":2,"method":"Runtime.evaluate","params":{"expression":"(() => { return { errors: window.__ERRORS__ || [], clientExists: Boolean(window.supabase), hasKppSupabase: Boolean(window.KPP_SUPABASE) }; })()","returnByValue":true}}'
    $bytes2 = [System.Text.Encoding]::UTF8.GetBytes($evalCmd)
    $segment2 = New-Object System.ArraySegment[byte] -ArgumentList @(,$bytes2)
    $ws.SendAsync($segment2, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $ct).Wait()

    Start-Sleep -Milliseconds 800
    $buffer = New-Object byte[] 65536
    $recvSegment = New-Object System.ArraySegment[byte] -ArgumentList @(,$buffer)
    $result = $ws.ReceiveAsync($recvSegment, $ct).Result
    $responseStr = [System.Text.Encoding]::UTF8.GetString($buffer, 0, $result.Count)
    Write-Output "Response: $responseStr"

    $ws.CloseAsync([System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure, "Done", $ct).Wait()
} catch {
    Write-Output "Error: $_"
}

if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
}
Remove-Item -Recurse -Force $userDir -ErrorAction SilentlyContinue
