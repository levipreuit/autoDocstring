export function getIndentation(line: string): string {
    const whiteSpaceMatches = line.match(/^[^\S\r]+/);

    if (whiteSpaceMatches == undefined) {
        return "";
    }

    return whiteSpaceMatches[0];
}

/**
 * Preprocess an array of lines.
 * For example trim spaces and discard comments
 *
 * @param lines The lines to preprocess.
 */
export function preprocessLines(lines: string[]): string[] {
    return lines.map((line) => line.trim().replace(/\\$/, "")).filter((line) => !line.startsWith("#"));
}

export function indentationOf(line: string): number {
    return getIndentation(line).length;
}

export function blankLine(line: string): boolean {
    return line.match(/[^\s]/) == undefined;
}

/**
 * Blank out lines that are part of a triple-quoted multi-line string.
 * Prevents triple-quote chars inside existing strings from being mistaken
 * for docstring delimiters.
 */
export function stripMultiLineStrings(lines: string[]): string[] {
    const result: string[] = [];
    let delimiter: string | null = null;

    for (const line of lines) {
        if (delimiter !== null) {
            const closeIdx2 = line.indexOf(delimiter);
            if (closeIdx2 !== -1) {
                delimiter = null;
                result.push(line.slice(closeIdx2 + 3));
            } else {
                result.push("");
            }
            continue;
        }

        const dIdx = line.indexOf('"""');
        const sIdx = line.indexOf("'''");
        const idx =
            dIdx === -1 ? sIdx :
            sIdx === -1 ? dIdx :
            Math.min(dIdx, sIdx);

        if (idx === -1) {
            result.push(line);
            continue;
        }

        const delim = line[idx] === '"' ? '"""' : "'''";
        const closeIdx = line.indexOf(delim, idx + 3);
        if (closeIdx !== -1) {
            result.push(line.slice(0, idx) + line.slice(closeIdx + 3));
        } else {
            delimiter = delim;
            result.push(line.slice(0, idx));
        }
    }

    return result;
}

export function getDefaultIndentation(useSpaces: boolean, tabSize: number): string {
    if (!useSpaces) {
        return "\t";
    }

    return " ".repeat(tabSize);
}
