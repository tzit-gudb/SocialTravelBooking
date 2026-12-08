<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ProviderOperationalMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $notice
     */
    public function __construct(public readonly array $notice) {}

    public function envelope(): Envelope
    {
        $subject = (string) ($this->notice['subject'] ?? '[Social Travel Booking] Thông báo vận hành đối tác');

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.provider-operational',
            with: ['notice' => $this->notice],
        );
    }
}
