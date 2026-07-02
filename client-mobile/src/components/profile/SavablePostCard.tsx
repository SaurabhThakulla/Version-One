import type { ReactNode } from "react";

import type { Post } from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { useSavedPostsStore } from "../../store/savedPostsStore";
import PostCardWithAuthorBanner from "./PostCardWithAuthorBanner";

type Props = {
    post: Post;
    initials: string;
    voteControl?: ReactNode;
    onAuthorPress?: () => void;
    onMore?: () => void;
    /** Fired after a toggle with the resulting saved state (for toasts, etc). */
    onToggleSaved?: (isSaved: boolean) => void;
};

/**
 * Wraps PostCardWithAuthorBanner and binds its save button to the local
 * saved-posts cache. Subscribing per-post keeps each list row independently
 * reactive without re-rendering the whole feed.
 */
export default function SavablePostCard({
    post,
    initials,
    voteControl,
    onAuthorPress,
    onMore,
    onToggleSaved,
}: Props) {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const isSaved = useSavedPostsStore((state) =>
        Boolean(
            userId &&
                (state.savedByUser[userId] ?? []).some((item) => item.post.id === post.id)
        )
    );
    const toggleSavedPost = useSavedPostsStore((state) => state.toggleSavedPost);

    const handleSave = () => {
        if (!userId) {
            return;
        }

        void toggleSavedPost(userId, post).then((nextSaved) => {
            onToggleSaved?.(nextSaved);
        });
    };

    return (
        <PostCardWithAuthorBanner
            post={post}
            initials={initials}
            voteControl={voteControl}
            onAuthorPress={onAuthorPress}
            onMore={onMore}
            isSaved={isSaved}
            onSave={handleSave}
        />
    );
}
