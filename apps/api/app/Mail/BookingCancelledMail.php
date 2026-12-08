<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class BookingCancelledMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $info
     */
    public function __construct(public readonly array $info) {}

    public function envelope(): Envelope
    {
        $code = (string) ($this->info['booking_code'] ?? '');

        return new Envelope(
            subject: "[Social Travel Booking] Thông báo hủy đơn {$code}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.booking-cancelled',
            with: ['info' => $this->info],
        );
    }
}
