@extends('emails.layouts.base', [
    'audience' => 'tourist',
    'emailTitle' => 'Nhắc lịch chuyến đi sắp tới — ' . ($reminder['booking_code'] ?? ''),
    'badgeText' => 'Sắp khởi hành',
    'badgeBg' => '#F0F9FF',
    'badgeColor' => '#0369A1',
    'badgeBorder' => '#BAE6FD',
    'accentColor' => '#0284C7',
])

@section('content')
    <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        Chuyến đi của bạn bắt đầu trong vòng 24 giờ tới
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $reminder['contact_name'] }}</strong>, đừng quên chuẩn bị hành lý và giấy tờ cần thiết cho lịch trình sắp tới cùng <strong style="color:#0F172A;">{{ $reminder['provider_name'] }}</strong>.
    </p>

    {{-- Quick Check-in QR Box --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F0F9FF;border:1px solid #BAE6FD;border-radius:14px;margin-bottom:22px;">
        <tr>
            <td align="center" style="padding:20px;">
                <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#0369A1;">
                    Mã QR Check-in nhanh
                </p>
                <p style="margin:0 0 14px 0;font-size:18px;font-weight:800;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#0F172A;">
                    {{ $reminder['booking_code'] }}
                </p>
                @if(!empty($reminder['qr_png_base64']) && isset($message))
                    <img src="{{ $message->embedData(base64_decode($reminder['qr_png_base64']), 'checkin-qr.png', 'image/png') }}" alt="QR {{ $reminder['booking_code'] }}" width="164" height="164" style="display:block;border-radius:12px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:8px;">
                @elseif(!empty($reminder['qr_image_url']))
                    <img src="{{ $reminder['qr_image_url'] }}" alt="QR {{ $reminder['booking_code'] }}" width="164" height="164" style="display:block;border-radius:12px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:8px;">
                @endif
            </td>
        </tr>
    </table>

    {{-- Schedule Card --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:24px;">
        <tr>
            <td style="padding:16px 20px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13.5px;">
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;width:40%;">Dịch vụ</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:700;text-align:right;">{{ $reminder['service_name'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Thời gian</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:600;text-align:right;">{{ $reminder['schedule_label'] }}</td>
                    </tr>
                    @if(!empty($reminder['checkin_time']))
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Giờ nhận dịch vụ</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0284C7;font-weight:700;text-align:right;">{{ $reminder['checkin_time'] }}</td>
                    </tr>
                    @endif
                    @if(!empty($reminder['address']))
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Địa điểm</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#334155;text-align:right;">{{ $reminder['address'] }}</td>
                    </tr>
                    @endif
                    @if(!empty($reminder['provider_phone']))
                    <tr>
                        <td style="padding:8px 0 2px 0;color:#64748B;">Hotline đối tác</td>
                        <td style="padding:8px 0 2px 0;color:#0F172A;font-weight:700;text-align:right;">{{ $reminder['provider_phone'] }}</td>
                    </tr>
                    @endif
                </table>
            </td>
        </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
        <tr>
            <td align="center" style="border-radius:10px;background-color:#0284C7;">
                <a href="{{ $reminder['app_url'] ?? 'https://socialtravelbooking.id.vn' }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Xem lịch trình trên ứng dụng
                </a>
            </td>
        </tr>
    </table>
@endsection
