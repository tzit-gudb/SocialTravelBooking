<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PostTripReviewPromptMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $prompt
     */
    public function __construct(public readonly array $prompt) {}

    public function envelope(): Envelope
    {
        $serviceName = (string) ($this->prompt['service_name'] ?? 'dịch vụ');

        return new Envelope(
            subject: "[Social Travel Booking] Bạn đánh giá trải nghiệm tại {$serviceName} thế nào?",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.post-trip-review-prompt',
            with: ['prompt' => $this->prompt],
        );
    }
}
