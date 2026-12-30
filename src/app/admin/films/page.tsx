'use client';

import React, { useEffect, useState } from 'react';
import { Film, Loader2, Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { getScriptures } from '@/lib/scriptures/actions';
import {
  FILM_LANGUAGE_LABELS,
  createFilm,
  deleteFilm,
  formatDuration,
  getFilms,
  updateFilm,
} from '@/lib/cloudflare/films';
import type { BookFilm, FilmAspectRatio, FilmLanguage, FilmProvider, Scripture } from '@/types/scripture';

export default function AdminFilmsPage() {
  const [films, setFilms] = useState<BookFilm[]>([]);
  const [scriptures, setScriptures] = useState<Scripture[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [scriptureId, setScriptureId] = useState('');
  const [title, setTitle] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoProvider, setVideoProvider] = useState<FilmProvider>('youtube');
  const [aspectRatio, setAspectRatio] = useState<FilmAspectRatio>('16:9');
  const [language, setLanguage] = useState<FilmLanguage>('en');
  const [durationSeconds, setDurationSeconds] = useState('180');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [captionsVttUrl, setCaptionsVttUrl] = useState('');
  const [takeawaysText, setTakeawaysText] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [filmList, scripList] = await Promise.all([
        getFilms({ includeAll: true }),
        getScriptures(),
      ]);
      setFilms(filmList);
      setScriptures(scripList);
      if (!scriptureId && scripList.length > 0) {
        setScriptureId(scripList[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load films');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scriptureId || !title.trim() || !videoUrl.trim()) {
      toast.error('Book, title, and video URL are required');
      return;
    }
    setSaving(true);
    try {
      const keyTakeaways = takeawaysText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 8);
      await createFilm({
        scriptureId,
        title: title.trim(),
        synopsis: synopsis.trim(),
        videoUrl: videoUrl.trim(),
        videoProvider,
        aspectRatio,
        language,
        durationSeconds: Number(durationSeconds) || 180,
        thumbnailUrl: thumbnailUrl.trim() || undefined,
        captionsVttUrl: captionsVttUrl.trim() || undefined,
        keyTakeaways,
        isPublished: true,
      });
      toast.success('AI short film added');
      setTitle('');
      setSynopsis('');
      setVideoUrl('');
      setThumbnailUrl('');
      setCaptionsVttUrl('');
      setTakeawaysText('');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create film');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (film: BookFilm) => {
    try {
      await updateFilm(film.id, { isPublished: !film.isPublished });
      toast.success(film.isPublished ? 'Moved to draft' : 'Published film');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDelete = async (film: BookFilm) => {
    if (!confirm(`Delete film "${film.title}"?`)) return;
    try {
      await deleteFilm(film.id);
      toast.success('Film deleted');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl sm:text-3xl font-bold flex items-center gap-2">
          <Film className="w-7 h-7 text-primary" /> AI Short Films Studio
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Attach 1–5 minute visual summary films (English first, then Hindi &amp; Kannada) to any book in the MALOLA library.
        </p>
      </div>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" /> Add AI Short Film
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="film-book">Book / Scripture</Label>
              <select
                id="film-book"
                value={scriptureId}
                onChange={(e) => setScriptureId(e.target.value)}
                className="w-full h-10 rounded-md bg-background border border-input px-3 text-sm"
                required
              >
                {scriptures.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title?.en || s.id}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="film-title">Film Title</Label>
              <Input
                id="film-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Bhagavad Gita in 4 Minutes"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="film-url">Video URL (YouTube or R2/Stream MP4)</Label>
              <Input
                id="film-url"
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://.../film.mp4"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="film-provider">Provider</Label>
                <select
                  id="film-provider"
                  value={videoProvider}
                  onChange={(e) => setVideoProvider(e.target.value as FilmProvider)}
                  className="w-full h-10 rounded-md bg-background border border-input px-2 text-xs"
                >
                  <option value="youtube">YouTube</option>
                  <option value="r2">R2 MP4</option>
                  <option value="stream">Stream</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="film-lang">Language</Label>
                <select
                  id="film-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as FilmLanguage)}
                  className="w-full h-10 rounded-md bg-background border border-input px-2 text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="kn">Kannada</option>
                  <option value="sa">Sanskrit</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="film-ratio">Ratio</Label>
                <select
                  id="film-ratio"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as FilmAspectRatio)}
                  className="w-full h-10 rounded-md bg-background border border-input px-2 text-xs"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="film-duration">Duration (seconds)</Label>
              <Input
                id="film-duration"
                type="number"
                min={10}
                max={7200}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="film-thumb">Thumbnail URL (optional)</Label>
              <Input
                id="film-thumb"
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Auto-fetched for YouTube"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="film-captions">Captions .vtt URL (optional, for MP4)</Label>
              <Input
                id="film-captions"
                type="url"
                value={captionsVttUrl}
                onChange={(e) => setCaptionsVttUrl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="film-synopsis">Short Synopsis</Label>
              <Textarea
                id="film-synopsis"
                rows={2}
                value={synopsis}
                onChange={(e) => setSynopsis(e.target.value)}
                placeholder="What will a viewer learn in 3 minutes?"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="film-takeaways">Key Takeaways (one per line, max 8)</Label>
              <Textarea
                id="film-takeaways"
                rows={3}
                value={takeawaysText}
                onChange={(e) => setTakeawaysText(e.target.value)}
                placeholder="Focus on duty without clinging to outcomes&#10;Act with clarity and equanimity"
              />
            </div>

            <div className="md:col-span-2">
              <Button type="submit" disabled={saving} className="font-semibold gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Save AI Film
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-lg">Published &amp; Draft Films ({films.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : films.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No AI short films added yet. Add your first English film above.
            </p>
          ) : (
            <div className="space-y-3">
              {films.map((film) => (
                <div
                  key={film.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border bg-background/50"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {FILM_LANGUAGE_LABELS[film.language]}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        {formatDuration(film.durationSeconds)} • {film.aspectRatio}
                      </Badge>
                      <Badge variant={film.isPublished ? 'default' : 'outline'} className="text-xs">
                        {film.isPublished ? 'Published' : 'Draft'}
                      </Badge>
                    </div>
                    <p className="font-semibold text-foreground truncate">{film.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {film.scriptureTitle || film.scriptureId} • {film.videoProvider.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" onClick={() => handleTogglePublish(film)} className="gap-1.5 text-xs">
                      {film.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {film.isPublished ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(film)} className="text-destructive">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
