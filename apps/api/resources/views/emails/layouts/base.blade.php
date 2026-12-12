@php
    $mobileAppUrl = rtrim((string) config('app.mobile_app_url', 'https://socialtravelbooking.id.vn'), '/');
    if ($mobileAppUrl === '' || str_contains($mobileAppUrl, 'localhost') || str_contains($mobileAppUrl, '127.0.0.1')) {
        $mobileAppUrl = 'https://socialtravelbooking.id.vn';
    }
    $portalAppUrl = rtrim((string) config('app.frontend_url', 'https://portal.socialtravelbooking.id.vn'), '/');
    if ($portalAppUrl === '' || str_contains($portalAppUrl, 'localhost') || str_contains($portalAppUrl, '127.0.0.1')) {
        $portalAppUrl = 'https://portal.socialtravelbooking.id.vn';
    }
    $resolvedBrandHref = $brandHref ?? (($audience ?? 'tourist') === 'provider' ? $portalAppUrl : $mobileAppUrl);
@endphp
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $emailTitle ?? 'Social Travel Booking' }}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Quicksand:wght@700&display=swap" rel="stylesheet">
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Quicksand:wght@700&display=swap');
    </style>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0F172A;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:32px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:16px;border:1px solid #E2E8F0;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
                    {{-- Top Brand Accent Rail --}}
                    <tr>
                        <td style="height:4px;background-color:{{ $accentColor ?? '#0284C7' }};font-size:0;line-height:0;">&nbsp;</td>
                    </tr>

                    {{-- Brand Header (Wordmark chuẩn Quicksand giống Web & Mobile) --}}
                    <tr>
                        <td style="padding:24px 32px;background-color:#FFFFFF;border-bottom:1px solid #F1F5F9;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td style="vertical-align:middle;">
                                        <a href="{{ $resolvedBrandHref }}" target="_blank" style="text-decoration:none;display:inline-block;">
                                            <div style="font-family:'Quicksand','Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:23px;font-weight:700;letter-spacing:-0.02em;color:#0284C7;line-height:1.2;">
                                                Social Travel Booking
                                            </div>
                                            <div style="font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:11.5px;font-weight:500;color:#64748B;line-height:1.35;margin-top:3px;">
                                                Đặt dịch vụ &amp; Cộng đồng du lịch
                                            </div>
                                        </a>
                                    </td>
                                    @if(!empty($badgeText))
                                        <td align="right" style="vertical-align:middle;padding-left:12px;">
                                            <span style="display:inline-block;padding:5px 12px;border-radius:999px;font-size:11.5px;font-weight:700;background-color:{{ $badgeBg ?? '#F0F9FF' }};color:{{ $badgeColor ?? '#0369A1' }};border:1px solid {{ $badgeBorder ?? '#BAE6FD' }};white-space:nowrap;">
                                                {{ $badgeText }}
                                            </span>
                                        </td>
                                    @endif
                                </tr>
                            </table>
                        </td>
                    </tr>

                    {{-- Main Body --}}
                    <tr>
                        <td style="padding:30px 32px;">
                            @yield('content')
                        </td>
                    </tr>

                    {{-- Branded Footer --}}
                    <tr>
                        <td style="padding:22px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.65;color:#64748B;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:10px;">
                                <tr>
                                    <td style="font-family:'Quicksand','Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;color:#0284C7;">
                                        Social Travel Booking
                                    </td>
                                    <td align="right" style="font-size:12px;">
                                        <a href="{{ $mobileAppUrl }}" target="_blank" style="color:#0284C7;text-decoration:none;font-weight:600;">Ứng dụng Du khách</a>
                                        <span style="color:#CBD5E1;padding:0 6px;">|</span>
                                        <a href="{{ $portalAppUrl }}" target="_blank" style="color:#0284C7;text-decoration:none;font-weight:600;">Cổng Đối tác</a>
                                    </td>
                                </tr>
                            </table>
                            <p style="margin:0 0 6px 0;color:#64748B;">
                                Email này được gửi tự động từ <strong style="color:#334155;">no-reply@socialtravelbooking.id.vn</strong>. Nếu cần hỗ trợ nhanh, vui lòng liên hệ hotline <strong style="color:#0F172A;">1900 8892</strong>.
                            </p>
                            <p style="margin:0;font-size:11px;color:#94A3B8;">
                                &copy; {{ date('Y') }} Social Travel Booking. Bảo lưu mọi quyền.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
