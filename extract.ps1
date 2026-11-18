$content = [System.IO.File]::ReadAllText("$PSScriptRoot\kpp-silks-admin\index.html")
$idx1 = $content.IndexOf("<script>")
if ($idx1 -ge 0) {
    $idx1 += 8
    $idx2 = $content.LastIndexOf("</script>")
    $js = $content.Substring($idx1, $idx2 - $idx1)
    [System.IO.File]::WriteAllText("$PSScriptRoot\admin_script.js", $js)
    Write-Output "Extracted admin_script.js length: $($js.Length)"
} else {
    Write-Output "Not found"
}
