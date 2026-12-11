import { describe, expect, test } from 'vitest';
import { composeBodies, insertLink, stripEmphasis, toggleEmphasis, normalizeHref, pastedHtmlToComposer } from '../compose';

describe('normalizeHref', () => {
  test('web and mail links, scheme added when missing', () => {
    expect(normalizeHref('kruzberg.com/epk')).toBe('https://kruzberg.com/epk');
    expect(normalizeHref('www.youtube.com/watch?v=1')).toBe('https://www.youtube.com/watch?v=1');
    expect(normalizeHref('https://youtu.be/x')).toBe('https://youtu.be/x');
    expect(normalizeHref('prog@sonic.fr')).toBe('mailto:prog@sonic.fr');
    expect(normalizeHref('javascript:alert(1)')).toBeNull();
    expect(normalizeHref('pas une adresse')).toBeNull();
  });
});

describe('composeBodies', () => {
  test('links become real links in HTML and "label <url>" in text', () => {
    const r = composeBodies('Bonjour,\nDossier de presse : [notre EPK](kruzberg.com/epk.pdf) & live https://youtu.be/x.');
    expect(r.hasLinks).toBe(true);
    expect(r.text).toBe('Bonjour,\nDossier de presse : notre EPK <https://kruzberg.com/epk.pdf> & live https://youtu.be/x.');
    expect(r.html).toContain('Bonjour,<br>\nDossier de presse : <a href="https://kruzberg.com/epk.pdf">notre EPK</a> &amp; live <a href="https://youtu.be/x">https://youtu.be/x</a>.');
  });

  test('HTML typed by hand is escaped, invalid links left as typed', () => {
    const r = composeBodies('<b>salut</b> [x](javascript:alert(1))');
    expect(r.html).toContain('&lt;b&gt;salut&lt;/b&gt; [x](javascript:alert(1))');
    expect(r.hasLinks).toBe(false);
  });
});

describe('insertLink', () => {
  test('replaces the selection', () => {
    expect(insertLink('Voir le dossier ici', 5, 15, 'le dossier', 'https://k.com')).toEqual({ value: 'Voir [le dossier](https://k.com) ici', caret: 32 });
  });
});

describe('pastedHtmlToComposer', () => {
  test('rich text keeps its links as [label](url)', () => {
    const html =
      '<meta charset="utf-8"><div>Kit Promo - <a href="https://drive.google.com/x">Vidéo Live Session</a> - <a href="https://kruzberg.com/">kruzberg.com</a></div><div>Écrire à <a href="mailto:booking@kruzberg.com">booking@kruzberg.com</a>&nbsp;!</div>';
    expect(pastedHtmlToComposer(html)).toBe('Kit Promo - [Vidéo Live Session](https://drive.google.com/x) - https://kruzberg.com/\nÉcrire à booking@kruzberg.com !');
  });
  test('no link: plain paste', () => {
    expect(pastedHtmlToComposer('<p>Bonjour</p>')).toBeNull();
    expect(pastedHtmlToComposer('')).toBeNull();
  });
  test('with the plain text: its line breaks are kept, links put back on their labels', () => {
    const html = '<span>Bonjour,</span><span>Je vous écris. <a href="https://youtu.be/T">Vidéo Teaser Live ici</a></span><span>Voir <a href="https://kruzberg.com">kruzberg.com</a></span>';
    const plain = 'Bonjour,\r\n\r\nJe vous écris. Vidéo Teaser Live ici\nVoir kruzberg.com\n';
    expect(pastedHtmlToComposer(html, plain)).toBe('Bonjour,\n\nJe vous écris. [Vidéo Teaser Live ici](https://youtu.be/T)\nVoir kruzberg.com');
  });
  test('with the plain text: no duplicate when it already carries the url', () => {
    expect(pastedHtmlToComposer('<a href="https://youtu.be/T">Teaser</a>', 'Teaser <https://youtu.be/T>')).toBe('[Teaser](https://youtu.be/T)');
  });
  test('paragraphs and lists', () => {
    expect(pastedHtmlToComposer('<p>Style : <a href="https://youtu.be/T">Teaser</a></p><ul><li>Un</li><li>Deux</li></ul>')).toBe('Style : [Teaser](https://youtu.be/T)\n\n- Un\n- Deux');
  });
});

describe('gras et italique', () => {
  test('**gras** and *italique* become <strong>/<em> in HTML, plain words in text', () => {
    const r = composeBodies('Notre **nouveau single** sort *vendredi*, écoute [ici](kruzberg.com).');
    expect(r.html).toContain('Notre <strong>nouveau single</strong> sort <em>vendredi</em>, écoute <a href="https://kruzberg.com">ici</a>.');
    expect(r.text).toBe('Notre nouveau single sort vendredi, écoute ici <https://kruzberg.com>.');
  });

  test('bold around a link, bold and italic together', () => {
    expect(composeBodies('**voir [EPK](kruzberg.com)**').html).toContain('<strong>voir <a href="https://kruzberg.com">EPK</a></strong>');
    expect(composeBodies('***les deux***').html).toContain('<em><strong>les deux</strong></em>');
  });

  test('lone asterisks and spaced markers stay as typed', () => {
    for (const s of ['5 * 3 = 15', 'note * importante', '** pas gras **', 'a*b*c']) {
      expect(stripEmphasis(s)).toBe(s);
      expect(composeBodies(s).html).not.toMatch(/<(strong|em)>/);
    }
  });

  test('markers never cross a line', () => {
    expect(composeBodies('**début\nfin**').html).not.toContain('<strong>');
  });

  test('toggleEmphasis wraps, unwraps and keeps spaces outside', () => {
    expect(toggleEmphasis('Salut le monde', 6, 8, 'bold')).toEqual({ value: 'Salut **le** monde', start: 8, end: 10 });
    expect(toggleEmphasis('Salut **le** monde', 8, 10, 'bold')).toEqual({ value: 'Salut le monde', start: 6, end: 8 });
    expect(toggleEmphasis('Salut **le** monde', 6, 12, 'bold')).toEqual({ value: 'Salut le monde', start: 6, end: 8 });
    expect(toggleEmphasis('Salut le monde', 5, 9, 'italic')).toEqual({ value: 'Salut *le* monde', start: 7, end: 9 });
    expect(toggleEmphasis('Salut *le* monde', 7, 9, 'italic').value).toBe('Salut le monde');
    // Italic on bold text adds a pair rather than eating the bold markers.
    expect(toggleEmphasis('**le**', 2, 4, 'italic').value).toBe('***le***');
    expect(toggleEmphasis('ab', 1, 1, 'bold')).toEqual({ value: 'a****b', start: 3, end: 3 });
  });
});
