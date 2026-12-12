@extends('emails.layouts.base', [
    'audience' => 'provider',
    'emailTitle' => $notice['subject'] ?? 'Thông báo vận hành Đối tác',
    'badgeText' => $notice['badge_text'] ?? 'Vận hành Đối tác',
    'badgeBg' => $notice['badge_bg'] ?? '#F0F9FF',
    'badgeColor' => $notice['badge_color'] ?? '#0369A1',
    'badgeBorder' => $notice['badge_border'] ?? '#BAE6FD',
    'accentColor' => $notice['accent_color'] ?? '#0284C7',
])

@section('content')
    <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#0F172A;line-height:1.3;letter-spacing:-0.02em;">
        {{ $notice['headline'] }}
    </h1>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
        Xin chào <strong style="color:#0F172A;">{{ $notice['provider_name'] }}</strong>, {{ $notice['intro'] }}
    </p>

    @if(!empty($notice['details']))
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:22px;">
            <tr>
                <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13.5px;">
                        @foreach($notice['details'] as $label => $value)
                            <tr>
                                <td style="padding:8px 0;{{ $loop->last ? '' : 'border-bottom:1px solid #E2E8F0;' }}color:#64748B;width:42%;">{{ $label }}</td>
                                <td style="padding:8px 0;{{ $loop->last ? '' : 'border-bottom:1px solid #E2E8F0;' }}color:#0F172A;font-weight:700;text-align:right;">{{ $value }}</td>
                            </tr>
                        @endforeach
                    </table>
                </td>
            </tr>
        </table>
    @endif

    @if(!empty($notice['note']))
        <div style="padding:14px 18px;background-color:#FFF7ED;border:1px solid #FED7AA;border-radius:12px;font-size:13px;line-height:1.65;color:#9A3412;margin-bottom:22px;">
            {{ $notice['note'] }}
        </div>
    @endif

    @if(!empty($notice['action_url']))
        <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
                <td style="border-radius:10px;background-color:#0284C7;">
                    <a href="{{ $notice['action_url'] }}" target="_blank" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                        {{ $notice['action_label'] ?? 'Mở cổng Đối tác' }}
                    </a>
                </td>
            </tr>
        </table>
    @endif
@endsection
