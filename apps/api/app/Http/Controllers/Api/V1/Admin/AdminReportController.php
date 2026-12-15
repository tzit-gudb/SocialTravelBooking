<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Events\ContentReportUpdated;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ResolveReportRequest;
use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\Post;
use App\Models\Review;
use App\Models\SocialProfile;
use App\Models\User;
use App\Services\ReviewService;
use App\Services\SystemNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminReportController extends Controller
{
    public function __construct(
        private readonly ReviewService $reviewService,
        private readonly SystemNotificationService $systemNotificationService
    ) {}

    /**
     * GET /api/v1/admin/reports
     * Danh sách báo cáo vi phạm cộng đồng (từ AI tự kiểm duyệt và người dùng tố cáo).
     */
    public function index(Request $request): JsonResponse
    {
        $status = (string) $request->query('status', 'pending');
        $type = (string) $request->query('type', 'all');
        $source = (string) $request->query('source', 'all');
        $search = trim((string) $request->query('q', ''));
        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        $query = ContentReport::query()
            ->with([
                'reporter:id,email,role',
                'reporter.touristProfile:id,user_id,name',
                'reporter.providerProfile:id,user_id,business_name',
                'reporter.socialProfile:id,user_id,display_name',
                'resolvedBy:id,email',
                'resolvedBy.socialProfile:id,user_id,display_name',
            ])
            ->latest('created_at');

        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        if (in_array($type, ['post', 'comment', 'review'], true)) {
            $query->where('reportable_type', $type);
        }

        if (in_array($source, ['ai_moderation', 'user'], true)) {
            if ($source === 'user') {
                $query->where(function ($sub) {
                    $sub->where('source', 'user')->orWhereNull('source');
                });
            } else {
                $query->where('source', $source);
            }
        }

        if ($search !== '') {
            $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $search).'%';
            $query->where(function ($sub) use ($like) {
                $sub->where('reason', 'ilike', $like)
                    ->orWhereHas('reporter', function ($u) use ($like) {
                        $u->where('email', 'ilike', $like)
                            ->orWhereHas('touristProfile', fn ($tp) => $tp->where('name', 'ilike', $like))
                            ->orWhereHas('providerProfile', fn ($pp) => $pp->where('business_name', 'ilike', $like));
                    });
            });
        }

        $paginated = $query->paginate($perPage);
        $items = collect($paginated->items())->map(fn (ContentReport $r) => $this->transformReport($r))->values();

        return response()->json([
            'success' => true,
            'counts' => [
                'all' => ContentReport::count(),
                'pending' => ContentReport::where('status', 'pending')->count(),
                'resolved_hidden' => ContentReport::where('status', 'resolved_hidden')->count(),
                'dismissed' => ContentReport::where('status', 'dismissed')->count(),
                'pending_ai' => ContentReport::where('status', 'pending')->where('source', 'ai_moderation')->count(),
                'pending_user' => ContentReport::where('status', 'pending')
                    ->where(fn ($q) => $q->where('source', 'user')->orWhereNull('source'))
                    ->count(),
            ],
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    /**
     * GET /api/v1/admin/reports/{id}
     * Chi tiết báo cáo kèm nội dung bài viết / bình luận / đánh giá bị báo cáo.
     */
    public function show(int $id): JsonResponse
    {
        $report = ContentReport::query()
            ->with([
                'reporter:id,email,role',
                'reporter.touristProfile:id,user_id,name',
                'reporter.providerProfile:id,user_id,business_name',
                'reporter.socialProfile:id,user_id,display_name',
                'resolvedBy:id,email',
                'resolvedBy.socialProfile:id,user_id,display_name',
            ])
            ->find($id);

        if (! $report) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy báo cáo vi phạm.'], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $this->transformReport($report, true),
        ]);
    }

    /**
     * POST /api/v1/admin/reports/{id}/resolve
     * Xử lý báo cáo: Ẩn nội dung (hide), Bỏ qua & khôi phục (dismiss), hoặc Ẩn & Khóa tài khoản (hide_and_ban).
     */
    public function resolve(ResolveReportRequest $request, int $id): JsonResponse
    {
        $report = ContentReport::find($id);
        if (! $report) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy báo cáo vi phạm.'], 404);
        }

        $action = $request->validated('action');
        $note = $request->validated('resolution_note');
        $authorId = null;
        $targetLabel = match ($report->reportable_type) {
            'comment' => 'bình luận',
            'review' => 'đánh giá',
            default => 'bài viết',
        };
        $wasRestored = false;

        if ($action === 'hide' || $action === 'hide_and_ban') {
            $authorId = $this->setTargetVisibility($report, true);

            if ($action === 'hide_and_ban' && $authorId) {
                $author = User::find($authorId);
                if ($author && $author->role !== 'admin') {
                    $author->update(['status' => 'banned']);
                    $author->tokens()->delete();
                }
            }

            $newStatus = 'resolved_hidden';
            $message = $action === 'hide_and_ban'
                ? 'Đã ẩn nội dung vi phạm và khóa tài khoản tác giả thành công.'
                : 'Đã ẩn nội dung vi phạm và hoàn tất xử lý báo cáo.';
            if ($action === 'hide_and_ban' && ! $note) {
                $note = 'Đã ẩn nội dung vi phạm và khóa tài khoản do vi phạm nghiêm trọng tiêu chuẩn cộng đồng.';
            }
        } else {
            [$authorId, $wasRestored] = $this->restoreTargetVisibility($report);
            $newStatus = 'dismissed';
            $message = $wasRestored
                ? 'Đã bỏ qua báo cáo và khôi phục hiển thị nội dung.'
                : 'Đã bỏ qua báo cáo vi phạm.';
        }

        $report->update([
            'status' => $newStatus,
            'resolved_by' => $request->user()->id,
            'resolution_note' => $note,
            'resolved_at' => now(),
        ]);

        // Gửi thông báo hệ thống cho tác giả & người báo cáo
        $this->notifyResolutionParties($report, $action, $authorId, $targetLabel, $wasRestored, $note);

        try {
            ContentReportUpdated::dispatch($report->fresh(), $action);
        } catch (\Throwable) {
            // Không làm gián đoạn phản hồi HTTP nếu Reverb tạm offline
        }

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $this->transformReport($report->fresh([
                'reporter',
                'reporter.touristProfile',
                'reporter.providerProfile',
                'reporter.socialProfile',
                'resolvedBy',
                'resolvedBy.socialProfile',
            ]), true),
        ]);
    }

    private function setTargetVisibility(ContentReport $report, bool $hide): ?int
    {
        if ($report->reportable_type === 'post') {
            $post = Post::withTrashed()->find($report->reportable_id);
            if (! $post) {
                return null;
            }
            if ($hide && ! $post->is_hidden) {
                $post->update(['is_hidden' => true]);
                SocialProfile::where('user_id', $post->user_id)->where('posts_count', '>', 0)->decrement('posts_count');
            }

            return (int) $post->user_id;
        }

        if ($report->reportable_type === 'comment') {
            $comment = Comment::withTrashed()->find($report->reportable_id);
            if (! $comment) {
                return null;
            }
            if ($hide && ! $comment->is_hidden) {
                $comment->update(['is_hidden' => true]);
                if ($comment->post_id) {
                    Post::where('id', $comment->post_id)->where('comments_count', '>', 0)->decrement('comments_count');
                }
            }

            return (int) $comment->user_id;
        }

        if ($report->reportable_type === 'review') {
            $review = Review::with('service')->find($report->reportable_id);
            if (! $review) {
                return null;
            }
            if ($hide && ! $review->is_hidden) {
                $review->update(['is_hidden' => true]);
                if ($review->service) {
                    $this->reviewService->recalculateServiceSummaries($review->service);
                }
            }

            return (int) $review->user_id;
        }

        return null;
    }

    /**
     * @return array{0: ?int, 1: bool}
     */
    private function restoreTargetVisibility(ContentReport $report): array
    {
        if ($report->reportable_type === 'post') {
            $post = Post::withTrashed()->find($report->reportable_id);
            if (! $post) {
                return [null, false];
            }
            $wasHidden = (bool) $post->is_hidden;
            if ($wasHidden) {
                $post->update(['is_hidden' => false]);
                SocialProfile::where('user_id', $post->user_id)->increment('posts_count');
            }

            return [(int) $post->user_id, $wasHidden];
        }

        if ($report->reportable_type === 'comment') {
            $comment = Comment::withTrashed()->find($report->reportable_id);
            if (! $comment) {
                return [null, false];
            }
            $wasHidden = (bool) $comment->is_hidden;
            if ($wasHidden) {
                $comment->update(['is_hidden' => false]);
                if ($comment->post_id) {
                    Post::where('id', $comment->post_id)->increment('comments_count');
                }
            }

            return [(int) $comment->user_id, $wasHidden];
        }

        if ($report->reportable_type === 'review') {
            $review = Review::with('service')->find($report->reportable_id);
            if (! $review) {
                return [null, false];
            }
            $wasHidden = (bool) $review->is_hidden;
            if ($wasHidden) {
                $review->update(['is_hidden' => false]);
                if ($review->service) {
                    $this->reviewService->recalculateServiceSummaries($review->service);
                }
            }

            return [(int) $review->user_id, $wasHidden];
        }

        return [null, false];
    }

    private function notifyResolutionParties(
        ContentReport $report,
        string $action,
        ?int $authorId,
        string $targetLabel,
        bool $wasRestored,
        ?string $note
    ): void {
        if ($authorId && ($action === 'hide' || $action === 'hide_and_ban')) {
            $this->systemNotificationService->notify(
                userId: $authorId,
                category: 'moderation',
                type: 'content_moderated',
                title: ucfirst($targetLabel).' của bạn đã bị ẩn',
                body: $action === 'hide_and_ban'
                    ? "Quản trị viên đã ẩn {$targetLabel} và tạm khóa tài khoản của bạn do vi phạm nghiêm trọng tiêu chuẩn cộng đồng."
                    : ("Quản trị viên đã ẩn {$targetLabel} của bạn do vi phạm tiêu chuẩn cộng đồng.".(filled($note) ? " Ghi chú: {$note}" : '')),
                data: [
                    'report_id' => $report->id,
                    'reportable_type' => $report->reportable_type,
                    'reportable_id' => $report->reportable_id,
                    'action' => $action,
                ]
            );
        } elseif ($authorId && $action === 'dismiss' && $wasRestored) {
            $this->systemNotificationService->notify(
                userId: $authorId,
                category: 'moderation',
                type: 'content_moderated',
                title: ucfirst($targetLabel).' của bạn đã được khôi phục hiển thị',
                body: "Sau khi xem xét lại, quản trị viên đã duyệt và khôi phục hiển thị cho {$targetLabel} của bạn.",
                data: [
                    'report_id' => $report->id,
                    'reportable_type' => $report->reportable_type,
                    'reportable_id' => $report->reportable_id,
                    'action' => 'restored',
                ]
            );
        }

        if ($report->reporter_id) {
            $this->systemNotificationService->notify(
                userId: (int) $report->reporter_id,
                category: 'moderation',
                type: 'report_resolved',
                title: 'Báo cáo vi phạm của bạn đã được xử lý',
                body: $action === 'dismiss'
                    ? "Cảm ơn bạn đã đóng góp! Quản trị viên đã xem xét báo cáo về {$targetLabel} và xác nhận nội dung chưa vi phạm tiêu chuẩn cộng đồng."
                    : "Cảm ơn bạn đã chung tay giữ gìn cộng đồng! Quản trị viên đã xử lý và ẩn {$targetLabel} vi phạm theo báo cáo của bạn.",
                data: [
                    'report_id' => $report->id,
                    'reportable_type' => $report->reportable_type,
                    'reportable_id' => $report->reportable_id,
                    'action' => $action,
                ]
            );
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function transformReport(ContentReport $report, bool $detailed = false): array
    {
        $target = $this->resolveTargetContent($report, $detailed);

        $isAiSource = ($report->source ?? 'user') === 'ai_moderation';

        return [
            'id' => $report->id,
            'reportable_type' => $report->reportable_type,
            'reportable_id' => $report->reportable_id,
            'reason' => $report->reason,
            'status' => $report->status,
            'source' => $report->source ?? 'user',
            'ai_label' => $report->ai_label,
            'ai_toxic_prob' => $report->ai_toxic_prob !== null ? round((float) $report->ai_toxic_prob, 3) : null,
            'resolution_note' => $report->resolution_note,
            'resolved_at' => $report->resolved_at,
            'created_at' => $report->created_at,
            'reporter' => [
                'id' => $report->reporter?->id,
                'name' => $isAiSource && ! $report->reporter
                    ? 'AI Tự động kiểm duyệt'
                    : ($report->reporter?->display_name ?? 'Người dùng'),
                'email' => $isAiSource && ! $report->reporter
                    ? 'ai-moderation@system'
                    : $report->reporter?->email,
            ],
            'resolved_by' => $report->resolvedBy ? [
                'id' => $report->resolvedBy->id,
                'name' => $report->resolvedBy->display_name,
                'email' => $report->resolvedBy->email,
            ] : null,
            'target' => $target,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function resolveTargetContent(ContentReport $report, bool $detailed): ?array
    {
        if ($report->reportable_type === 'post') {
            $post = Post::withTrashed()
                ->with(['user:id,email,role,status', 'user.touristProfile:id,user_id,name', 'user.providerProfile:id,user_id,business_name', 'user.socialProfile:id,user_id,display_name', 'media', 'service:id,name,type'])
                ->find($report->reportable_id);

            if (! $post) {
                return null;
            }

            return [
                'id' => $post->id,
                'content' => $post->content,
                'location_name' => $post->location_name,
                'is_hidden' => (bool) $post->is_hidden,
                'author' => [
                    'id' => $post->user?->id,
                    'name' => $post->user?->display_name ?? 'Tác giả',
                    'email' => $post->user?->email,
                    'status' => $post->user?->status ?? 'active',
                ],
                'service' => $post->service ? [
                    'id' => $post->service->id,
                    'name' => $post->service->name,
                ] : null,
                'media' => $detailed ? $post->media->map(fn ($m) => [
                    'id' => $m->id,
                    'url' => $m->url,
                    'type' => $m->type ?? 'image',
                ])->values() : [],
                'media_count' => $post->media->count(),
            ];
        }

        if ($report->reportable_type === 'comment') {
            $comment = Comment::withTrashed()
                ->with(['user:id,email,role,status', 'user.touristProfile:id,user_id,name', 'user.providerProfile:id,user_id,business_name', 'user.socialProfile:id,user_id,display_name', 'post:id,content'])
                ->find($report->reportable_id);

            if (! $comment) {
                return null;
            }

            return [
                'id' => $comment->id,
                'content' => $comment->content,
                'is_hidden' => (bool) $comment->is_hidden,
                'post_id' => $comment->post_id,
                'post_excerpt' => $detailed ? $comment->post?->content : null,
                'author' => [
                    'id' => $comment->user?->id,
                    'name' => $comment->user?->display_name ?? 'Tác giả',
                    'email' => $comment->user?->email,
                    'status' => $comment->user?->status ?? 'active',
                ],
            ];
        }

        if ($report->reportable_type === 'review') {
            $review = Review::query()
                ->with(['user:id,email,role,status', 'user.touristProfile:id,user_id,name', 'user.socialProfile:id,user_id,display_name', 'service:id,name,type'])
                ->find($report->reportable_id);

            if (! $review) {
                return null;
            }

            return [
                'id' => $review->id,
                'content' => $this->reviewService->buildAnalysisText($review, $review->service?->type),
                'is_hidden' => (bool) $review->is_hidden,
                'service' => $review->service ? [
                    'id' => $review->service->id,
                    'name' => $review->service->name,
                ] : null,
                'author' => [
                    'id' => $review->user?->id,
                    'name' => $review->user?->display_name ?? 'Du khách',
                    'email' => $review->user?->email,
                    'status' => $review->user?->status ?? 'active',
                ],
            ];
        }

        return null;
    }
}
