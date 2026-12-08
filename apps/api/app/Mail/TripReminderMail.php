<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class TripReminderMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $reminder
     */
    public function __construct(public readonly array $reminder) {}

    public function envelope(): Envelope
    {
        $serviceName = (string) ($this->reminder['service_name'] ?? 'Chuyến đi của bạn');
        $code = (string) ($this->reminder['booking_code'] ?? '');

        return new Envelope(
            subject: "[Social Travel Booking] Nhắc lịch sắp khởi hành: {$serviceName} ({$code})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.trip-reminder',
            with: ['reminder' => $this->reminder],
        );
    }
}
