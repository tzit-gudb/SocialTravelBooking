<?php

namespace App\Http\Requests\Tourist;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreReviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'cleanliness_rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'service_rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'location_rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'value_rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'content' => ['nullable', 'string', 'max:2000'],
            'aspect_comments' => ['nullable', 'array'],
            'aspect_comments.*' => ['nullable', 'string', 'max:600'],
            'pros' => ['nullable', 'string', 'max:1000'],
            'cons' => ['nullable', 'string', 'max:1000'],
            'is_recommended' => ['nullable', 'boolean'],
            'images' => ['nullable', 'array', 'max:5'],
            'images.*' => ['string', 'max:500'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $allowedOptionalKeys = (array) config('ai.optional_aspects', []);
            $aspectComments = $this->input('aspect_comments', []);

            if (is_array($aspectComments)) {
                foreach (array_keys($aspectComments) as $key) {
                    if (! in_array(strtoupper((string) $key), $allowedOptionalKeys, true)) {
                        $validator->errors()->add(
                            "aspect_comments.{$key}",
                            "Khía cạnh đánh giá '{$key}' không hợp lệ."
                        );
                    }
                }
            }

            // Require meaningful text when manual rating is not supplied (new AI-first review flow)
            $hasManualRating = $this->filled('rating');
            if (! $hasManualRating) {
                $parts = [];
                $mainContent = trim((string) $this->input('content', ''));
                if ($mainContent !== '') {
                    $parts[] = $mainContent;
                }
                if (is_array($aspectComments)) {
                    foreach ($aspectComments as $val) {
                        $trimmed = trim((string) $val);
                        if ($trimmed !== '') {
                            $parts[] = $trimmed;
                        }
                    }
                }

                $combined = trim(implode(' ', $parts));
                if (mb_strlen($combined) < 10) {
                    $validator->errors()->add(
                        'content',
                        'Vui lòng chia sẻ trải nghiệm tối thiểu 10 ký tự để gửi đánh giá.'
                    );
                }
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'rating.integer' => 'Điểm đánh giá phải là số nguyên từ 1 đến 5.',
            'rating.min' => 'Điểm đánh giá tối thiểu là 1 sao.',
            'rating.max' => 'Điểm đánh giá tối đa là 5 sao.',
            'content.max' => 'Nội dung nhận xét không được vượt quá 2000 ký tự.',
            'aspect_comments.*.max' => 'Nhận xét cho từng khía cạnh không được vượt quá 600 ký tự.',
            'pros.max' => 'Mục điểm hài lòng không được vượt quá 1000 ký tự.',
            'cons.max' => 'Mục điểm cần cải thiện không được vượt quá 1000 ký tự.',
            'images.max' => 'Chỉ được đính kèm tối đa 5 hình ảnh.',
        ];
    }
}
