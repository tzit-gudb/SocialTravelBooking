@extends('emails.layouts.base', [
    'emailTitle' => 'Báo cáo hiệu quả tuần qua — ' . ($digest['provider_name'] ?? ''),
    'badgeText' => 'Báo cáo tuần',
    'badgeBg' => '#F0FDFA',
    'badgeColor' => '#0F766E',
    'badgeBorder' => '#CCFBF1',
    'accentColor' => '#0EA5A4',
])

@section('content')
    <h1 style="margin:0 0 6px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        Tổng kết vận hành tuần {{ $digest['period_label'] }}
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $digest['provider_name'] }}</strong>, dưới đây là các chỉ số kinh doanh nổi bật của cơ sở trong 7 ngày vừa qua trên Social Travel Booking.
    </p>

    {{-- KPI Summary Table --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;">
        <tr>
            <td width="50%" style="padding:0 6px 12px 0;">
                <div style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;color:#64748B;">Đơn đặt mới</p>
                    <p style="margin:0;font-size:20px;font-weight:700;color:#0F172A;">{{ $digest['bookings_count'] }}</p>
                </div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;">
                <div style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;color:#64748B;">Doanh thu tuần qua</p>
                    <p style="margin:0;font-size:20px;font-weight:700;color:#047857;">{{ $digest['weekly_revenue_formatted'] }}</p>
                </div>
            </td>
        </tr>
        <tr>
            <td width="50%" style="padding:0 6px 0 0;">
                <div style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;color:#64748B;">Đánh giá trung bình</p>
                    <p style="margin:0;font-size:20px;font-weight:700;color:#0F172A;">{{ $digest['rating_avg'] }} / 5 ({{ $digest['new_reviews_count'] }} mới)</p>
                </div>
            </td>
            <td width="50%" style="padding:0 0 0 6px;">
                <div style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;color:#64748B;">Số dư ví khả dụng</p>
                    <p style="margin:0;font-size:20px;font-weight:700;color:#0F766E;">{{ $digest['wallet_balance_formatted'] }}</p>
                </div>
            </td>
        </tr>
    </table>

    <p style="margin:0 0 20px 0;font-size:13px;color:#64748B;">
        Đơn hoàn thành tuần qua: <strong style="color:#0F172A;">{{ $digest['completed_count'] }}</strong> · Tiền tạm giữ Escrow hiện tại: <strong style="color:#0F172A;">{{ $digest['wallet_locked_formatted'] }}</strong>.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
            <td style="border-radius:10px;background-color:#0EA5A4;">
                <a href="{{ $digest['dashboard_url'] }}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:13.5px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Xem báo cáo chi tiết
                </a>
            </td>
        </tr>
    </table>
@endsection
