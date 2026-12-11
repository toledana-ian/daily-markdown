import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NoteEditorDialog } from '@/features/notes/components/note-editor-dialog';
import { uploadNoteFile } from '@/features/notes/lib/note-editor-file-upload';

vi.mock('@/hooks/useTailwindScreen', () => ({ useTailwindScreen: () => 'lg' }));
vi.mock('@/lib/supabase/client.ts', () => ({ supabase: {} }));
vi.mock('@/features/auth/store/auth.ts', () => ({
  useAuthStore: () => ({ user: { id: 'test-user' } }),
}));
vi.mock('@/features/notes/lib/note-editor-file-upload', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/notes/lib/note-editor-file-upload')>()),
  uploadNoteFile: vi.fn(),
}));

// JSDOM doesn't implement the Range geometry CodeMirror uses for its cursor.
Object.defineProperties(Range.prototype, {
  getClientRects: { value: () => document.createElement('span').getClientRects() },
  getBoundingClientRect: { value: () => new DOMRect() },
});

const upload = vi.mocked(uploadNoteFile);
const result = (markdown: string): Awaited<ReturnType<typeof uploadNoteFile>> => ({
  alt: 'test file',
  isImage: false,
  markdown,
  path: 'test-path',
  publicUrl: 'https://example.test/file',
});

function deferUpload() {
  let resolve!: (value: ReturnType<typeof result>) => void;
  const promise = new Promise<ReturnType<typeof result>>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function renderEditor() {
  render(<NoteEditorDialog initialContent='' onOpenChange={vi.fn()} open />);
  const editor = screen.getByRole('textbox');
  const view = EditorView.findFromDOM(editor);
  if (!view) throw new Error('CodeMirror view not found');
  return { editor, doc: () => view.state.doc.toString() };
}

beforeEach(() => upload.mockReset());

describe('note editor file drops', () => {
  it('inserts all placeholders before the first upload finishes and resolves them in drop order', async () => {
    const first = new File(['first'], 'report.pdf', { type: 'application/pdf' });
    const second = new File(['second'], 'report.pdf', { type: 'application/pdf' });
    const firstUpload = deferUpload();
    const secondUpload = deferUpload();
    upload.mockReturnValueOnce(firstUpload.promise).mockReturnValueOnce(secondUpload.promise);
    const { editor, doc } = renderEditor();

    expect(fireEvent.drop(editor, { dataTransfer: { files: [first, second] } })).toBe(false);
    const placeholders = doc().split('\n');
    expect(placeholders).toHaveLength(2);
    expect(placeholders[0]).toContain('Uploading report');
    expect(placeholders[1]).toContain('Uploading report');
    expect(placeholders[0]).not.toBe(placeholders[1]);
    expect(upload.mock.calls.map(([args]) => args.file)).toEqual([first]);

    await act(async () => firstUpload.resolve(result('[first](https://example.test/first)')));
    expect(doc().split('\n')).toEqual(['[first](https://example.test/first)', placeholders[1]]);
    expect(upload.mock.calls.map(([args]) => args.file)).toEqual([first, second]);

    await act(async () => secondUpload.resolve(result('[second](https://example.test/second)')));
    expect(doc()).toBe(
      '[first](https://example.test/first)\n[second](https://example.test/second)',
    );
  });

  it('continues when a file fails and leaves the error visible', async () => {
    const first = new File(['first'], 'failed.txt');
    const second = new File(['second'], 'next.txt');
    upload
      .mockRejectedValueOnce(new Error('Upload interrupted'))
      .mockResolvedValueOnce(result('[next](https://example.test/next)'));
    const { editor, doc } = renderEditor();

    await act(async () => {
      fireEvent.drop(editor, { dataTransfer: { files: [first, second] } });
    });

    expect(upload.mock.calls.map(([args]) => args.file)).toEqual([first, second]);
    expect(doc().trim()).toBe('[next](https://example.test/next)');
    expect(screen.getByText('Upload interrupted')).toBeVisible();
  });
});
