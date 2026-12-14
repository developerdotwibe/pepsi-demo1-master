/** Decodes the HTML entities WordPress puts in names. Works on the server and in the browser. */
export function decodeEntities(value: string): string {
    const named: Record<string, string> = {
        amp: "&",
        lt: "<",
        gt: ">",
        quot: '"',
        apos: "'",
        nbsp: "\u00a0",
        ndash: "\u2013",
        mdash: "\u2014",
        lsquo: "\u2018",
        rsquo: "\u2019",
        ldquo: "\u201c",
        rdquo: "\u201d",
        hellip: "\u2026",
        copy: "\u00a9",
        reg: "\u00ae",
        trade: "\u2122",
    };

    return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
        if (entity[0] !== "#") return named[entity.toLowerCase()] ?? match;

        const code =
            entity[1].toLowerCase() === "x"
                ? parseInt(entity.slice(2), 16)
                : Number(entity.slice(1));

        return code <= 0x10ffff ? String.fromCodePoint(code) : match;
    });
}
