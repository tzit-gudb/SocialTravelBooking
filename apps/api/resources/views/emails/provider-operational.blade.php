@extends('emails.layouts.base', [
    'emailTitle' => $notice['subject'] ?? 'Thông báo vận hành Đối tác',
    'badgeText' => $notice['badge_text'] ?? 'Vận hành Đối tác',
    'badgeBg' => $notice['badge_bg'] ?? '#F0FDFA',
    'badgeColor' => $notice['badge_color'] ?? '#0F766E',
    'badgeBorder' => $notice['badge_border'] ?? '#CCFBF1',
    'accentColor' => $notice['accent_color'] ?? '#0EA5A4',
])

@section('content')
    <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#0F172A;line-height:1.3;">
        {{ $notice['headline'] }}
    </h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $notice['provider_name'] }}</strong>, {{ $notice['intro'] }}
    </p>

    @if(!empty($notice['details']))
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin-bottom:22px;font-size:13.5px;">
            @foreach($notice['details'] as $label => $value)
                <tr>
                    <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#64748B;width:42%;">{{ $label }}</td>
                    <td style="padding:9px 0;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:600;text-align:right;">{{ $value }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    @if(!empty($notice['note']))
        <div style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;line-height:1.6;color:#334155;margin-bottom:22px;">
            {{ $notice['note'] }}
        </div>
    @endif

    @if(!empty($notice['action_url']))
        <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
                <td style="border-radius:10px;background-color:#0EA5A4;">
                    <a href="{{ $notice['action_url'] }}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:13.5px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                        {{ $notice['action_label'] ?? 'Mở cổng Đối tác' }}
                    </a>
                </td>
            </tr>
        </table>
    @endif
@endsection
