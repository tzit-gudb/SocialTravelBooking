@extends('emails.layouts.base', [
    'emailTitle' => 'Vé điện tử xác nhận đặt chỗ ' . ($ticket['booking_code'] ?? ''),
    'badgeText' => 'Đã xác nhận',
    'badgeBg' => '#ECFDF5',
    'badgeColor' => '#047857',
    'badgeBorder' => '#A7F3D0',
    'accentColor' => '#059669',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        Đặt chỗ của bạn đã được xác nhận
    </h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $ticket['contact_name'] }}</strong>, đơn đặt dịch vụ của bạn đã hoàn tất xác nhận. Vui lòng xuất trình mã QR bên dưới cho nhà cung cấp khi đến nhận dịch vụ.
    </p>

    {{-- QR E-Ticket Box --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:22px;">
        <tr>
            <td align="center" style="padding:20px;">
                <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;">
                    Mã vé điện tử Check-in
                </p>
                <p style="margin:0 0 14px 0;font-size:18px;font-weight:700;font-family:monospace;color:#0F766E;letter-spacing:0.04em;">
                    {{ $ticket['booking_code'] }}
                </p>
                @if(!empty($ticket['qr_png_base64']) && isset($message))
                    <img src="{{ $message->embedData(base64_decode($ticket['qr_png_base64']), 'checkin-qr.png', 'image/png') }}" alt="QR Check-in {{ $ticket['booking_code'] }}" width="180" height="180" style="display:block;border-radius:10px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:8px;">
                @elseif(!empty($ticket['qr_image_url']))
                    <img src="{{ $ticket['qr_image_url'] }}" alt="QR Check-in {{ $ticket['booking_code'] }}" width="180" height="180" style="display:block;border-radius:10px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:8px;">
                @endif
                <p style="margin:12px 0 0 0;font-size:12px;color:#64748B;">
                    Đưa mã QR này để nhà cung cấp quét xác nhận khi check-in.
                </p>
            </td>
        </tr>
    </table>

    {{-- Service & Schedule Details --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin-bottom:20px;font-size:13.5px;">
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;width:40%;">Dịch vụ</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['service_name'] }}</td>
        </tr>
        @if(!empty($ticket['room_type_name']))
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Hạng phòng</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['room_type_name'] }}</td>
        </tr>
        @endif
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Nhà cung cấp</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['provider_name'] }}</td>
        </tr>
        @if(!empty($ticket['address']))
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Địa chỉ</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;text-align:right;">{{ $ticket['address'] }}</td>
        </tr>
        @endif
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Thời gian</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['schedule_label'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Số lượng</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;text-align:right;">{{ $ticket['quantity'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Tổng giá trị đơn</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['total_amount_formatted'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Đã thanh toán cọc</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#047857;font-weight:700;text-align:right;">{{ $ticket['deposit_amount_formatted'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;color:#64748B;">Còn thanh toán khi nhận dịch vụ</td>
            <td style="padding:9px 0;color:#0F172A;font-weight:700;text-align:right;">{{ $ticket['remaining_amount_formatted'] }}</td>
        </tr>
    </table>

    @if(!empty($ticket['cancellation_policy']))
        <div style="padding:14px 16px;background-color:#F0FDFA;border:1px solid #CCFBF1;border-radius:10px;font-size:12.5px;line-height:1.6;color:#115E59;">
            <strong>Chính sách hủy & check-in:</strong> {{ $ticket['cancellation_policy'] }}
        </div>
    @endif
@endsection
