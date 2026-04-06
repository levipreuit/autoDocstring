import { stripMultiLineStrings } from "./utilities";
import { ClassEntry, DocstringParts, MethodEntry } from "../docstring_parts";

/**
 * Parse the module context: scan top-level (column-0) function and class
 * definitions and return them as DocstringParts fields.
 *
 * No exceptions/returns/yields — those belong to individual function docstrings.
 */
export function parseModule(document: string): DocstringParts {
    // Use raw lines (not preprocessed) to preserve column-0 anchoring.
    // stripMultiLineStrings blanks out triple-quoted bodies so that
    // `def`/`class` inside strings are not matched.
    const lines = stripMultiLineStrings(document.split("\n"));

    const fnPattern = /^(?:async\s+)?def\s+([\p{L}\p{N}_]+)/u;
    const clsPattern = /^class\s+([\p{L}\p{N}_]+)/u;

    const moduleFunctions: MethodEntry[] = [];
    const moduleClasses: ClassEntry[] = [];

    for (const line of lines) {
        // Skip blank and comment lines
        if (/^\s*$/.test(line) || /^\s*#/.test(line)) continue;

        const fm = line.match(fnPattern);
        if (fm) {
            moduleFunctions.push({ name: fm[1] });
            continue;
        }
        const cm = line.match(clsPattern);
        if (cm) {
            moduleClasses.push({ name: cm[1] });
        }
    }

    return {
        contextType: "module",
        name: "",
        decorators: [],
        args: [],
        kwargs: [],
        varArgs: undefined,
        doubleStarKwargs: undefined,
        positionalOnlyArgs: [],
        keywordOnlyArgs: [],
        exceptions: [],
        returns: undefined,
        yields: undefined,
        moduleClasses,
        moduleFunctions,
    };
}
