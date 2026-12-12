@extends('emails.layouts.base', [
    'audience' => 'provider',
    'emailTitle' => 'Báo cáo hiệu quả tuần qua — ' . ($digest['provider_name'] ?? ''),
    'badgeText' => 'Báo cáo tuần',
    'badgeBg' => '#F0F9FF',
    'badgeColor' => '#0369A1',
    'badgeBorder' => '#BAE6FD',
    'accentColor' => '#0284C7',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        Tổng kết vận hành tuần {{ $digest['period_label'] }}
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $digest['provider_name'] }}</strong>, dưới đây là bức tranh kinh doanh nổi bật của cơ sở trong 7 ngày vừa qua trên <strong style="color:#0F172A;">Social Travel Booking</strong>.
    </p>

    {{-- 2x2 KPI Grid --}}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;">
        <tr>
            <td width="50%" style="padding:0 6px 12px 0;">
                <div style="padding:16px 18px;background-color:#F0F9FF;border:1px solid #BAE6FD;border-radius:12px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;font-weight:600;color:#0369A1;">Đơn đặt mới</p>
                    <p style="margin:0;font-size:22px;font-weight:800;color:#0F172A;">{{ $digest['bookings_count'] }}</p>
                </div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;">
                <div style="padding:16px 18px;background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;font-weight:600;color:#047857;">Doanh thu tuần qua</p>
                    <p style="margin:0;font-size:22px;font-weight:800;color:#047857;">{{ $digest['weekly_revenue_formatted'] }}</p>
                </div>
            </td>
        </tr>
        <tr>
            <td width="50%" style="padding:0 6px 0 0;">
                <div style="padding:16px 18px;background-color:#FFF7ED;border:1px solid #FED7AA;border-radius:12px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;font-weight:600;color:#C2410C;">Đánh giá trung bình</p>
                    <p style="margin:0;font-size:20px;font-weight:800;color:#0F172A;">{{ $digest['rating_avg'] }} / 5 <span style="font-size:12px;font-weight:600;color:#C2410C;">({{ $digest['new_reviews_count'] }} mới)</span></p>
                </div>
            </td>
            <td width="50%" style="padding:0 0 0 6px;">
                <div style="padding:16px 18px;background-color:#F0FDFA;border:1px solid #99F6E4;border-radius:12px;">
                    <p style="margin:0 0 4px 0;font-size:11.5px;font-weight:600;color:#0F766E;">Số dư ví khả dụng</p>
                    <p style="margin:0;font-size:20px;font-weight:800;color:#0F766E;">{{ $digest['wallet_balance_formatted'] }}</p>
                </div>
            </td>
        </tr>
    </table>

    <div style="padding:12px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;color:#475569;margin-bottom:24px;">
        Đơn hoàn thành tuần qua: <strong style="color:#0F172A;">{{ $digest['completed_count'] }}</strong>
        <span style="color:#CBD5E1;padding:0 8px;">|</span>
        Tiền tạm giữ Escrow: <strong style="color:#0F172A;">{{ $digest['wallet_locked_formatted'] }}</strong>
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
            <td style="border-radius:10px;background-color:#0284C7;">
                <a href="{{ $digest['dashboard_url'] }}" target="_blank" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Mở Bảng điều hành Đối tác
                </a>
            </td>
        </tr>
    </table>
@endsection
