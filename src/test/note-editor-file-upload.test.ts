import { describe, expect, it } from 'vitest';
import {
  createUploadingFileMarkdown,
  getDataTransferFiles,
  replaceImagePlaceholder,
} from '@/features/notes/lib/note-editor-file-upload.ts';

const createFileItem = (file: File) => ({ kind: 'file', getAsFile: () => file });

describe('getDataTransferFiles', () => {
  it('collects every entry from the file list', () => {
    const pdf = new File(['pdf'], 'report.pdf', { type: 'application/pdf' });
    const png = new File(['png'], 'photo.png', { type: 'image/png' });

    const files = getDataTransferFiles({
      files: [pdf, png],
      items: [createFileItem(pdf), createFileItem(png)],
    });

    expect(files.map((file) => file.name)).toEqual(['report.pdf', 'photo.png']);
  });

  it('falls back to file items when the file list is empty', () => {
    const png = new File(['png'], 'photo.png', { type: 'image/png' });

    const files = getDataTransferFiles({
      files: [],
      items: [{ kind: 'string', getAsFile: () => null }, createFileItem(png)],
    });

    expect(files.map((file) => file.name)).toEqual(['photo.png']);
  });

  it('returns an empty list when the transfer has no files', () => {
    expect(getDataTransferFiles({ files: [], items: [] })).toEqual([]);
    expect(getDataTransferFiles(null)).toEqual([]);
  });
});

describe('createUploadingFileMarkdown', () => {
  it('embeds the unique token for non-image placeholders', () => {
    const pdf = new File(['pdf'], 'report.pdf', { type: 'application/pdf' });

    const first = createUploadingFileMarkdown('report', 'token-1', pdf);
    const second = createUploadingFileMarkdown('report', 'token-2', pdf);

    expect(first).toContain('uploading://token-1');
    expect(second).toContain('uploading://token-2');
    expect(first).not.toBe(second);
  });
});

describe('replaceImagePlaceholder', () => {
  it('inserts replacement markdown literally', () => {
    const placeholder = '![Uploading image: a](uploading://token-1)';
    const markdown = '![cost $& $1](https://example.com/cost.png)';

    expect(replaceImagePlaceholder(`before ${placeholder} after`, placeholder, markdown)).toBe(
      `before ${markdown} after`,
    );
  });
});
