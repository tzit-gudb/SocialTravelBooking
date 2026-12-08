<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $emailTitle ?? 'Social Travel Booking' }}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0F172A;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;padding:28px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:14px;border:1px solid #E2E8F0;overflow:hidden;">
                    {{-- Header --}}
                    <tr>
                        <td style="padding:24px 28px;background-color:#FFFFFF;border-bottom:1px solid #E2E8F0;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td style="vertical-align:middle;">
                                        <span style="display:inline-block;width:10px;height:10px;border-radius:999px;background-color:#0EA5A4;margin-right:8px;vertical-align:middle;"></span>
                                        <span style="font-size:17px;font-weight:700;letter-spacing:-0.02em;color:#0F172A;vertical-align:middle;">Social Travel Booking</span>
                                    </td>
                                    @if(!empty($badgeText))
                                        <td align="right" style="vertical-align:middle;">
                                            <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background-color:{{ $badgeBg ?? '#F0FDFA' }};color:{{ $badgeColor ?? '#0F766E' }};border:1px solid {{ $badgeBorder ?? '#CCFBF1' }};">
                                                {{ $badgeText }}
                                            </span>
                                        </td>
                                    @endif
                                </tr>
                            </table>
                        </td>
                    </tr>

                    {{-- Semantic top rail --}}
                    <tr>
                        <td style="height:3px;background-color:{{ $accentColor ?? '#0EA5A4' }};font-size:0;line-height:0;">&nbsp;</td>
                    </tr>

                    {{-- Body --}}
                    <tr>
                        <td style="padding:28px;">
                            @yield('content')
                        </td>
                    </tr>

                    {{-- Footer --}}
                    <tr>
                        <td style="padding:20px 28px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.6;color:#64748B;">
                            <p style="margin:0 0 6px 0;color:#475569;font-weight:600;">Social Travel Booking — Nền tảng đặt dịch vụ & cộng đồng du lịch</p>
                            <p style="margin:0;">Email này được gửi tự động từ hệ thống. Nếu cần hỗ trợ, vui lòng liên hệ hotline <strong style="color:#0F172A;">1900 8892</strong> hoặc phản hồi qua trung tâm hỗ trợ trong ứng dụng.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
