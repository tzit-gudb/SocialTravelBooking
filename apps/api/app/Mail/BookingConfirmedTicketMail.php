<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class BookingConfirmedTicketMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $ticket
     */
    public function __construct(public readonly array $ticket) {}

    public function envelope(): Envelope
    {
        $code = (string) ($this->ticket['booking_code'] ?? '');

        return new Envelope(
            subject: "[Social Travel Booking] Vé điện tử xác nhận đặt chỗ {$code}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.booking-confirmed-ticket',
            with: ['ticket' => $this->ticket],
        );
    }
}
