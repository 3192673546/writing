param(
    [switch]$ClearDefaultIfWriting
)

$ErrorActionPreference = "Stop"

$progId = "Writing.Markdown"
$extensions = @(".md", ".markdown")
$applicationKeyPattern = "HKCU:\Software\Classes\Applications\Writing.exe"

if (Test-Path -LiteralPath $applicationKeyPattern) {
    Remove-Item -LiteralPath $applicationKeyPattern -Recurse -Force
}

$progIdKey = "HKCU:\Software\Classes\$progId"
if (Test-Path -LiteralPath $progIdKey) {
    Remove-Item -LiteralPath $progIdKey -Recurse -Force
}

foreach ($extension in $extensions) {
    $extensionKey = "HKCU:\Software\Classes\$extension"
    $openWithProgIdsKey = Join-Path $extensionKey "OpenWithProgids"

    if (Test-Path -LiteralPath $openWithProgIdsKey) {
        $property = Get-ItemProperty -LiteralPath $openWithProgIdsKey -Name $progId -ErrorAction SilentlyContinue
        if ($null -ne $property) {
            Remove-ItemProperty -LiteralPath $openWithProgIdsKey -Name $progId -Force
        }
    }

    if ($ClearDefaultIfWriting -and (Test-Path -LiteralPath $extensionKey)) {
        $currentDefault = (Get-Item -LiteralPath $extensionKey).GetValue("")
        if ($currentDefault -eq $progId) {
            Set-Item -LiteralPath $extensionKey -Value "" | Out-Null
        }
    }
}

Write-Host "Writing's current-user Markdown Open With registration has been removed."
if (-not $ClearDefaultIfWriting) {
    Write-Host "Default app was not cleared. Add -ClearDefaultIfWriting to clear a Writing default association."
}
