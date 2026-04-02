import { blankLine, indentationOf, preprocessLines, stripMultiLineStrings } from "./utilities";

export function getBody(document: string, linePosition: number): string[] {
    const lines = document.split("\n");
    const body: string[] = [];

    let currentLineNum = linePosition;
    const originalIndentation = getBodyBaseIndentation(lines, linePosition);

    while (currentLineNum < lines.length) {
        const line = lines[currentLineNum];

        if (blankLine(line)) {
            currentLineNum++;
            continue;
        }

        if (indentationOf(line) < originalIndentation) {
            break;
        }

        body.push(line);
        currentLineNum++;
    }

    return preprocessLines(stripMultiLineStrings(filterNestedScopes(body, originalIndentation)));
}

function filterNestedScopes(lines: string[], _baseIndentation: number): string[] {
    const result: string[] = [];
    let nestedDepth: number | null = null;

    for (const line of lines) {
        const indent = indentationOf(line);

        if (nestedDepth !== null) {
            if (indent > nestedDepth) {
                continue;
            }
            nestedDepth = null;
        }

        if (/^\s*(?:async\s+)?(?:def|class)\s/.test(line)) {
            nestedDepth = indent;
        }

        result.push(line);
    }

    return result;
}

function getBodyBaseIndentation(lines: string[], linePosition: number): number {
    let currentLineNum = linePosition;
    const functionDefRegex = /\s*def \w+/;

    while (currentLineNum < lines.length) {
        const line = lines[currentLineNum];

        if (blankLine(line)) {
            currentLineNum++;
            continue;
        }

        if (functionDefRegex.test(line)) {
            break;
        }

        return indentationOf(line);
    }

    return 10000;
}
