param(
    [string]$ExePath = "",
    [switch]$SetDefault
)

$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")
if (-not $ExePath) {
    $ExePath = Join-Path $projectRoot "dist-electron\win-unpacked\Writing.exe"
}

$resolvedExe = Resolve-Path -LiteralPath $ExePath
$exeFullPath = $resolvedExe.ProviderPath
$exeName = Split-Path -Leaf $exeFullPath
$commandValue = '"' + $exeFullPath + '" "%1"'
$progId = "Writing.Markdown"
$extensions = @(".md", ".markdown")

function Ensure-RegistryKey {
    param([string]$Path)

    if (-not (Test-Path -LiteralPath $Path)) {
        New-Item -Path $Path -Force | Out-Null
    }
}

function Set-DefaultValue {
    param(
        [string]$Path,
        [string]$Value
    )

    Ensure-RegistryKey -Path $Path
    Set-Item -LiteralPath $Path -Value $Value | Out-Null
}

$applicationKey = "HKCU:\Software\Classes\Applications\$exeName"
Ensure-RegistryKey -Path $applicationKey
New-ItemProperty -LiteralPath $applicationKey -Name "FriendlyAppName" -Value "Writing" -PropertyType String -Force | Out-Null

$supportedTypesKey = Join-Path $applicationKey "SupportedTypes"
Ensure-RegistryKey -Path $supportedTypesKey
foreach ($extension in $extensions) {
    New-ItemProperty -LiteralPath $supportedTypesKey -Name $extension -Value "" -PropertyType String -Force | Out-Null
}

$applicationCommandKey = Join-Path $applicationKey "shell\open\command"
Set-DefaultValue -Path $applicationCommandKey -Value $commandValue

$progIdKey = "HKCU:\Software\Classes\$progId"
Set-DefaultValue -Path $progIdKey -Value "Markdown Document"
Set-DefaultValue -Path (Join-Path $progIdKey "DefaultIcon") -Value ('"' + $exeFullPath + '",0')
Set-DefaultValue -Path (Join-Path $progIdKey "shell\open\command") -Value $commandValue

foreach ($extension in $extensions) {
    $extensionKey = "HKCU:\Software\Classes\$extension"
    $openWithProgIdsKey = Join-Path $extensionKey "OpenWithProgids"
    Ensure-RegistryKey -Path $openWithProgIdsKey
    New-ItemProperty -LiteralPath $openWithProgIdsKey -Name $progId -Value "" -PropertyType String -Force | Out-Null

    if ($SetDefault) {
        Set-DefaultValue -Path $extensionKey -Value $progId
    }
}

Write-Host "Writing has been registered in the current user's Markdown Open With list."
Write-Host "EXE: $exeFullPath"
if ($SetDefault) {
    Write-Host ".md / .markdown default app has been set to Writing."
} else {
    Write-Host "Default app was not changed. Use Windows Open With to choose Writing."
}
