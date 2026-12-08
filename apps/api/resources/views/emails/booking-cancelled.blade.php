@extends('emails.layouts.base', [
    'emailTitle' => 'Thông báo hủy đơn đặt chỗ ' . ($info['booking_code'] ?? ''),
    'badgeText' => $info['badge_label'] ?? 'Đã hủy đơn',
    'badgeBg' => '#FEF2F2',
    'badgeColor' => '#B91C1C',
    'badgeBorder' => '#FECACA',
    'accentColor' => '#DC2626',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        {{ $info['headline'] ?? 'Đơn đặt chỗ đã được hủy' }}
    </h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $info['contact_name'] }}</strong>, đơn đặt chỗ <strong style="font-family:monospace;color:#0F172A;">{{ $info['booking_code'] }}</strong> của bạn đã được cập nhật trạng thái hủy trên hệ thống.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin-bottom:20px;font-size:13.5px;">
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;width:40%;">Mã đơn</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-family:monospace;font-weight:700;text-align:right;">{{ $info['booking_code'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Dịch vụ</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $info['service_name'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Lịch trình dự kiến</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;text-align:right;">{{ $info['schedule_label'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;">Lý do</td>
            <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#B91C1C;font-weight:600;text-align:right;">{{ $info['cancel_reason'] }}</td>
        </tr>
        <tr>
            <td style="padding:9px 0;color:#64748B;">Tiền cọc / Hoàn tiền</td>
            <td style="padding:9px 0;color:#0F172A;text-align:right;">{{ $info['refund_note'] }}</td>
        </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
        Nếu bạn vẫn muốn trải nghiệm dịch vụ này, bạn có thể mở ứng dụng <strong>Social Travel Booking</strong> để đặt lại lịch trống phù hợp bất cứ lúc nào.
    </p>
@endsection
