<?php

namespace App\Services;

use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Support\Facades\Log;

/**
 * Pure-PHP PNG QR code generator (uses chillerlan/php-qrcode matrix + built-in zlib).
 * Requires no GD/Imagick extension and never sends sensitive tokens to external QR APIs.
 */
class QrCodeImageService
{
    public function generatePngBase64(string $payload, int $scale = 6, int $quietZone = 3): ?string
    {
        $pngBytes = $this->generatePngBytes($payload, $scale, $quietZone);

        return $pngBytes !== null ? base64_encode($pngBytes) : null;
    }

    public function generatePngBytes(string $payload, int $scale = 6, int $quietZone = 3): ?string
    {
        if (trim($payload) === '' || ! function_exists('gzcompress')) {
            return null;
        }

        try {
            $options = new QROptions([
                'eccLevel' => EccLevel::M,
                'addQuietzone' => true,
                'quietzoneSize' => max(1, $quietZone),
            ]);

            $matrix = (new QRCode($options))->getQRMatrix($payload);
            $size = $matrix->getSize();
            $imgSize = $size * max(1, $scale);

            $rawRows = '';
            for ($y = 0; $y < $size; $y++) {
                $rowPixels = '';
                for ($x = 0; $x < $size; $x++) {
                    // 0x00 = black module, 0xFF = white background (8-bit grayscale)
                    $color = $matrix->check($x, $y) ? "\x00" : "\xFF";
                    $rowPixels .= str_repeat($color, $scale);
                }

                // Filter byte 0 (None) + scanline repeated $scale times vertically
                $scanline = "\x00".$rowPixels;
                $rawRows .= str_repeat($scanline, $scale);
            }

            return $this->encodeGrayscalePng($imgSize, $imgSize, $rawRows);
        } catch (\Throwable $e) {
            Log::warning('Không thể sinh ảnh QR cục bộ: '.$e->getMessage());

            return null;
        }
    }

    private function encodeGrayscalePng(int $width, int $height, string $rawScanlines): string
    {
        $ihdr = pack('NNCCCCC', $width, $height, 8, 0, 0, 0, 0);
        $compressed = gzcompress($rawScanlines, 6);

        return "\x89PNG\r\n\x1a\n"
            .$this->pngChunk('IHDR', $ihdr)
            .$this->pngChunk('IDAT', $compressed !== false ? $compressed : '')
            .$this->pngChunk('IEND', '');
    }

    private function pngChunk(string $type, string $data): string
    {
        return pack('N', strlen($data))
            .$type
            .$data
            .pack('N', crc32($type.$data));
    }
}
