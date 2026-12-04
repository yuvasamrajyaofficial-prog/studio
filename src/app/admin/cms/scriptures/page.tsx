'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  FileText,
  Loader2,
  Upload,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { getAllScriptures, deleteScripture } from '@/lib/admin/scripture-actions';
import { createMediaItem, uploadBookMediaFile } from '@/lib/firebase/media';
import { Scripture } from '@/types/scripture';
import { useToast } from '@/hooks/use-toast';

const BOOK_CATEGORIES = [
  'Vedas',
  'Upanishads',
  'Itihasa',
  'Puranas',
  'Darshanas (Philosophy)',
  'Bhakti Texts',
  'Yoga & Sadhana',
  'Spiritual Books',
  'Buddhism',
];

const YUGA_OPTIONS = ['Timeless', 'Satya', 'Treta', 'Dvapara', 'Kali'];

export default function ScriptureManagement() {
  const [scriptures, setScriptures] = useState<Scripture[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [traditionFilter, setTraditionFilter] = useState('all');
  const { toast } = useToast();

  // Quick Book PDF Upload Panel State
  const [showPdfPanel, setShowPdfPanel] = useState(false);
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [selectedScriptureId, setSelectedScriptureId] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState('Puranas');
  const [bookYuga, setBookYuga] = useState('Timeless');
  const [bookDescription, setBookDescription] = useState('');
  const [bookCoverImage, setBookCoverImage] = useState('');
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfExternalUrl, setPdfExternalUrl] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);

  useEffect(() => {
    loadScriptures();
  }, []);

  const loadScriptures = async () => {
    setLoading(true);
    try {
      const data = await getAllScriptures();
      setScriptures(data);
    } catch (error) {
      console.error('Failed to load scriptures:', error);
      toast({
        title: 'Error',
        description: 'Failed to load scriptures from database.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const resetPdfForm = () => {
    setSelectedScriptureId('');
    setBookTitle('');
    setBookAuthor('');
    setBookCategory('Puranas');
    setBookYuga('Timeless');
    setBookDescription('');
    setBookCoverImage('');
    setPdfTitle('');
    setPdfFile(null);
    setPdfExternalUrl('');
    const inputEl = document.getElementById('quick-book-pdf-input') as HTMLInputElement | null;
    if (inputEl) inputEl.value = '';
  };

  const handleQuickPdfUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (targetMode === 'new' && !bookTitle.trim()) {
      toast({ title: 'Book Title Required', description: 'Enter a title for the new book.', variant: 'destructive' });
      return;
    }
    if (targetMode === 'existing' && !selectedScriptureId) {
      toast({ title: 'Select Book', description: 'Please choose an existing book.', variant: 'destructive' });
      return;
    }
    if (!pdfFile && !pdfExternalUrl.trim()) {
      toast({
        title: 'PDF Required',
        description: 'Choose a .pdf file to upload or paste an external PDF link.',
        variant: 'destructive',
      });
      return;
    }

    const effectiveTitle =
      pdfTitle.trim() ||
      (targetMode === 'new'
        ? bookTitle.trim()
        : pdfFile?.name.replace(/\.pdf$/i, '') || 'Sacred Book PDF');

    setUploadingPdf(true);
    try {
      let createdScriptureId: string | null | undefined = selectedScriptureId;

      if (pdfFile) {
        const res = await uploadBookMediaFile({
          file: pdfFile,
          title: effectiveTitle,
          description: bookDescription.trim(),
          fileType: 'pdf',
          orderIndex: 1,
          scriptureId: targetMode === 'existing' ? selectedScriptureId : undefined,
          bookTitle: targetMode === 'new' ? bookTitle.trim() : undefined,
          bookAuthor: targetMode === 'new' ? bookAuthor.trim() || 'MALOLA Library' : undefined,
          bookCategory: targetMode === 'new' ? bookCategory : undefined,
          bookYuga: targetMode === 'new' ? bookYuga : undefined,
          bookDescription: targetMode === 'new' ? bookDescription.trim() : undefined,
          bookCoverImage: targetMode === 'new' ? bookCoverImage.trim() : undefined,
        });
        createdScriptureId = res.scriptureId;
      } else {
        const cleanUrl = pdfExternalUrl.trim();
        const res = await createMediaItem({
          title: effectiveTitle,
          description: bookDescription.trim(),
          fileUrl: cleanUrl,
          fileType: 'pdf',
          fileName: cleanUrl.split('/').pop() || `${effectiveTitle}.pdf`,
          orderIndex: 1,
          scriptureId: targetMode === 'existing' ? selectedScriptureId : undefined,
          bookTitle: targetMode === 'new' ? bookTitle.trim() : undefined,
          bookAuthor: targetMode === 'new' ? bookAuthor.trim() || 'MALOLA Library' : undefined,
          bookCategory: targetMode === 'new' ? bookCategory : undefined,
          bookYuga: targetMode === 'new' ? bookYuga : undefined,
          bookDescription: targetMode === 'new' ? bookDescription.trim() : undefined,
          bookCoverImage: targetMode === 'new' ? bookCoverImage.trim() : undefined,
        });
        createdScriptureId = res.scriptureId;
      }

      toast({
        title: 'Book PDF Published',
        description: `Available for every user to read in Book mode${createdScriptureId ? ` (/scriptures/${createdScriptureId})` : ''}.`,
      });
      resetPdfForm();
      setShowPdfPanel(false);
      await loadScriptures();
    } catch (error: any) {
      console.error('Book PDF upload failed:', error);
      toast({
        title: 'Upload Failed',
        description: error?.message || 'Failed to upload Book PDF.',
        variant: 'destructive',
      });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleDelete = async (id: string, titleStr: string) => {
    if (!confirm(`Are you sure you want to delete "${titleStr}"? All associated chapters and verses will need to be cleaned up.`)) {
      return;
    }

    try {
      await deleteScripture(id);
      toast({
        title: 'Success',
        description: 'Scripture deleted successfully.',
      });
      setScriptures(prev => prev.filter(s => s.id !== id));
    } catch (error) {
      console.error('Failed to delete scripture:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete scripture.',
        variant: 'destructive',
      });
    }
  };

  const categories = Array.from(
    new Set(scriptures.map((s: any) => s.category).filter(Boolean))
  ) as string[];
  const traditions = Array.from(
    new Set(scriptures.map((s) => s.tradition).filter(Boolean))
  ) as string[];

  const filteredScriptures = scriptures.filter(s => {
    const titleVal = s.title?.en || '';
    const traditionVal = s.tradition || '';
    const categoryVal = (s as any).category || '';
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      titleVal.toLowerCase().includes(query) || traditionVal.toLowerCase().includes(query);
    const matchesCategory = categoryFilter === 'all' || categoryVal === categoryFilter;
    const matchesTradition = traditionFilter === 'all' || traditionVal === traditionFilter;
    return matchesSearch && matchesCategory && matchesTradition;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Books &amp; Scriptures</h2>
          <p className="text-muted-foreground">
            Upload Book PDFs or manage scripture books. Only books with uploaded PDFs or content appear to users when clicking Scriptures.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => setShowPdfPanel((prev) => !prev)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Upload className="w-4 h-4 mr-2" />
            {showPdfPanel ? 'Close PDF Uploader' : 'Upload Book PDF'}
          </Button>
          <Button asChild variant="outline" className="border-border/50">
            <Link href="/admin/cms/scriptures/new">
              <Plus className="w-4 h-4 mr-2" />
              Add Text Book
            </Link>
          </Button>
        </div>
      </div>

      {/* Quick Book PDF Upload Card */}
      {showPdfPanel && (
        <Card className="p-6 border-primary/30 bg-card/80 backdrop-blur-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary" />
                Publish Book PDF
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Uploaded PDFs are served via Cloudflare and open directly in Book Reader mode for all users.
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setShowPdfPanel(false)}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={targetMode === 'new' ? 'default' : 'outline'}
              onClick={() => setTargetMode('new')}
            >
              Create New Book
            </Button>
            <Button
              type="button"
              size="sm"
              variant={targetMode === 'existing' ? 'default' : 'outline'}
              onClick={() => setTargetMode('existing')}
            >
              Attach to Existing Book
            </Button>
          </div>

          <form onSubmit={handleQuickPdfUpload} className="space-y-4">
            {targetMode === 'existing' ? (
              <div className="space-y-2">
                <Label>Select Existing Book / Scripture</Label>
                <select
                  value={selectedScriptureId}
                  onChange={(e) => setSelectedScriptureId(e.target.value)}
                  className="w-full h-10 rounded-md bg-muted/20 border border-border/50 px-3 text-sm text-foreground"
                  required
                >
                  <option value="">-- Choose a book --</option>
                  {scriptures.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title?.en || s.id} ({s.pdfCount || 0} PDFs)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Book Title *</Label>
                  <Input
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    placeholder="e.g. Bhagavad Gita As It Is / Rig Veda"
                    className="bg-muted/20 border-border/50"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Author / Rishi</Label>
                  <Input
                    value={bookAuthor}
                    onChange={(e) => setBookAuthor(e.target.value)}
                    placeholder="e.g. Sage Vyasa"
                    className="bg-muted/20 border-border/50"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <select
                    value={bookCategory}
                    onChange={(e) => setBookCategory(e.target.value)}
                    className="w-full h-10 rounded-md bg-muted/20 border border-border/50 px-3 text-sm text-foreground"
                  >
                    {BOOK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Yuga / Era</Label>
                  <select
                    value={bookYuga}
                    onChange={(e) => setBookYuga(e.target.value)}
                    className="w-full h-10 rounded-md bg-muted/20 border border-border/50 px-3 text-sm text-foreground"
                  >
                    {YUGA_OPTIONS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Book Description</Label>
                  <Textarea
                    value={bookDescription}
                    onChange={(e) => setBookDescription(e.target.value)}
                    placeholder="Brief introduction shown on the book card..."
                    rows={2}
                    className="bg-muted/20 border-border/50"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Cover Image URL (optional)</Label>
                  <Input
                    value={bookCoverImage}
                    onChange={(e) => setBookCoverImage(e.target.value)}
                    placeholder="https://..."
                    className="bg-muted/20 border-border/50"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/40">
              <div className="space-y-2">
                <Label>PDF Edition / Volume Label</Label>
                <Input
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  placeholder="Defaults to Book Title"
                  className="bg-muted/20 border-border/50"
                />
              </div>
              <div className="space-y-2">
                <Label>Choose PDF File (up to 24 MB)</Label>
                <Input
                  id="quick-book-pdf-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    const selected = e.target.files?.[0] || null;
                    setPdfFile(selected);
                    if (selected && !pdfTitle) {
                      setPdfTitle(selected.name.replace(/\.pdf$/i, ''));
                    }
                  }}
                  className="cursor-pointer file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary/20 file:text-primary"
                />
                {pdfFile && (
                  <p className="text-xs text-muted-foreground font-mono">
                    {pdfFile.name} ({(pdfFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label className="text-xs text-muted-foreground">
                  Or paste an external PDF URL (recommended for PDFs larger than 24 MB)
                </Label>
                <Input
                  type="url"
                  value={pdfExternalUrl}
                  onChange={(e) => setPdfExternalUrl(e.target.value)}
                  placeholder="https://archive.org/..."
                  className="bg-muted/20 border-border/50"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={resetPdfForm} disabled={uploadingPdf}>
                Clear
              </Button>
              <Button type="submit" disabled={uploadingPdf} className="bg-primary text-primary-foreground">
                {uploadingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading PDF...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Upload &amp; Publish Book PDF
                  </>
                )}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search scriptures by title or tradition..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-10 bg-muted/20 border-border/50 text-foreground"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="h-10 rounded-md bg-muted/20 border border-border/50 px-3 text-sm text-foreground"
        >
          <option value="all">All Categories</option>
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <select
          value={traditionFilter}
          onChange={e => setTraditionFilter(e.target.value)}
          className="h-10 rounded-md bg-muted/20 border border-border/50 px-3 text-sm text-foreground"
        >
          <option value="all">All Traditions</option>
          {traditions.map(tr => (
            <option key={tr} value={tr}>{tr}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-sm text-muted-foreground">Loading scriptures from Cloudflare D1...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredScriptures.map((scripture) => {
            const titleStr = scripture.title?.en || scripture.id;
            const pdfCount = scripture.pdfCount || 0;
            const hasContent =
              pdfCount > 0 || (scripture.totalChapters || 0) > 0 || (scripture.verses || 0) > 0;

            return (
              <Card key={scripture.id} className="bg-card/50 border-border/50 text-foreground overflow-hidden group hover:border-primary/50 transition-colors flex flex-col justify-between">
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between mb-4 gap-2">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <BookOpen className="w-6 h-6 text-primary" />
                      </div>
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        <Badge
                          variant={hasContent ? 'default' : 'secondary'}
                          className={hasContent ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'opacity-70'}
                        >
                          {hasContent ? (
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Available
                            </span>
                          ) : (
                            'Needs PDF / Content'
                          )}
                        </Badge>
                        {scripture.tradition && (
                          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                            {scripture.tradition}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <h3 className="text-xl font-bold mb-1 line-clamp-2">{titleStr}</h3>
                    {scripture.author && (
                      <p className="text-sm text-muted-foreground mb-4">By {scripture.author}</p>
                    )}

                    <div className="flex items-center gap-4 text-sm text-muted-foreground mb-6">
                      <div className="flex items-center gap-1 font-medium">
                        <FileText className="w-4 h-4 text-primary/70" />
                        {pdfCount} PDF{pdfCount === 1 ? '' : 's'}
                      </div>
                      <div className="flex items-center gap-1 font-medium">
                        <BookOpen className="w-4 h-4 text-primary/70" />
                        {scripture.totalChapters || 0} Chapters
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-auto">
                    <Button asChild variant="outline" className="flex-1 border-border/50">
                      <Link href={`/admin/cms/scriptures/${scripture.id}`}>
                        <Edit className="w-4 h-4 mr-2" />
                        Manage / PDF
                      </Link>
                    </Button>
                    {hasContent && (
                      <Button asChild variant="ghost" size="icon" title="Open Book Reader">
                        <Link href={`/scriptures/${scripture.id}`}>
                          <Eye className="w-4 h-4" />
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(scripture.id, titleStr)}
                      className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {!loading && filteredScriptures.length === 0 && (
        <div className="text-center py-16 bg-muted/10 rounded-xl border border-dashed border-border/40">
          <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground">No scriptures found</h3>
          <p className="text-muted-foreground text-sm">
            {searchQuery ? 'Try checking spelling or adjusting search filters.' : 'Get started by uploading a Book PDF.'}
          </p>
        </div>
      )}
    </div>
  );
}
