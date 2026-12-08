@extends('emails.layouts.base', [
    'emailTitle' => 'Chia sẻ cảm nhận chuyến đi của bạn',
    'badgeText' => 'Mời đánh giá',
    'badgeBg' => '#FFFBEB',
    'badgeColor' => '#B45309',
    'badgeBorder' => '#FDE68A',
    'accentColor' => '#D97706',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        Trải nghiệm tại {{ $prompt['service_name'] }} thế nào?
    </h1>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $prompt['contact_name'] }}</strong>, cảm ơn bạn đã hoàn thành chuyến đi cùng <strong>{{ $prompt['provider_name'] }}</strong> (mã đơn <strong style="font-family:monospace;">{{ $prompt['booking_code'] }}</strong>).
    </p>
    <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#475569;">
        Chỉ mất chưa đầy 1 phút để chấm điểm và chia sẻ nhận xét của bạn — đánh giá thực tế từ bạn giúp cộng đồng du lịch lựa chọn tốt hơn và giúp nhà cung cấp nâng cao chất lượng dịch vụ.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 20px auto;">
        <tr>
            <td align="center" style="border-radius:10px;background-color:#0EA5A4;">
                <a href="{{ $prompt['review_url'] }}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Viết đánh giá ngay
                </a>
            </td>
        </tr>
    </table>

    <p style="margin:0;font-size:12.5px;color:#64748B;text-align:center;">
        Mở mục <strong>Chuyến đi của tôi</strong> trên ứng dụng Social Travel Booking để gửi đánh giá kèm ảnh trải nghiệm.
    </p>
@endsection
