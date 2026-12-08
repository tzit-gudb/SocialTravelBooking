@extends('emails.layouts.base', [
    'emailTitle' => 'Nhắc lịch chuyến đi sắp tới — ' . ($reminder['booking_code'] ?? ''),
    'badgeText' => 'Sắp khởi hành',
    'badgeBg' => '#EFF6FF',
    'badgeColor' => '#1D4ED8',
    'badgeBorder' => '#BFDBFE',
    'accentColor' => '#0EA5A4',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        Chuyến đi của bạn bắt đầu trong vòng 24 giờ tới
    </h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $reminder['contact_name'] }}</strong>, đừng quên chuẩn bị hành lý và giấy tờ cần thiết cho lịch trình sắp tới của bạn cùng <strong>{{ $reminder['provider_name'] }}</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:20px;">
        <tr>
            <td align="center" style="padding:18px;">
                <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748B;">Mã QR Check-in nhanh</p>
                <p style="margin:0 0 12px 0;font-size:16px;font-weight:700;font-family:monospace;color:#0F766E;">{{ $reminder['booking_code'] }}</p>
                @if(!empty($reminder['qr_png_base64']) && isset($message))
                    <img src="{{ $message->embedData(base64_decode($reminder['qr_png_base64']), 'checkin-qr.png', 'image/png') }}" alt="QR {{ $reminder['booking_code'] }}" width="160" height="160" style="display:block;border-radius:10px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:6px;">
                @elseif(!empty($reminder['qr_image_url']))
                    <img src="{{ $reminder['qr_image_url'] }}" alt="QR {{ $reminder['booking_code'] }}" width="160" height="160" style="display:block;border-radius:10px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:6px;">
                @endif
            </td>
        </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13.5px;">
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;width:40%;">Dịch vụ</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $reminder['service_name'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Thời gian</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $reminder['schedule_label'] }}</td>
        </tr>
        @if(!empty($reminder['checkin_time']))
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Giờ nhận dịch vụ</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F766E;font-weight:700;text-align:right;">{{ $reminder['checkin_time'] }}</td>
        </tr>
        @endif
        @if(!empty($reminder['address']))
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Địa điểm</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;text-align:right;">{{ $reminder['address'] }}</td>
        </tr>
        @endif
        @if(!empty($reminder['provider_phone']))
        <tr>
            <td style="padding:9px 0;color:#64748B;">Hotline đối tác</td>
            <td style="padding:9px 0;color:#0F172A;font-weight:600;text-align:right;">{{ $reminder['provider_phone'] }}</td>
        </tr>
        @endif
    </table>
@endsection
