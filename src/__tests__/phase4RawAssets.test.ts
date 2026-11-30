import {
  getHtmlAssetCandidates,
  getRemoteAssetUrl,
  RAW_HTML_FILES,
  resolveAvailableHtmlFile,
} from '../constants/rawAssets';
import { HtmlContentService } from '../services/htmlContentService';
import { htmlContentStorage } from '../services/htmlContentStorage';
import { hardenHtmlForInAppViewing } from '../utils/contentProtection';

describe('Phase 4 Remote HTML Assets & Protection', () => {
  it('resolves MidExam -> Mid and FinalExam -> Final fallbacks matching chapter_page.dart', () => {
    expect(getHtmlAssetCandidates('GeographyMidExam.html')).toEqual([
      'GeographyMidExam.html',
      'GeographyMid.html',
    ]);
    expect(getHtmlAssetCandidates('GeographyFinalExam.html')).toEqual([
      'GeographyFinalExam.html',
      'GeographyFinal.html',
    ]);
    expect(resolveAvailableHtmlFile('GeographyMidExam.html')).toBe('GeographyMid.html');
    expect(resolveAvailableHtmlFile('MathematicsForNaturalScienceFinalExam.html')).toBe(
      'MathematicsForNaturalScienceFinal.html',
    );
  });

  it('includes all subject chapter and quiz files including GeographyChapter2.html stub', () => {
    expect(RAW_HTML_FILES.has('GeographyChapter2.html')).toBe(true);
    expect(RAW_HTML_FILES.has('PhysicsChapter15.html')).toBe(true);
    expect(RAW_HTML_FILES.has('PhysicsQuizChapter15.html')).toBe(true);
    expect(RAW_HTML_FILES.has('NonExistentQuiz.html')).toBe(false);
    expect(resolveAvailableHtmlFile('MissingChapter.html')).toBeNull();
  });

  it('builds GitHub v1.0 release download URLs for HTML and PDF assets', () => {
    expect(getRemoteAssetUrl('BiologyChapter1.html')).toBe(
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/BiologyChapter1.html',
    );
    expect(getRemoteAssetUrl('Maths.pdf')).toBe(
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Maths.pdf',
    );
  });

  it('hardens HTML against printing, sharing, copying, and text selection', () => {
    const raw = '<html><head><title>Note</title></head><body><p>Secret</p></body></html>';
    const hardened = hardenHtmlForInAppViewing(raw);
    expect(hardened).toContain('user-select: none');
    expect(hardened).toContain('@media print');
    expect(hardened).toContain('window.print = function () {}');
    expect(hardened).toContain("Object.defineProperty(navigator, 'share'");
    expect(hardened).toContain('contextmenu');
    // Idempotent when called twice
    expect(hardenHtmlForInAppViewing(hardened)).toBe(hardened);
  });

  it('delegates HtmlContentService calls to platform storage adapter', async () => {
    const spy = jest
      .spyOn(htmlContentStorage, 'getOrFetchHtml')
      .mockResolvedValueOnce('<html>ok</html>');
    const html = await HtmlContentService.getOrFetchHtml('BiologyChapter1.html');
    expect(html).toBe('<html>ok</html>');
    expect(spy).toHaveBeenCalledWith('BiologyChapter1.html', undefined);
    spy.mockRestore();
  });
});
