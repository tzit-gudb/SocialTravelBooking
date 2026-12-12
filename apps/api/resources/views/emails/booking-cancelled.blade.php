@extends('emails.layouts.base', [
    'audience' => 'tourist',
    'emailTitle' => 'Thông báo hủy đơn đặt chỗ ' . ($info['booking_code'] ?? ''),
    'badgeText' => $info['badge_label'] ?? 'Đã hủy đơn',
    'badgeBg' => '#FFF1F2',
    'badgeColor' => '#BE123C',
    'badgeBorder' => '#FECDD3',
    'accentColor' => '#E11D48',
])

@section('content')
    <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        {{ $info['headline'] ?? 'Đơn đặt chỗ đã được hủy' }}
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $info['contact_name'] }}</strong>, đơn đặt chỗ <strong style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#0F172A;">{{ $info['booking_code'] }}</strong> của bạn đã được cập nhật trạng thái hủy trên hệ thống.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:22px;">
        <tr>
            <td style="padding:16px 20px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13.5px;">
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;width:40%;">Mã đơn</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-weight:700;text-align:right;">{{ $info['booking_code'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Dịch vụ</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-weight:700;text-align:right;">{{ $info['service_name'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Lịch trình dự kiến</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#334155;font-weight:600;text-align:right;">{{ $info['schedule_label'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Lý do hủy</td>
                        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#BE123C;font-weight:700;text-align:right;">{{ $info['cancel_reason'] }}</td>
                    </tr>
                    <tr>
                        <td style="padding:8px 0 2px 0;color:#64748B;">Tiền cọc / Hoàn tiền</td>
                        <td style="padding:8px 0 2px 0;color:#0F172A;font-weight:600;text-align:right;">{{ $info['refund_note'] }}</td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    <p style="margin:0 0 22px 0;font-size:13.5px;line-height:1.65;color:#64748B;">
        Nếu bạn vẫn muốn trải nghiệm điểm đến này, bạn có thể mở ứng dụng <strong style="color:#0F172A;">Social Travel Booking</strong> để tìm và đặt lại lịch trống phù hợp bất cứ lúc nào.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
        <tr>
            <td align="center" style="border-radius:10px;background-color:#0284C7;">
                <a href="{{ $info['app_url'] ?? 'https://socialtravelbooking.id.vn' }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Khám phá dịch vụ khác
                </a>
            </td>
        </tr>
    </table>
@endsection
