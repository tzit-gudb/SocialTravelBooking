<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ProviderWeeklyDigestMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $digest
     */
    public function __construct(public readonly array $digest) {}

    public function envelope(): Envelope
    {
        $period = (string) ($this->digest['period_label'] ?? 'tuần qua');

        return new Envelope(
            subject: "[Social Travel Booking] Báo cáo vận hành đối tác ({$period})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.provider-weekly-digest',
            with: ['digest' => $this->digest],
        );
    }
}
