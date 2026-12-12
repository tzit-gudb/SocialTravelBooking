<?php

namespace App\Services;

use App\Mail\BookingCancelledMail;
use App\Mail\BookingConfirmedTicketMail;
use App\Mail\PostTripReviewPromptMail;
use App\Mail\ProviderOperationalMail;
use App\Mail\ProviderWeeklyDigestMail;
use App\Mail\TripReminderMail;
use App\Models\Booking;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\WithdrawalRequest;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class TransactionalMailService
{
    public function sendBookingConfirmedTicket(Booking $booking): void
    {
        $booking->loadMissing([
            'user:id,email',
            'service:id,name,type,address',
            'service.policies:id,name,description,rule_key,rule_config',
            'provider:id,user_id,business_name,phone,address',
            'provider.user:id,email',
            'roomType:id,name',
        ]);

        $touristEmail = $this->resolveBookingRecipientEmail($booking);
        if ($touristEmail) {
            $policySummary = $this->buildPolicySummary($booking);
            $ticket = [
                'booking_code' => $booking->booking_code,
                'contact_name' => $booking->contact_name ?: 'Quý khách',
                'service_name' => $booking->service?->name ?? 'Dịch vụ du lịch',
                'room_type_name' => $booking->roomType?->name,
                'provider_name' => $booking->provider?->business_name ?? 'Đối tác Social Travel Booking',
                'address' => $booking->service?->address ?: $booking->provider?->address,
                'schedule_label' => $this->formatScheduleLabel($booking),
                'quantity' => (int) ($booking->quantity ?? 1),
                'total_amount_formatted' => $this->formatVnd((float) $booking->total_amount),
                'deposit_amount_formatted' => $this->formatVnd((float) $booking->deposit_amount),
                'remaining_amount_formatted' => $this->formatVnd((float) $booking->remaining_amount),
                'cancellation_policy' => $policySummary,
                'qr_png_base64' => $this->buildCheckinQrPngBase64($booking),
                'app_url' => $this->touristAppUrl(),
            ];

            $this->queueSafely($touristEmail, new BookingConfirmedTicketMail($ticket), 'BookingConfirmedTicketMail');
        }

        // Notify provider about the newly confirmed booking
        $providerEmail = $this->resolveValidEmail($booking->provider?->user?->email);
        if ($providerEmail) {
            $notice = [
                'subject' => "[Social Travel Booking] Đơn đặt chỗ mới {$booking->booking_code}",
                'badge_text' => 'Đơn mới xác nhận',
                'badge_bg' => '#ECFDF5',
                'badge_color' => '#047857',
                'badge_border' => '#A7F3D0',
                'accent_color' => '#059669',
                'headline' => 'Bạn có một đơn đặt chỗ mới đã xác nhận',
                'provider_name' => $booking->provider?->business_name ?? 'Đối tác',
                'intro' => "khách hàng {$booking->contact_name} vừa hoàn tất đặt dịch vụ tại cơ sở của bạn.",
                'details' => [
                    'Mã đơn' => $booking->booking_code,
                    'Dịch vụ' => $booking->service?->name ?? 'Dịch vụ du lịch',
                    'Thời gian' => $this->formatScheduleLabel($booking),
                    'Khách hàng' => trim(($booking->contact_name ?: 'Khách').($booking->contact_phone ? " ({$booking->contact_phone})" : '')),
                    'Tổng đơn' => $this->formatVnd((float) $booking->total_amount),
                    'Tiền cọc Escrow' => $this->formatVnd((float) $booking->deposit_amount),
                ],
                'action_label' => 'Quản lý đơn đặt chỗ',
                'action_url' => $this->portalUrl('/provider/bookings'),
            ];

            $this->queueSafely($providerEmail, new ProviderOperationalMail($notice), 'ProviderOperationalMail:new_booking');
        }
    }

    public function sendBookingCancelled(Booking $booking, string $cancelType = 'user_cancelled'): void
    {
        $booking->loadMissing([
            'user:id,email',
            'service:id,name',
        ]);

        $touristEmail = $this->resolveBookingRecipientEmail($booking);
        if (! $touristEmail) {
            return;
        }

        $badgeLabel = match ($cancelType) {
            'expired' => 'Hết hạn giữ chỗ',
            'no_show' => 'Không đến nhận dịch vụ',
            default => 'Đã hủy đơn',
        };

        $headline = match ($cancelType) {
            'expired' => 'Đơn đặt chỗ đã tự động hủy do quá hạn thanh toán',
            'no_show' => 'Đơn đặt chỗ được đánh dấu Không đến (No-Show)',
            default => 'Xác nhận hủy đơn đặt chỗ',
        };

        $refundNote = match ($cancelType) {
            'expired' => 'Chưa phát sinh thanh toán cọc. Slot đã được giải phóng.',
            'no_show' => (float) $booking->deposit_amount > 0
                ? 'Khoản cọc '.$this->formatVnd((float) $booking->deposit_amount).' được áp dụng theo chính sách No-Show.'
                : 'Không phát sinh khoản cọc trực tuyến.',
            default => (float) $booking->deposit_amount > 0
                ? 'Khoản cọc '.$this->formatVnd((float) $booking->deposit_amount).' được xử lý theo chính sách hủy của dịch vụ.'
                : 'Không phát sinh khoản cọc trực tuyến.',
        };

        $info = [
            'booking_code' => $booking->booking_code,
            'contact_name' => $booking->contact_name ?: 'Quý khách',
            'service_name' => $booking->service?->name ?? 'Dịch vụ du lịch',
            'schedule_label' => $this->formatScheduleLabel($booking),
            'cancel_reason' => $booking->cancel_reason ?: 'Đơn đặt chỗ đã được hủy',
            'badge_label' => $badgeLabel,
            'headline' => $headline,
            'refund_note' => $refundNote,
            'app_url' => $this->touristAppUrl(),
        ];

        $this->queueSafely($touristEmail, new BookingCancelledMail($info), "BookingCancelledMail:{$cancelType}");
    }

    public function sendTripReminder(Booking $booking): bool
    {
        $booking->loadMissing([
            'user:id,email',
            'service:id,name,type,address',
            'service.policies:id,name,rule_key,rule_config',
            'provider:id,business_name,phone,address',
        ]);

        $touristEmail = $this->resolveBookingRecipientEmail($booking);
        if (! $touristEmail) {
            return false;
        }

        $checkinTime = null;
        if ($booking->service) {
            $rules = app(BookingService::class)->extractPolicyRules($booking->service);
            $checkinTime = $rules['checkin_time'] ?? null;
        }

        $reminder = [
            'booking_code' => $booking->booking_code,
            'contact_name' => $booking->contact_name ?: 'Quý khách',
            'service_name' => $booking->service?->name ?? 'Dịch vụ du lịch',
            'provider_name' => $booking->provider?->business_name ?? 'Đối tác Social Travel Booking',
            'provider_phone' => $booking->provider?->phone,
            'address' => $booking->service?->address ?: $booking->provider?->address,
            'schedule_label' => $this->formatScheduleLabel($booking),
            'checkin_time' => $checkinTime,
            'qr_png_base64' => $this->buildCheckinQrPngBase64($booking),
            'app_url' => $this->touristAppUrl(),
        ];

        return $this->queueSafely($touristEmail, new TripReminderMail($reminder), 'TripReminderMail');
    }

    public function sendPostTripReviewPrompt(Booking $booking): bool
    {
        $booking->loadMissing([
            'user:id,email',
            'service:id,name',
            'provider:id,business_name',
        ]);

        $touristEmail = $this->resolveBookingRecipientEmail($booking);
        if (! $touristEmail) {
            return false;
        }

        $prompt = [
            'booking_code' => $booking->booking_code,
            'contact_name' => $booking->contact_name ?: 'Quý khách',
            'service_name' => $booking->service?->name ?? 'dịch vụ của chúng tôi',
            'provider_name' => $booking->provider?->business_name ?? 'Đối tác Social Travel Booking',
            'review_url' => $this->touristAppUrl(),
        ];

        return $this->queueSafely($touristEmail, new PostTripReviewPromptMail($prompt), 'PostTripReviewPromptMail');
    }

    public function sendProviderKycResult(ProviderProfile $profile, bool $approved, ?string $reason = null): void
    {
        $profile->loadMissing('user:id,email');
        $providerEmail = $this->resolveValidEmail($profile->user?->email);
        if (! $providerEmail) {
            return;
        }

        $notice = [
            'subject' => $approved
                ? '[Social Travel Booking] Hồ sơ đối tác của bạn đã được phê duyệt'
                : '[Social Travel Booking] Hồ sơ đối tác cần bổ sung thông tin',
            'badge_text' => $approved ? 'KYC đã duyệt' : 'Cần bổ sung KYC',
            'badge_bg' => $approved ? '#ECFDF5' : '#FEF2F2',
            'badge_color' => $approved ? '#047857' : '#B91C1C',
            'badge_border' => $approved ? '#A7F3D0' : '#FECACA',
            'accent_color' => $approved ? '#059669' : '#DC2626',
            'headline' => $approved
                ? 'Chúc mừng! Tài khoản đối tác đã sẵn sàng mở bán'
                : 'Hồ sơ pháp lý đối tác chưa đạt yêu cầu',
            'provider_name' => $profile->business_name ?: 'Đối tác',
            'intro' => $approved
                ? 'Ban quản trị đã phê duyệt hồ sơ pháp lý của cơ sở bạn. Bạn có thể đăng nhập cổng đối tác để tạo dịch vụ và nhận đặt chỗ ngay hôm nay.'
                : 'Ban quản trị đã kiểm tra hồ sơ pháp lý của bạn nhưng cần bổ sung/chỉnh sửa một số thông tin trước khi kích hoạt.',
            'details' => [
                'Tên cơ sở' => $profile->business_name,
                'Người đại diện' => $profile->representative_name ?: '—',
                'Trạng thái' => $approved ? 'Đã phê duyệt' : 'Từ chối — Cần bổ sung',
            ],
            'note' => ! $approved && $reason ? "Lý do từ Ban quản trị: {$reason}" : null,
            'action_label' => $approved ? 'Mở bảng điều khiển Đối tác' : 'Cập nhật lại hồ sơ KYC',
            'action_url' => $this->portalUrl($approved ? '/provider/dashboard' : '/provider/onboarding'),
        ];

        $this->queueSafely($providerEmail, new ProviderOperationalMail($notice), 'ProviderOperationalMail:kyc');
    }

    public function sendProviderServiceModerationResult(Service $service, bool $approved, ?string $reason = null): void
    {
        $service->loadMissing('provider.user:id,email');
        $providerEmail = $this->resolveValidEmail($service->provider?->user?->email);
        if (! $providerEmail) {
            return;
        }

        $notice = [
            'subject' => $approved
                ? "[Social Travel Booking] Dịch vụ \"{$service->name}\" đã được duyệt mở bán"
                : "[Social Travel Booking] Dịch vụ \"{$service->name}\" chưa được duyệt",
            'badge_text' => $approved ? 'Đã mở bán' : 'Bị từ chối',
            'badge_bg' => $approved ? '#ECFDF5' : '#FEF2F2',
            'badge_color' => $approved ? '#047857' : '#B91C1C',
            'badge_border' => $approved ? '#A7F3D0' : '#FECACA',
            'accent_color' => $approved ? '#059669' : '#DC2626',
            'headline' => $approved
                ? 'Dịch vụ của bạn đã hiển thị công khai'
                : 'Dịch vụ cần chỉnh sửa theo góp ý kiểm duyệt',
            'provider_name' => $service->provider?->business_name ?? 'Đối tác',
            'intro' => $approved
                ? "dịch vụ \"{$service->name}\" đã vượt qua kiểm duyệt và sẵn sàng đón khách đặt chỗ."
                : "dịch vụ \"{$service->name}\" chưa thể mở bán công khai. Vui lòng xem lý do bên dưới để cập nhật lại.",
            'details' => [
                'Tên dịch vụ' => $service->name,
                'Loại dịch vụ' => strtoupper((string) $service->type),
                'Trạng thái' => $approved ? 'Đang mở bán' : 'Từ chối',
            ],
            'note' => ! $approved && $reason ? "Lý do từ chối: {$reason}" : null,
            'action_label' => 'Quản lý dịch vụ',
            'action_url' => $this->portalUrl('/provider/services'),
        ];

        $this->queueSafely($providerEmail, new ProviderOperationalMail($notice), 'ProviderOperationalMail:service');
    }

    public function sendProviderWithdrawalPaid(WithdrawalRequest $withdrawal): void
    {
        $withdrawal->loadMissing('provider.user:id,email');
        $providerEmail = $this->resolveValidEmail($withdrawal->provider?->user?->email);
        if (! $providerEmail) {
            return;
        }

        $notice = [
            'subject' => "[Social Travel Booking] Đã chuyển khoản yêu cầu rút tiền {$withdrawal->request_code}",
            'badge_text' => 'Đã chi trả',
            'badge_bg' => '#ECFDF5',
            'badge_color' => '#047857',
            'badge_border' => '#A7F3D0',
            'accent_color' => '#059669',
            'headline' => 'Yêu cầu rút tiền đã được chuyển khoản',
            'provider_name' => $withdrawal->provider?->business_name ?? 'Đối tác',
            'intro' => "hệ thống đã thực hiện chuyển khoản cho yêu cầu rút tiền {$withdrawal->request_code}. Vui lòng kiểm tra tài khoản ngân hàng và xác nhận đã nhận tiền trên cổng đối tác.",
            'details' => [
                'Mã yêu cầu' => $withdrawal->request_code,
                'Số tiền chi trả' => $this->formatVnd((float) $withdrawal->amount),
                'Ngân hàng nhận' => trim(($withdrawal->bank_name ?: '').($withdrawal->account_number ? " · {$withdrawal->account_number}" : '')),
                'Mã tham chiếu' => $withdrawal->payout_reference ?: 'Đang cập nhật',
            ],
            'action_label' => 'Kiểm tra Ví & Xác nhận',
            'action_url' => $this->portalUrl('/provider/wallet'),
        ];

        $this->queueSafely($providerEmail, new ProviderOperationalMail($notice), 'ProviderOperationalMail:withdrawal_paid');
    }

    /**
     * @param  array<string, mixed>  $digest
     */
    public function sendProviderWeeklyDigest(ProviderProfile $provider, array $digest): bool
    {
        $provider->loadMissing('user:id,email');
        $providerEmail = $this->resolveValidEmail($provider->user?->email);
        if (! $providerEmail) {
            return false;
        }

        return $this->queueSafely($providerEmail, new ProviderWeeklyDigestMail($digest), 'ProviderWeeklyDigestMail');
    }

    public function formatVnd(float $amount): string
    {
        return number_format(round($amount), 0, ',', '.').' đ';
    }

    public function portalUrl(string $path = ''): string
    {
        $base = rtrim((string) config('app.frontend_url', 'https://portal.socialtravelbooking.id.vn'), '/');
        if ($base === '' || str_contains($base, 'localhost') || str_contains($base, '127.0.0.1')) {
            $base = 'https://portal.socialtravelbooking.id.vn';
        }
        $cleanPath = ltrim($path, '/');

        return $cleanPath !== '' ? $base.'/'.$cleanPath : $base;
    }

    public function touristAppUrl(string $path = ''): string
    {
        $base = rtrim((string) config('app.mobile_app_url', 'https://socialtravelbooking.id.vn'), '/');
        if ($base === '' || str_contains($base, 'localhost') || str_contains($base, '127.0.0.1')) {
            $base = 'https://socialtravelbooking.id.vn';
        }
        $cleanPath = ltrim($path, '/');

        return $cleanPath !== '' ? $base.'/'.$cleanPath : $base;
    }

    private function resolveBookingRecipientEmail(Booking $booking): ?string
    {
        return $this->resolveValidEmail($booking->contact_email ?: $booking->user?->email);
    }

    private function resolveValidEmail(?string $email): ?string
    {
        $trimmed = trim((string) $email);
        if ($trimmed === '' || ! filter_var($trimmed, FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        return $trimmed;
    }

    private function formatScheduleLabel(Booking $booking): string
    {
        $start = $booking->start_date?->format('d/m/Y');
        $end = $booking->end_date?->format('d/m/Y');

        if ($start && $end && $start !== $end) {
            return "{$start} → {$end}";
        }

        return $start ?: 'Đang cập nhật';
    }

    private function buildPolicySummary(Booking $booking): ?string
    {
        if (! $booking->service) {
            return null;
        }

        $rules = app(BookingService::class)->extractPolicyRules($booking->service);
        $parts = [];

        if (! empty($rules['checkin_time'])) {
            $parts[] = "Nhận dịch vụ từ {$rules['checkin_time']}";
        }
        if (! empty($rules['checkout_time'])) {
            $parts[] = "Trả trước {$rules['checkout_time']}";
        }
        if (! empty($rules['cancellation']['label'])) {
            $parts[] = (string) $rules['cancellation']['label'];
        }

        return ! empty($parts) ? implode(' · ', $parts) : null;
    }

    private function buildCheckinQrPngBase64(Booking $booking): ?string
    {
        if (! $booking->booking_code && ! $booking->qr_checkin_token) {
            return null;
        }

        $payload = json_encode([
            'code' => $booking->booking_code,
            'token' => $booking->qr_checkin_token,
        ], JSON_UNESCAPED_SLASHES);

        if (! $payload) {
            return null;
        }

        return app(QrCodeImageService::class)->generatePngBase64($payload);
    }

    private function queueSafely(string $recipient, object $mailable, string $label): bool
    {
        try {
            Mail::to($recipient)->queue($mailable);

            return true;
        } catch (\Throwable $e) {
            Log::warning("Không thể đưa email {$label} vào hàng đợi cho {$recipient}: ".$e->getMessage());

            return false;
        }
    }
}
