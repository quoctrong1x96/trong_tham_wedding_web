param(
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$Dist,
    [Parameter(Mandatory)][string]$BookSource
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$files = @(Get-ChildItem -LiteralPath $Source -File -Recurse |
    Where-Object { $_.Extension -in '.jpg', '.jpeg', '.png' } |
    Sort-Object FullName)
if ($files.Count -eq 0) { throw 'No pre-wedding photos found.' }

$album = Join-Path $Dist 'assets/images/album'
$thumbs = Join-Path $album 'thumbs'
New-Item -ItemType Directory -Force $album,$thumbs | Out-Null
$jpeg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
    Where-Object { $_.MimeType -eq 'image/jpeg' }

function Save-AlbumJpeg($image, [string]$path, [int]$longEdge, [long]$quality, [Drawing.Rectangle]$crop = [Drawing.Rectangle]::Empty) {
    if ($crop.IsEmpty) { $crop = [Drawing.Rectangle]::new(0, 0, $image.Width, $image.Height) }
    $scale = [Math]::Min(1.0, $longEdge / [Math]::Max($crop.Width, $crop.Height))
    $width = [Math]::Max(1, [int]($crop.Width * $scale))
    $height = [Math]::Max(1, [int]($crop.Height * $scale))
    $bitmap = [Drawing.Bitmap]::new($width, $height, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
    try {
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([Drawing.Color]::White)
            $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.DrawImage($image, [Drawing.Rectangle]::new(0, 0, $width, $height),
                $crop, [Drawing.GraphicsUnit]::Pixel)
        } finally { $graphics.Dispose() }
        $parameters = [Drawing.Imaging.EncoderParameters]::new(1)
        try {
            $parameters.Param[0] = [Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality, $quality)
            $bitmap.Save($path, $jpeg, $parameters)
        } finally { $parameters.Dispose() }
    } finally { $bitmap.Dispose() }
}

# Apply camera orientation before saving web copies without EXIF metadata.
$rotations = @('RotateNoneFlipNone', 'RotateNoneFlipX', 'Rotate180FlipNone', 'Rotate180FlipX',
    'Rotate90FlipX', 'Rotate90FlipNone', 'Rotate270FlipX', 'Rotate270FlipNone')
$coverNames = @{
    '_HIO0505' = 'couple-welcome.jpg'
    '_HIO0801' = 'couple-bride.jpg'
    '_HIO0546' = 'couple-journey.jpg'
    '_HIO0652' = 'couple-groom.jpg'
    '_HIO0775' = 'couple-details.jpg'
}
$coversWritten = 0
$names = @()
for ($i = 0; $i -lt $files.Count; $i++) {
    $name = 'photo-{0:D4}.jpg' -f ($i + 1)
    $image = [Drawing.Image]::FromFile($files[$i].FullName)
    try {
        if ($image.PropertyIdList -contains 274) {
            $orientation = $image.GetPropertyItem(274).Value[0]
            if ($orientation -ge 2 -and $orientation -le 8) {
                $image.RotateFlip([Drawing.RotateFlipType]$rotations[$orientation - 1])
            }
        }
        Save-AlbumJpeg $image (Join-Path $album $name) 2048 86
        Save-AlbumJpeg $image (Join-Path $thumbs $name) 640 80
        if ($coverNames.ContainsKey($files[$i].BaseName)) {
            Copy-Item -LiteralPath (Join-Path $album $name) -Destination (Join-Path $album $coverNames[$files[$i].BaseName]) -Force
            $coversWritten++
        }
        $names += $name
    } finally { $image.Dispose() }
}
if ($coversWritten -ne $coverNames.Count) { throw 'Missing a selected pre-wedding cover photo.' }

$json = ConvertTo-Json -InputObject $names -Compress
$book = Join-Path $album 'book'
New-Item -ItemType Directory -Force $book | Out-Null
$bookFiles = @(Get-ChildItem -LiteralPath $BookSource -File |
    Where-Object { $_.Name -match '^AB .*_\d+\.jpe?g$' } |
    Sort-Object { [int]([regex]::Match($_.BaseName, '\d+$').Value) })
$coverFile = @(Get-ChildItem -LiteralPath $BookSource -File |
    Where-Object { $_.Name -match '^1\. .+\.jpe?g$' })
if ($coverFile.Count -ne 1 -or $bookFiles.Count -eq 0) { throw 'Expected one cover and at least one album spread.' }

$cover = [Drawing.Image]::FromFile($coverFile[0].FullName)
try {
    $mid = [int][Math]::Floor($cover.Width / 2)
    $back = [Drawing.Rectangle]::new(0, 0, $mid, $cover.Height)
    $front = [Drawing.Rectangle]::new($mid, 0, ($cover.Width - $mid), $cover.Height)
    Save-AlbumJpeg $cover (Join-Path $book 'front.jpg') 1600 88 $front
    Save-AlbumJpeg $cover (Join-Path $book 'back.jpg') 1600 88 $back
} finally { $cover.Dispose() }

$spreads = @(for ($i = 0; $i -lt $bookFiles.Count; $i++) {
    $name = 'spread-{0:D2}.jpg' -f ($i + 1)
    $image = [Drawing.Image]::FromFile($bookFiles[$i].FullName)
    try { Save-AlbumJpeg $image (Join-Path $book $name) 2400 88 }
    finally { $image.Dispose() }
    $name
})
$bookJson = ConvertTo-Json -InputObject (@('front.jpg') + $spreads + @('back.jpg')) -Compress
[IO.File]::WriteAllText((Join-Path $Dist 'assets/js/album-photos.js'),
    "window.WEDDING_ALBUM = $json;`nwindow.WEDDING_BOOK = $bookJson;`n")
Write-Host "Built album with $($names.Count) photos."
