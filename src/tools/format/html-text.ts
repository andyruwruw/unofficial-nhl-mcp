/**
 * Turns the small HTML lists in NHL records data into plain text.
 */
export class HtmlText {
  /**
   * Dashes and spaces at the start of a text, as wire stories often begin.
   */
  static readonly LEADING_DASHES = /^[\s\u2013\u2014-]+/;

  /**
   * Named entities seen in NHL records, as plain text. Dashes become hyphens.
   */
  private static readonly ENTITIES: Readonly<Record<string, string>> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: '\'',
    nbsp: ' ',
    ndash: '-',
    mdash: '-',
    rsquo: '\'',
    lsquo: '\'',
    rdquo: '"',
    ldquo: '"',
    egrave: 'è',
    eacute: 'é',
    auml: 'ä',
    ouml: 'ö',
    uuml: 'ü',
    aacute: 'á',
    iacute: 'í',
    oacute: 'ó',
  };

  /**
   * The text of each list item, or of each line when there is no list.
   *
   * @param {string | null | undefined} html HTML fragment.
   * @returns {string[]} Plain-text items.
   */
  static items(html: string | null | undefined): string[] {
    if (!html) {
      return [];
    }

    const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((match: RegExpMatchArray): string => (match[1]!));
    const parts = items.length ? items : html.split(/<br\s*\/?>|\n/i);

    return parts.map((part: string): string => (HtmlText.text(part))).filter(Boolean);
  }

  /**
   * Strips tags, decodes entities and collapses whitespace.
   *
   * @param {string} html HTML fragment.
   * @returns {string} Plain text.
   */
  static text(html: string): string {
    return html.replace(
      /<[^>]*>/g,
      ' ',
    )
      .replace(
        /&#(\d+);/g,
        (_: string, code: string): string => (String.fromCharCode(Number(code))),
      )
      .replace(
        /&([a-z]+);/gi,
        (entity: string, name: string): string => (HtmlText.ENTITIES[name.toLowerCase()] ?? entity),
      )
      .replace(
        /[\u2013\u2014]/g,
        '-',
      )
      .replace(
        /\s+/g,
        ' ',
      )
      .trim();
  }
}
