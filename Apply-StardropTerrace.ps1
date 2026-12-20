#Requires -Version 7.0
[CmdletBinding()]
param(
    [string]$ThemeDirectory = (Join-Path $PSScriptRoot 'nopCommerce_5.00.2_Source (1)/src/Presentation/Nop.Web/Themes/Terrace')
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ThemeDirectory).Path
$manifestPath = Join-Path $PSScriptRoot 'stardrop-terrace-overlay.json'
$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json -AsHashtable

function Get-TextHash([string]$Value) {
    $bytes = [Text.Encoding]::UTF8.GetBytes($Value)
    return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

$updates = [ordered]@{}
foreach ($entry in $manifest.GetEnumerator()) {
    if ($entry.Key -notmatch '^(?:[\w.-]+/)*[\w.-]+$' -or $entry.Key.Split('/') -contains '..') {
        throw "Invalid overlay path: $($entry.Key)"
    }

    $path = Join-Path $root $entry.Key
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Terrace 5.00 file missing: $($entry.Key)"
    }

    $text = [IO.File]::ReadAllText($path).Replace("`r`n", "`n").TrimEnd("`n")
    $hash = Get-TextHash $text
    if ($hash -eq $entry.Value.result) {
        continue
    }
    if ($hash -ne $entry.Value.original) {
        throw "Unexpected Terrace file version or local edits: $($entry.Key)"
    }

    $lines = [Collections.Generic.List[string]]::new()
    $lines.AddRange([string[]]$text.Split("`n"))
    foreach ($hunk in ($entry.Value.hunks | Sort-Object -Property index -Descending)) {
        $lines.RemoveRange($hunk.index, $hunk.remove)
        $lines.InsertRange($hunk.index, [string[]]$hunk.insert)
    }

    $updated = $lines -join "`n"
    if ((Get-TextHash $updated) -ne $entry.Value.result) {
        throw "Overlay could not be verified: $($entry.Key)"
    }

    $updates[$path] = $updated + "`n"
}

foreach ($entry in $updates.GetEnumerator()) {
    [IO.File]::WriteAllText($entry.Key, $entry.Value)
}
Write-Output "Applied Stardrop customizations to $($updates.Count) Terrace files."
