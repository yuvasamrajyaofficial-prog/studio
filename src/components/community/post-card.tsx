'use client';

import { useState, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  Heart,
  MessageSquare,
  Share2,
  MoreHorizontal,
  User,
  Trash2,
  Flag,
  Send,
  Loader2,
  Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Post, type Comment } from '@/types/community';
import {
  createComment,
  deleteComment,
  deletePost,
  getComments,
  hasUserLiked,
  likePost,
  reportPost,
  updatePost,
} from '@/lib/community/actions';
import { useAuth } from '@/contexts/auth-context';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface PostCardProps {
  post: Post;
  onPostDeleted?: (postId: string) => void;
  onPostUpdated?: (postId: string, content: string) => void;
}

function toSafeDate(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value?.toDate === 'function') return value.toDate();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function PostCard({ post, onPostDeleted, onPostUpdated }: PostCardProps) {
  const { user, userProfile } = useAuth();
  const [likes, setLikes] = useState(post.likesCount || 0);
  const [isLiked, setIsLiked] = useState(
    () => (post as any)?.likedBy?.includes(user?.uid) || false
  );
  const [isLiking, setIsLiking] = useState(false);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);

  // Comments drawer state
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  useEffect(() => {
    setLikes(post.likesCount || 0);
    setCommentsCount(post.commentsCount || 0);
    setEditContent(post.content);
  }, [post]);

  useEffect(() => {
    if (!user || !post.id) return;
    let cancelled = false;
    hasUserLiked(post.id, user.uid).then((liked) => {
      if (!cancelled) setIsLiked(liked);
    });
    return () => {
      cancelled = true;
    };
  }, [post.id, user]);

  const canModify =
    Boolean(user) && (user?.uid === post.authorId || userProfile?.role === 'admin' || userProfile?.isAdmin);

  const handleLike = async () => {
    if (!user) {
      toast.error('Please sign in to like posts');
      return;
    }
    if (isLiking || !post.id) return;
    setIsLiking(true);

    const optimisticLiked = !isLiked;
    setIsLiked(optimisticLiked);
    setLikes((prev) => Math.max(0, optimisticLiked ? prev + 1 : prev - 1));

    try {
      const result = await likePost(post.id, user.uid);
      if (typeof result?.liked === 'boolean') {
        setIsLiked(result.liked);
      }
    } catch {
      setIsLiked(!optimisticLiked);
      setLikes((prev) => Math.max(0, optimisticLiked ? prev - 1 : prev + 1));
      toast.error('Failed to update like');
    } finally {
      setIsLiking(false);
    }
  };

  const handleToggleComments = async () => {
    const next = !showComments;
    setShowComments(next);
    if (next && post.id && comments.length === 0) {
      setLoadingComments(true);
      try {
        const list = await getComments(post.id);
        setComments(list);
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !post.id) {
      toast.error('Please sign in to comment');
      return;
    }
    if (!commentText.trim()) return;

    setPostingComment(true);
    try {
      const authorName = userProfile?.displayName || user.displayName || 'Seeker';
      const authorPhoto = userProfile?.photoURL || user.photoURL || undefined;
      await createComment(post.id, user.uid, { name: authorName, photo: authorPhoto }, commentText.trim());
      setCommentText('');
      setCommentsCount((c) => c + 1);
      const list = await getComments(post.id);
      setComments(list);
    } catch {
      toast.error('Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentsCount((c) => Math.max(0, c - 1));
      toast.success('Comment deleted');
    } catch {
      toast.error('Could not delete comment');
    }
  };

  const handleSaveEdit = async () => {
    if (!post.id || !editContent.trim()) return;
    setSavingEdit(true);
    try {
      await updatePost(post.id, { content: editContent.trim() });
      setIsEditing(false);
      onPostUpdated?.(post.id, editContent.trim());
      toast.success('Post updated');
    } catch {
      toast.error('Failed to update post');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async () => {
    if (!post.id) return;
    try {
      await deletePost(post.id);
      onPostDeleted?.(post.id);
      toast.success('Post deleted');
    } catch {
      toast.error('Failed to delete post');
    }
  };

  const handleReportPost = async () => {
    if (!user || !post.id) {
      toast.error('Sign in to report posts');
      return;
    }
    try {
      await reportPost(post.id, user.uid, 'Community review requested', post.content, post.authorName);
      toast.success('Reported for moderator review');
    } catch {
      toast.error('Failed to submit report');
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/community`;
    if (navigator.share) {
      await navigator.share({ title: `Soul Circles post by ${post.authorName}`, text: post.content, url: shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(`${post.content}\n— ${post.authorName} on MALOLA (${shareUrl})`);
      toast.success('Post copied to clipboard');
    }
  };

  const createdDate = toSafeDate(post.createdAt);

  return (
    <Card className="p-4 bg-card/50 border-border/50">
      <div className="flex gap-4">
        <Avatar>
          <AvatarImage src={post.authorPhoto} />
          <AvatarFallback>
            <User className="w-4 h-4" />
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between">
            <div>
              <h4 className="font-bold text-sm">{post.authorName}</h4>
              <p className="text-xs text-muted-foreground">
                {createdDate ? formatDistanceToNow(createdDate, { addSuffix: true }) : 'Just now'}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canModify && (
                  <>
                    <DropdownMenuItem onClick={() => setIsEditing(true)}>
                      <Pencil className="w-3.5 h-3.5 mr-2" /> Edit Post
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleDeletePost} className="text-destructive">
                      <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete Post
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem onClick={handleReportPost}>
                  <Flag className="w-3.5 h-3.5 mr-2" /> Report Post
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {isEditing ? (
            <div className="space-y-2">
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSaveEdit} disabled={savingEdit}>
                  {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>
          )}

          {post.tags && post.tags.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {post.tags.map((tag) => (
                <span key={tag} className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full">
                  #{tag}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-6 pt-2">
            <Button
              variant="ghost"
              size="sm"
              className={cn('gap-2 px-0 hover:bg-transparent', isLiked && 'text-red-500')}
              onClick={handleLike}
            >
              <Heart className={cn('w-4 h-4', isLiked && 'fill-current')} />
              <span className="text-xs">{likes}</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="gap-2 px-0 hover:bg-transparent"
              onClick={handleToggleComments}
            >
              <MessageSquare className="w-4 h-4" />
              <span className="text-xs">{commentsCount}</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="gap-2 px-0 hover:bg-transparent ml-auto"
              onClick={handleShare}
            >
              <Share2 className="w-4 h-4" />
            </Button>
          </div>

          {/* Expandable Comments Section */}
          {showComments && (
            <div className="pt-3 mt-2 border-t border-border/50 space-y-3">
              {loadingComments ? (
                <div className="py-2 flex justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                </div>
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No replies yet. Start the discussion.</p>
              ) : (
                <div className="space-y-2.5">
                  {comments.map((c) => {
                    const cDate = toSafeDate(c.createdAt);
                    const canDeleteComment =
                      user &&
                      (user.uid === c.authorId || userProfile?.role === 'admin' || userProfile?.isAdmin);
                    return (
                      <div key={c.id} className="p-2.5 rounded-lg bg-muted/30 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold">{c.authorName}</span>
                            {cDate && (
                              <span className="text-muted-foreground">
                                {formatDistanceToNow(cDate, { addSuffix: true })}
                              </span>
                            )}
                          </div>
                          <p className="text-xs mt-1 whitespace-pre-wrap">{c.content}</p>
                        </div>
                        {canDeleteComment && c.id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id!)}
                            className="text-muted-foreground hover:text-destructive shrink-0"
                            aria-label="Delete reply"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleAddComment} className="flex gap-2">
                <Input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={user ? 'Write a thoughtful reply...' : 'Sign in to reply'}
                  disabled={!user || postingComment}
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" disabled={!user || postingComment || !commentText.trim()} className="h-8">
                  {postingComment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
