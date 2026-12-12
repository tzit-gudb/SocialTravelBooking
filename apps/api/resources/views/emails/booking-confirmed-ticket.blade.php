@extends('emails.layouts.base', [
    'audience' => 'tourist',
    'emailTitle' => 'Vé điện tử xác nhận đặt chỗ ' . ($ticket['booking_code'] ?? ''),
    'badgeText' => 'Đã xác nhận',
    'badgeBg' => '#ECFDF5',
    'badgeColor' => '#047857',
    'badgeBorder' => '#A7F3D0',
    'accentColor' => '#059669',
])

@section('content')
    <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        Đặt chỗ của bạn đã được xác nhận!
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $ticket['contact_name'] }}</strong>, hành trình của bạn đã sẵn sàng. Vui lòng xuất trình mã QR điện tử bên dưới cho nhà cung cấp khi đến nhận dịch vụ.
    </p>

    {{-- QR E-Ticket Card --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F0F9FF;border:1px solid #BAE6FD;border-radius:14px;margin-bottom:24px;">
        <tr>
            <td align="center" style="padding:22px 20px;">
                <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0369A1;">
                    Mã vé điện tử Check-in
                </p>
                <p style="margin:0 0 14px 0;font-size:20px;font-weight:800;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#0F172A;letter-spacing:0.05em;">
                    {{ $ticket['booking_code'] }}
                </p>
                @if(!empty($ticket['qr_png_base64']) && isset($message))
                    <img src="{{ $message->embedData(base64_decode($ticket['qr_png_base64']), 'checkin-qr.png', 'image/png') }}" alt="QR Check-in {{ $ticket['booking_code'] }}" width="176" height="176" style="display:block;border-radius:12px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:10px;">
                @elseif(!empty($ticket['qr_image_url']))
                    <img src="{{ $ticket['qr_image_url'] }}" alt="QR Check-in {{ $ticket['booking_code'] }}" width="176" height="176" style="display:block;border-radius:12px;border:1px solid #E2E8F0;background-color:#FFFFFF;padding:10px;">
                @endif
                <p style="margin:12px 0 0 0;font-size:12px;color:#475569;">
                    Đưa mã QR này để đối tác quét xác nhận khi check-in.
                </p>
            </td>
        </tr>
    </table>

    {{-- Service & Payment Details Card --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:22px;">
        <tr>
            <td style="padding:16px 20px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13.5px;">
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;width:42%;">Dịch vụ</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:700;text-align:right;">{{ $ticket['service_name'] }}</td>
                    </tr>
                    @if(!empty($ticket['room_type_name']))
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Hạng phòng</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['room_type_name'] }}</td>
                    </tr>
                    @endif
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Nhà cung cấp</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['provider_name'] }}</td>
                    </tr>
                    @if(!empty($ticket['address']))
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Địa chỉ</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#334155;text-align:right;">{{ $ticket['address'] }}</td>
                    </tr>
                    @endif
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Thời gian</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['schedule_label'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Số lượng</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:600;text-align:right;">{{ $ticket['quantity'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Tổng giá trị đơn</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:700;text-align:right;">{{ $ticket['total_amount_formatted'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Đã thanh toán cọc</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#059669;font-weight:700;text-align:right;">{{ $ticket['deposit_amount_formatted'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0 2px 0;color:#64748B;">Còn thanh toán khi nhận dịch vụ</td>
                        <td style="padding:8px 0 2px 0;color:#0F172A;font-weight:800;text-align:right;">{{ $ticket['remaining_amount_formatted'] }}</td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    @if(!empty($ticket['cancellation_policy']))
        <div style="padding:14px 16px;background-color:#F0FDFA;border:1px solid #99F6E4;border-radius:12px;font-size:12.5px;line-height:1.6;color:#115E59;margin-bottom:24px;">
            <strong>Chính sách hủy &amp; check-in:</strong> {{ $ticket['cancellation_policy'] }}
        </div>
    @endif

    {{-- Primary CTA --}}
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
        <tr>
            <td align="center" style="border-radius:10px;background-color:#0284C7;">
                <a href="{{ $ticket['app_url'] ?? 'https://socialtravelbooking.id.vn' }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Xem chuyến đi trên ứng dụng
                </a>
            </td>
        </tr>
    </table>
@endsection
