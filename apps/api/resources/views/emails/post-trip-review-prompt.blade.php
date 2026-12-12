@extends('emails.layouts.base', [
    'audience' => 'tourist',
    'emailTitle' => 'Chia sẻ cảm nhận chuyến đi của bạn',
    'badgeText' => 'Mời đánh giá',
    'badgeBg' => '#FFF7ED',
    'badgeColor' => '#C2410C',
    'badgeBorder' => '#FED7AA',
    'accentColor' => '#F97316',
])

@section('content')
    <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        Trải nghiệm tại {{ $prompt['service_name'] }} thế nào?
    </h1>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $prompt['contact_name'] }}</strong>, cảm ơn bạn đã hoàn thành chuyến đi cùng <strong style="color:#0F172A;">{{ $prompt['provider_name'] }}</strong> (mã đơn <strong style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#0F172A;">{{ $prompt['booking_code'] }}</strong>).
    </p>

    <div style="padding:18px 20px;background-color:#FFF7ED;border:1px solid #FED7AA;border-radius:14px;margin-bottom:24px;">
        <p style="margin:0 0 6px 0;font-size:13.5px;font-weight:700;color:#9A3412;">
            Nhận xét của bạn có ý nghĩa rất lớn với cộng đồng!
        </p>
        <p style="margin:0;font-size:13px;line-height:1.65;color:#7C2D12;">
            Chỉ mất chưa đầy 1 phút để chia sẻ cảm nhận thực tế (phòng ốc, phục vụ, vị trí, giá cả...). Hệ thống AI sẽ giúp tổng hợp đánh giá minh bạch để hỗ trợ hàng nghìn du khách khác lựa chọn dễ dàng hơn.
        </p>
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 20px auto;">
        <tr>
            <td align="center" style="border-radius:10px;background-color:#F97316;">
                <a href="{{ $prompt['review_url'] ?? 'https://socialtravelbooking.id.vn' }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                    Mở ứng dụng &amp; Viết đánh giá ngay
                </a>
            </td>
        </tr>
    </table>

    <p style="margin:0;font-size:12.5px;color:#64748B;text-align:center;line-height:1.6;">
        Truy cập mục <strong style="color:#334155;">Chuyến đi của tôi</strong> trên ứng dụng Social Travel Booking để gửi đánh giá kèm ảnh trải nghiệm thực tế.
    </p>
@endsection
